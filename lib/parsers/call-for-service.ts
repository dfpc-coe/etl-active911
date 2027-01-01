import type { DetailParser, NarrativeEntry, ParsedDetails } from './types.js';

const TRAILER = /(?:^|\n)[^\S\n]*CallForService\s*\n\s*IncidentDetail[^\S\n]*(?:\n|$)/;
const UPDATE = /^(\d{2}:\d{2}:\d{2}) new ([a-z ]+):[^\S\n]*(.*)$/;
const FIELD = /^([A-Z][A-Z ]*):\s*(.*)$/;

const TRAILER_LABELS: Record<string, string> = {
    NAME: 'Caller',
    PHONE: 'Phone'
};

function titled(label: string): string {
    return label.trim().toLowerCase().replaceAll(/\b[a-z]/g, (c) => c.toUpperCase());
}

/**
 * Untimed notes closed by a `CallForService` / `IncidentDetail` trailer that can be followed by the caller
 *
 * 00:16:18 new units: SO14
 * 00:16:18 new address: E MAIN ST  N SUMMIT BLVD
 * RED SUV IN THE DITCH
 *
 * NO INJURIES
 *
 *   CallForService
 *
 * IncidentDetail
 * NAME: JANE DOE
 * PHONE: 970-5550100
 */
const parser: DetailParser = {
    name: 'call-for-service',

    test(details: string): boolean {
        return TRAILER.test(details);
    },

    parse(details: string): ParsedDetails {
        const trailer = TRAILER.exec(details);
        if (!trailer) return { entries: [{ text: details.trim() }], fields: {} };

        const fields: Record<string, string> = {};

        const lines = details.slice(0, trailer.index).split('\n');

        // Changes made to the call since it was alerted lead the notes, stamped with the time into the call
        while (lines.length > 0) {
            const update = UPDATE.exec(lines[0]);
            if (!update) break;
            lines.shift();

            const value = [update[3].trim()];
            // A description is a code followed by its meaning on a line of its own
            while (lines.length > 0 && lines[0].startsWith('- ')) value.push(lines.shift()?.trim() ?? '');

            const text = value.filter((v) => v.length).join(' ');
            if (!text) continue;

            fields[`New ${titled(update[2])}`] = text;
            fields['Updated'] = `${update[1]} into the call`;
        }

        const entries: NarrativeEntry[] = [];

        for (const note of lines.join('\n').split(/\n\s*\n/)) {
            const text = note.replaceAll(/\s+/g, ' ').trim();
            if (!text) continue;

            // A note that was wrapped after its label - `LSW - ` - belongs with the line that follows it
            const previous = entries.at(-1);
            if (previous?.text.endsWith(' -')) {
                previous.text = `${previous.text} ${text}`;
            } else {
                entries.push({ text });
            }
        }

        for (const line of details.slice(trailer.index + trailer[0].length).split('\n')) {
            const field = FIELD.exec(line.trim());
            if (!field || !field[2].trim()) continue;

            fields[TRAILER_LABELS[field[1].trim()] ?? titled(field[1])] = field[2].trim();
        }

        // Details of nothing but the trailer would otherwise fall back to showing it as a raw note
        if (entries.length === 0) entries.push({ text: 'No call notes' });

        return { entries, fields };
    }
};

export default parser;
