import moment from 'moment-timezone';
import type { DetailParser, NarrativeEntry, ParsedDetails } from './types.js';
import callForService from './call-for-service.js';
import datedDash from './dated-dash.js';
import spillman from './spillman.js';

export type { DetailParser, NarrativeEntry, ParsedDetails };

/** In the order that `auto` detection tests them */
export const PARSERS: DetailParser[] = [
    spillman,
    datedDash,
    callForService
];

export const PARSER_NAMES = ['auto', 'raw', ...PARSERS.map((p) => p.name)];

export interface Narrative extends ParsedDetails {
    parser: string;
}

function raw(details: string): Narrative {
    const text = details.trim();
    return { parser: 'raw', entries: text ? [{ text }] : [], fields: {} };
}

/**
 * An alert must always make it to the map so this never throws - details that
 * a parser doesn't recognise or fails on are returned as a single `raw` note
 */
export function parseNarrative(details: string, zone: string, name = 'auto'): Narrative {
    if (name === 'raw') return raw(details);

    const parser = name === 'auto'
        ? PARSERS.find((p) => p.test(details))
        : PARSERS.find((p) => p.name === name && p.test(details));

    if (!parser) return raw(details);

    try {
        const parsed = parser.parse(details, zone);
        if (parsed.entries.length === 0) return raw(details);

        return { parser: parser.name, ...parsed };
    } catch (err) {
        console.error(`not ok - ${parser.name} parser failed: ${err instanceof Error ? err.message : String(err)}`);
        return raw(details);
    }
}

function cell(text: string): string {
    return text
        .replaceAll('\\', '\\\\')
        .replaceAll('|', '\\|')
        .replaceAll(/\s*\n\s*/g, ' ')
        .trim();
}

function notesTable(entries: NarrativeEntry[], zone: string): string {
    if (!entries.some((e) => e.time || e.author)) return entries.map((e) => e.text).join('\n\n');

    const authored = entries.some((e) => e.author);

    const days = new Set(entries
        .filter((e) => e.time)
        .map((e) => moment.tz(e.time, zone).format('YYYY-MM-DD')));

    const format = days.size > 1 ? 'MM/DD HH:mm:ss' : 'HH:mm:ss';

    const rows = entries.map((e) => {
        const cells = [e.time ? moment.tz(e.time, zone).format(format) : ''];
        if (authored) cells.push(cell(e.author || ''));
        cells.push(cell(e.text));
        return `| ${cells.join(' | ')} |`;
    });

    return [
        authored ? '| Time | Author | Note |' : '| Time | Note |',
        authored ? '| --- | --- | --- |' : '| --- | --- |',
        ...rows
    ].join('\n');
}

function labelled(fields: Record<string, string>): string {
    return Object.entries(fields)
        .filter(([, value]) => value && value.trim())
        .map(([label, value]) => `**${label}:** ${value.trim()}`)
        .join('\n');
}

export function renderRemarks(
    header: Record<string, string>,
    narrative: Narrative,
    zone: string
): string {
    const notes = narrative.parser === 'raw'
        ? narrative.entries.map((e) => e.text).join('\n')
        : notesTable(narrative.entries, zone);

    return [
        labelled(header),
        notes,
        labelled(narrative.fields)
    ].filter((section) => section.length).join('\n\n');
}
