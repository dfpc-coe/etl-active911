import test from 'node:test';
import assert from 'node:assert';
import { compileIcons, ruleFor } from '../lib/icon.js';
import type { IconRule } from '../lib/icon.js';

const FIRE = 'set/fire.png';
const MEDICAL = 'set/medical.png';
const DEFAULT = 'set/default.png';

function pick(rule?: IconRule): { type?: string, icon?: string } {
    return { type: rule?.type, icon: rule?.icon };
}

test('ruleFor: the first matching rule wins', async () => {
    const rules = compileIcons([
        { Query: '$contains(description, "FIRE")', Icon: FIRE },
        { Query: 'priority = "1" or narrative.parser = "spillman"', Icon: MEDICAL },
        { Query: '', Icon: DEFAULT }
    ]);

    assert.equal((await ruleFor(rules, { description: 'STRUCTURE FIRE', priority: '1' }))?.icon, FIRE);
    assert.equal((await ruleFor(rules, { description: 'FALL', priority: '1' }))?.icon, MEDICAL);
    assert.equal((await ruleFor(rules, { description: 'FALL', priority: '3', narrative: { parser: 'spillman' } }))?.icon, MEDICAL);
    assert.equal((await ruleFor(rules, { description: 'FALL', priority: '3' }))?.icon, DEFAULT);
});

test('ruleFor: no rule matches', async () => {
    assert.equal(await ruleFor([], { description: 'FALL' }), undefined);
    assert.equal(await ruleFor(compileIcons([{ Query: 'units[$ = "E1"]', Icon: FIRE }]), { units: [] }), undefined);
    assert.equal(await ruleFor(compileIcons(), {}), undefined);
});

test('ruleFor: a query that fails on an alert does not match', async () => {
    const rules = compileIcons([
        { Query: '$uppercase(priority) = "1"', Icon: FIRE },
        { Query: '', Icon: DEFAULT }
    ]);

    assert.equal((await ruleFor(rules, { priority: 1 }))?.icon, DEFAULT);
});

test('ruleFor: a rule carries a type with or without an icon', async () => {
    const rules = compileIcons([
        { Query: '$contains(description, "FIRE")', Type: ' 10034000001301000000 ', Icon: FIRE },
        { Query: '$contains(description, "FALL")', Type: '10034000001202000000' },
        { Query: '', Icon: DEFAULT }
    ]);

    assert.deepEqual(pick(await ruleFor(rules, { description: 'STRUCTURE FIRE' })), { type: '10034000001301000000', icon: FIRE });
    assert.deepEqual(pick(await ruleFor(rules, { description: 'FALL' })), { type: '10034000001202000000', icon: undefined });
    assert.deepEqual(pick(await ruleFor(rules, { description: 'OTHER' })), { type: undefined, icon: DEFAULT });
});

test('compileIcons: rules with neither a type nor an icon are dropped', () => {
    assert.deepEqual(compileIcons([{ Query: 'true', Type: '', Icon: ' ' }, { Query: 'true' }]), []);
});

test('compileIcons: an invalid query is rejected', () => {
    assert.throws(() => compileIcons([{ Query: 'description = (', Icon: FIRE }]), /Invalid Icons Query/);
});
