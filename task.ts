import { Static, Type, TSchema } from '@sinclair/typebox';
import ETL, { Event, SchemaType, handler as internal, local, InvocationType, DataFlowType } from '@tak-ps/etl';
import type { NamedSchema } from '@tak-ps/etl';
import { archivedAlerts, InterfaceError, login, restoreSession } from './lib/active911.js';
import type { Session } from './lib/active911.js';
import { AlertSchema, escaped, location, responders, sentAt } from './lib/alert.js';
import type { Alert } from './lib/alert.js';
import { parseZone } from './lib/time.js';
import { PARSER_NAMES, parseNarrative, renderRemarks } from './lib/parsers/index.js';
import { EventCacheSchema, EventSync } from './lib/events.js';
import type { EventCache } from './lib/events.js';
import { coordinates, fallback } from './lib/location.js';
import { compileIcons, ruleFor } from './lib/icon.js';
import type { IconRule } from './lib/icon.js';

/** MIL-STD-2525E Incident symbol - the CloudTAK default for a new Event */
const EVENT_SIDC = '10034000001100000000';
const EVENT_ICON = 'ec114d2e-0693-4779-920a-b311ae75d655/Service/911 Call';

const Env = Type.Object({
    Username: Type.String({ description: 'Active911 Username' }),
    Password: Type.String({ description: 'Active911 Password' }),
    Agencies: Type.Array(Type.Object({
        AgencyId: Type.String(),
        Parser: Type.String({
            description: 'CAD format used to parse alert details into individual notes - auto detects the format & raw leaves the details as is',
            enum: PARSER_NAMES,
            default: 'auto'
        })
    })),
    EventType: Type.String({
        'default': EVENT_SIDC,
        '@widget': 'type',
        'description': 'MIL-STD-2525E Symbol ID an alert Event is created with unless an Icons row sets another'
    }),
    EventIcon: Type.Optional(Type.String({
        '@widget': 'icon',
        'description': 'Icon an alert Event is created with unless an Icons row sets another - leave blank to use the default icon of the type',
        'default': EVENT_ICON
    })),
    Icons: Type.Optional(Type.Array(Type.Object({
        Query: Type.String({
            description: 'JSONata query evaluated against the alert - ie $contains(description, "FIRE") - leave blank to match every alert',
            default: ''
        }),
        Type: Type.String({
            '@widget': 'type',
            'description': 'MIL-STD-2525E Symbol ID an Event is created with when the query matches - leave blank to use the EventType',
            'default': ''
        }),
        Icon: Type.String({
            '@widget': 'icon',
            'description': 'Icon an Event is created with when the query matches - leave blank to use the EventIcon',
            'default': ''
        })
    }), {
        description: 'Type & Icon an alert Event is first created with - the first matching query wins & alerts that match none use the EventType & EventIcon',
        default: []
    })),
    ActiveHours: Type.Number({
        default: 6,
        minimum: 0.25,
        description: 'Hours after an alert is sent that its Event stays active - Active911 never closes an alert so this alone takes it off the map'
    }),
    FallbackCoordinates: Type.Optional(Type.String({
        description: 'Latitude,Longitude used to place alerts Active911 could not locate - ie 39.7392,-104.9903. Unlocated alerts are skipped when unset'
    })),
    DEBUG: Type.Boolean({ description: 'Print the start of details that were not parsed in logs - CAD notes contain names & medical information', default: false })
});

const EXTERNAL_SYSTEM = 'active911';

/** Marks the Assignments this task manages so people added by users are left alone */
const ASSIGNMENT_REMARKS = 'Active911 Response';

const OutputSchema = Type.Composite([AlertSchema, Type.Object({
    narrative: Type.Object({
        parser: Type.String({ description: 'Parser that produced the narrative - raw if the details were not parsed' }),
        entries: Type.Array(Type.Object({
            time: Type.Optional(Type.String()),
            author: Type.Optional(Type.String()),
            text: Type.String()
        })),
        fields: Type.Record(Type.String(), Type.String())
    })
})]);

interface Run {
    env: Static<typeof Env>;
    session: Session;
    agencies: number[];
    parsers: Map<number, string>;
    sync: EventSync;
    icons: IconRule[];
    fallback: [number, number] | null;
    unlocated: number;
    invalid: number;
}

export default class Task extends ETL {
    static name = 'etl-active911'
    static flow = [ DataFlowType.Incoming ];
    static invocation = [ InvocationType.Schedule ];

    async schema(
        type: SchemaType = SchemaType.Input,
        flow: DataFlowType = DataFlowType.Incoming
    ): Promise<TSchema | Array<NamedSchema>> {
        if (flow === DataFlowType.Incoming) {
            if (type === SchemaType.Input) return Env;

            return [{ id: 'alert', schema: OutputSchema }];
        }

        return Type.Object({});
    }

    async control(): Promise<void> {
        const env = await this.env(Env);

        const run: Run = {
            env,
            icons: compileIcons(env.Icons),
            ...await this.controlAgencies(env),
            sync: new EventSync(this.api, await this.eventCache(), {
                system: EXTERNAL_SYSTEM,
                marker: ASSIGNMENT_REMARKS
            }),
            fallback: fallback(env.FallbackCoordinates),
            unlocated: 0,
            invalid: 0
        };

        const errs: Error[] = [];
        for (const agency of run.agencies) {
            console.log(`ok - getting alerts from ${agency}`);

            try {
                await this.controlAgency(run, agency);
            } catch (err) {
                errs.push(err instanceof Error ? err : new Error(String(err)));
            }
        }

        run.sync.prune();

        await this.patchEphemeral({ events: run.sync.cache });

        if (run.invalid) console.error(`not ok - ${run.invalid} alerts skipped as they were not in the expected format`);
        if (run.unlocated) console.log(`ok - ${run.unlocated} alerts skipped without a position - set FallbackCoordinates to place them`);
        console.log(`ok - ${run.sync.summary()}`);

        if (errs.length > 0) {
            throw new Error(JSON.stringify(errs.map((e) => e.message)));
        }
    }

