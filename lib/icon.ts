import jsonata from 'jsonata';

export type IconInput = {
    Query: string;
    Icon: string;
};

export type IconRule = {
    query: string;
    expression?: jsonata.Expression;
    icon: string;
};

/** Rules without an icon are dropped - a blank query matches every alert */
export function compileIcons(inputs: IconInput[] = []): IconRule[] {
    const rules: IconRule[] = [];

    for (const input of inputs) {
        const icon = input.Icon.trim();
        const query = input.Query.trim();
        if (!icon) continue;

        if (!query) {
            rules.push({ query, icon });
            continue;
        }

        try {
            rules.push({ query, expression: jsonata(query), icon });
        } catch (err) {
            throw new Error(`Invalid Icons Query "${query}": ${err instanceof Error ? err.message : String(err)}`, { cause: err });
        }
    }

    return rules;
}

function truthy(value: unknown): boolean {
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
}

/**
 * Icon of the first rule whose query is truthy for the alert - a query that
 * fails on an alert is treated as not matching so the alert still makes the map
 */
export async function iconFor(rules: IconRule[], alert: unknown): Promise<string | undefined> {
    for (const rule of rules) {
        if (!rule.expression) return rule.icon;

        try {
            if (truthy(await rule.expression.evaluate(alert))) return rule.icon;
        } catch (err) {
            console.error(`not ok - Icons Query "${rule.query}" failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    return undefined;
}
