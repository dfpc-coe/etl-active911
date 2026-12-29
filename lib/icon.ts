import jsonata from '@tak-ps/jsonata';

export type IconInput = {
    Query: string;
    Type?: string;
    Icon?: string;
};

export type IconRule = {
    query: string;
    expression?: jsonata.Expression;
    type?: string;
    icon?: string;
};

/** Rules with neither a type nor an icon are dropped - a blank query matches every alert */
export function compileIcons(inputs: IconInput[] = []): IconRule[] {
    const rules: IconRule[] = [];

    for (const input of inputs) {
        const type = input.Type?.trim() || undefined;
        const icon = input.Icon?.trim() || undefined;
        const query = input.Query.trim();
        if (!type && !icon) continue;

        if (!query) {
            rules.push({ query, type, icon });
            continue;
        }

        try {
            rules.push({ query, expression: jsonata(query), type, icon });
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
 * First rule whose query is truthy for the alert - a query that
 * fails on an alert is treated as not matching so the alert still makes the map
 */
export async function ruleFor(rules: IconRule[], alert: unknown): Promise<IconRule | undefined> {
    for (const rule of rules) {
        if (!rule.expression) return rule;

        try {
            if (truthy(await rule.expression.evaluate(alert))) return rule;
        } catch (err) {
            console.error(`not ok - Icons Query "${rule.query}" failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }

    return undefined;
}
