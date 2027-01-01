import { Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';
import { CookieJar } from 'tough-cookie';
import type { SerializedCookieJar } from 'tough-cookie';
// The dispatcher of undici@8 can't be given to the fetch that is built into Node 24 (undici@7) - the request never
// completes. FormData has to come from undici as well or its fetch sends it as the text `[object FormData]`
import { fetch, FormData } from 'undici';
import { CookieAgent } from 'http-cookie-agent/undici';
import type { CookieOptions } from 'http-cookie-agent/undici';
import moment from 'moment-timezone';
import { parse } from 'csv-parse/sync';

const INTERFACE_ORIGIN = 'https://interface.active911.com';
const INTERFACE_REFERRER = `${INTERFACE_ORIGIN}/interface/`;
const INTERFACE_URL = `${INTERFACE_ORIGIN}/interface/interface.ajax.php`;

const SESSION_LIFETIME_MS = 60 * 60 * 1000;
const SESSION_REFRESH_MARGIN_MS = 5 * 60 * 1000;

export interface Session {
    agent: CookieAgent;
    token: string;
    agencies: number[];
    cached: boolean;
}

export class InterfaceError extends Error {
    status?: number;

    constructor(message: string, status?: number) {
        super(message);
        this.name = 'InterfaceError';
        this.status = status;
    }

    /** Could be the answer to a session that is no longer valid - a server fault is not */
    get rejection(): boolean {
        return this.status === undefined || this.status < 500;
    }
}

function unwrap(text: string): unknown {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');

    try {
        if (start === -1 || end < start) throw new Error('no JSON object');
        return JSON.parse(text.slice(start, end + 1));
    } catch {
        throw new InterfaceError(`Unexpected Active911 response: ${text.trim().slice(0, 200)}`);
    }
}

const AlertsResponse = Type.Object({
    result: Type.Optional(Type.Unknown()),
    message: Type.String()
});

const LoginSession = Type.Object({
    jwt: Type.String(),
    agencies: Type.Array(Type.Object({
        id: Type.Number()
    }))
});

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isSerializedJar(value: unknown): value is SerializedCookieJar {
    return isObject(value) && Array.isArray(value.cookies);
}

function cookieAgent(jar: CookieJar): CookieAgent {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- identical CJS & ESM declarations of CookieJar
    return new CookieAgent({ cookies: { jar: jar as unknown as CookieOptions['jar'] } });
}

function jwtExpires(token: string): number {
    try {
        const claims: unknown = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
        if (isObject(claims) && typeof claims.exp === 'number') return claims.exp * 1000;
    } catch {
        // Not a decodable JWT - fall through to the default lifetime
    }

    return Date.now() + SESSION_LIFETIME_MS;
}

export function restoreSession(stored: Record<string, unknown>, username: string): Session | null {
    if (
        stored.username !== username
        || typeof stored.token !== 'string'
        || !Array.isArray(stored.agencies)
        || !(Number(stored.expires) > Date.now())
    ) {
        return null;
    }

    try {
        if (!isSerializedJar(stored.cookies)) throw new Error('serialized jar has no cookies array');

        const jar = CookieJar.deserializeSync(stored.cookies);

        console.log('ok - using cached session');

        return {
            agent: cookieAgent(jar),
            token: stored.token,
            agencies: stored.agencies.map(Number),
            cached: true
        };
    } catch (err) {
        console.error(`not ok - failed to restore cached session: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
}

export async function login(username: string, password: string): Promise<{
    session: Session;
    stored: Record<string, unknown>;
}> {
    const jar = new CookieJar();
    const agent = cookieAgent(jar);

    console.log('ok - Attempting Login');

    const form = new FormData();
    form.append('operation', 'login');
    form.append('post_data', JSON.stringify({
        username,
        password,
        permanent: 0,
        timeInitiated: Date.now() / 1000
    }));

    const res = await fetch(INTERFACE_URL, {
        dispatcher: agent,
        referrer: INTERFACE_REFERRER,
        method: 'POST',
        body: form
    });

    if (!res.ok) throw new InterfaceError(`Active911 Login Failed: HTTP ${res.status}`, res.status);

    const body = unwrap(await res.text());

    const message = isObject(body) ? body.message : undefined;

    if (!isObject(body) || body.result === 'error' || !Value.Check(LoginSession, message)) {
        throw new InterfaceError(`Active911 Login Failed: ${typeof message === 'string' ? message : 'No token returned'}`);
    }

    const token = message.jwt;
    const agencies = message.agencies.map((a) => a.id);

    const lifetime = jwtExpires(token) - Date.now();
    const margin = Math.min(SESSION_REFRESH_MARGIN_MS, lifetime / 2);

    return {
        session: { agent, token, agencies, cached: false },
        stored: {
            username,
            token,
            agencies,
            cookies: jar.serializeSync(),
            expires: Date.now() + lifetime - margin
        }
    };
}

export async function archivedAlerts(session: Session, agency: number, hours: number): Promise<unknown[]> {
    const form = new FormData();
    form.append('operation', 'get_archived_alerts_spreadsheet');
    form.append('auth', session.token);
    form.append('post_data', JSON.stringify({
        agency_id: agency,
        from_date: moment().subtract(hours, 'hours').unix() * 1000,
        to_date: moment().unix() * 1000,
        file_type: 'Csv'
    }));

    const res = await fetch(`${INTERFACE_URL}?callback=jQuery${Date.now()}`, {
        dispatcher: session.agent,
        headers: {
            Origin: INTERFACE_ORIGIN
        },
        referrer: INTERFACE_REFERRER,
        method: 'POST',
        body: form
    });

    if (!res.ok) throw new InterfaceError(await res.text(), res.status);

    const alerts = unwrap(await res.text());

    if (!Value.Check(AlertsResponse, alerts)) throw new InterfaceError(`Unexpected Active911 response: ${JSON.stringify(alerts)}`);

    if (alerts.result === 'error') throw new InterfaceError(alerts.message);

    return parse(Buffer.from(alerts.message, 'base64').toString('utf8'), { columns: true });
}
