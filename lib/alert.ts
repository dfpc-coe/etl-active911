import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import { EventSync } from './events.js';
import type { Assignee } from './events.js';
import { parseTime } from './time.js';

export const AlertSchema = Type.Object({
    id: Type.String(),
    received: Type.String(),
    sent: Type.String(),
    priority: Type.String(),
    description: Type.String(),
    details: Type.String(),
    external_data: Type.String(),
    place: Type.String(),
    address: Type.String(),
    unit: Type.String(),
    cross_street: Type.String(),
    city: Type.String(),
    state: Type.String(),
    lat: Type.String(),
    lon: Type.String(),
    coordinate_source: Type.String(),
    source: Type.String(),
    units: Type.String(),
    cad_code: Type.String(),
    map_code: Type.String(),
    map_id: Type.String(),
    alert_key: Type.String(),
    messages: Type.String(),
    responses: Type.String(),
});

export type Alert = Static<typeof AlertSchema>;

// Example: (Can be in any timezone)
// Got a response of Respond to Nick Ingalls(123456) at 12/08/2025 18:28:20 MST.
const RESPONSE_REGEX = /Got a response of (.+?) to (.+?)\((\d+)\) at (.+?)\./;

/** Responses are in chronological order - the latest response of each person wins */
export function responders(responses: string): Array<Assignee> {
    const byName = new Map<string, Assignee>();

    for (const line of responses.split('\n')) {
        if (!line.startsWith('Got a response of ')) continue;

        const match = RESPONSE_REGEX.exec(line);
        const name = EventSync.clampName(match ? match[2].trim() : 'Unknown');

        byName.set(name, {
            name,
            role: match ? match[1].trim() : 'Unknown'
        });
    }

    return [...byName.values()];
}

export function location(alert: Pick<Alert, 'address' | 'city' | 'state'>): string {
    return [alert.address, alert.city, alert.state]
        .map((part) => part.trim())
        .filter((part) => part.length)
        .join(', ');
}

export function sentAt(alert: Pick<Alert, 'sent'>): string | undefined {
    const sent = parseTime(alert.sent);
    return sent && !Number.isNaN(new Date(sent).getTime()) ? sent : undefined;
}

/** Printable ASCII with everything else as a code point so that whitespace Active911 has substituted can be seen */
export function escaped(text: string): string {
    return Array.from(text).map((c) => {
        return /[ -~]/.test(c) ? c : `\\u{${(c.codePointAt(0) ?? 0).toString(16)}}`;
    }).join('');
}
