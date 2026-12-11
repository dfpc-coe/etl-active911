export interface NarrativeEntry {
    time?: string;
    author?: string;
    text: string;
}

export interface ParsedDetails {
    entries: NarrativeEntry[];
    fields: Record<string, string>;
}

/** Named for the CAD format and not the agency - many agencies share a CAD vendor */
export interface DetailParser {
    name: string;

    test(details: string): boolean;

    /**
     * Details can be truncated by Active911 mid-note so a parser should degrade
     * a note it can't match to `{ text }` instead of throwing
     */
    parse(details: string, zone: string): ParsedDetails;
}