    async controlAgencies(env: Static<typeof Env>): Promise<Pick<Run, 'session' | 'agencies' | 'parsers'>> {
        let session = await this.controlSession(env);

        const parsers = new Map<number, string>();

        if (!Array.isArray(env.Agencies) || env.Agencies.length === 0) {
            return { session, agencies: [...session.agencies], parsers };
        }

        const agencies: number[] = [];
        for (const a of env.Agencies) {
            const id = Number(a.AgencyId);

            // The account may have been given access to the agency since the session was cached
            if (!session.agencies.includes(id) && session.cached) session = await this.controlSession(env, true);

            if (!session.agencies.includes(id)) throw new Error(`Current user account does not provide access to agency: ${id}`);
            agencies.push(id);
            parsers.set(id, a.Parser || 'auto');
        }

        return { session, agencies, parsers };
    }

    async controlAgency(run: Run, agency: number): Promise<void> {
        const parsedBy = new Map<string, number>();

        const records = await this.controlAlerts(run, agency);
        let invalid = 0;

        for (const record of records) {
            let alert: Alert;
            try {
                alert = this.type(AlertSchema, record);
            } catch (err) {
                if (!invalid++) console.error(`not ok - ${agency} alert not in the expected format: ${err instanceof Error ? err.message : String(err)}`);
                continue;
            }

            const parser = await this.controlAlert(run, agency, alert);
            if (parser) parsedBy.set(parser, (parsedBy.get(parser) ?? 0) + 1);
        }

        run.invalid += invalid;
        if (invalid && invalid === records.length) throw new Error(`No alert of agency ${agency} was in the expected format`);

        // Shows if remarks that aren't a table came from here or from a remarks template in the Layer styles
        console.log(`ok - ${agency} parsers: ${JSON.stringify(Object.fromEntries(parsedBy))}`);
    }

    async controlAlerts(run: Run, agency: number): Promise<unknown[]> {
        try {
            return await archivedAlerts(run.session, agency, run.env.ActiveHours);
        } catch (err) {
            // A cached session can be revoked before it expires - login again once
            if (!run.session.cached || !(err instanceof InterfaceError) || !err.rejection) throw err;

            console.log(`ok - cached session rejected: ${err instanceof Error ? err.message : String(err)}`);
            run.session = await this.controlSession(run.env, true);
            return archivedAlerts(run.session, agency, run.env.ActiveHours);
        }
    }

    /** @returns The parser used on its details - null for an alert that was skipped */
    async controlAlert(run: Run, agency: number, alert: Alert): Promise<string | null> {
        const { env, sync } = run;

        const started = sentAt(alert);

        const ended = EventSync.expiresAfter(env.ActiveHours, started, sync.cache[alert.id]);
        if (new Date(ended).getTime() <= Date.now()) return null;

        const placement = coordinates(alert, run.fallback);
        if (!placement) {
            run.unlocated++;
            return null;
        }

        // CAD notes aren't timezone aware - they are local to the zone the alert was sent in
        const zone = parseZone(alert.sent);
        const narrative = parseNarrative(alert.details, zone, run.parsers.get(agency));

        if (env.DEBUG && narrative.parser === 'raw' && alert.details.trim()) {
            console.log(`ok - alert ${alert.id} not parsed: ${escaped(alert.details.slice(0, 80))}`);
        }

        const metadata = { ...alert, narrative };
        const rule = await ruleFor(run.icons, metadata);
        const icon = rule?.icon || env.EventIcon?.trim();

        await sync.sync({
            external: alert.id,
            ended,
            style: icon ? { icon } : undefined,
            event: {
                name: EventSync.clampName(alert.description.trim() || `Alert ${alert.id}`),
                type: rule?.type || env.EventType || EVENT_SIDC,
                priority: EventSync.priorityOf(alert.priority),
                geometry: {
                    type: 'Point',
                    coordinates: placement.coordinates
                },
                location: location(alert),
                started,
                remarks: renderRemarks({
                    Groups: alert.units,
                    Author: alert.source,
                    Position: placement.source === 'fallback' ? 'Not located by Active911 - placed at the layer FallbackCoordinates' : ''
                }, narrative, zone),
                metadata
            },
            assignees: responders(alert.responses)
        });

        return narrative.parser;
    }

    async eventCache(): Promise<EventCache> {
        const layer = await this.fetchLayer();

        try {
            return this.type(EventCacheSchema, layer.incoming?.ephemeral.events ?? {});
        } catch {
            return {};
        }
    }

    /**
     * The ephemeral store is replaced on every write - merge so the cached
     * session and the Event cache never clobber each other
     */
    async patchEphemeral(values: Record<string, unknown>): Promise<void> {
        const layer = await this.fetchLayer();
        const ephemeral = { ...layer.incoming?.ephemeral, ...values };

        await this.setEphemeral(ephemeral);

        if (layer.incoming) layer.incoming.ephemeral = ephemeral;
    }

    async controlSession(env: Static<typeof Env>, force = false): Promise<Session> {
        const layer = await this.fetchLayer();

        const cached = force ? null : restoreSession(layer.incoming?.ephemeral ?? {}, env.Username);
        if (cached) return cached;

        const { session, stored } = await login(env.Username, env.Password);

        await this.patchEphemeral(stored);

        return session;
    }
}

await local(await Task.init(import.meta.url), import.meta.url);
export async function handler(event: Event = {}): ReturnType<typeof internal> {
    return internal(await Task.init(import.meta.url), event);
}
