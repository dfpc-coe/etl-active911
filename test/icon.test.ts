import test from 'node:test';
import assert from 'node:assert';
import { compileIcons, iconFor } from '../lib/icon.js';

const FIRE = 'set/fire.png';
const MEDICAL = 'set/medical.png';
const DEFAULT = 'set/default.png';

test('iconFor: the first matching rule wins', async () => {
    const rules = compileIcons([
        { Query: '$contains(description, "FIRE")', Icon: FIRE },
        { Query: 'priority = "1" or narrative.parser = "spillman"', Icon: MEDICAL },
        { Query: '', Icon: DEFAULT }
    ]);

    assert.equal(await iconFor(rules, { description: 'STRUCTURE FIRE', priority: '1' }), FIRE);
    assert.equal(await iconFor(rules, { description: 'FALL', priority: '1' }), MEDICAL);
    assert.equal(await iconFor(rules, { description: 'FALL', priority: '3', narrative: { parser: 'spillman' } }), MEDICAL);
    assert.equal(await iconFor(rules, { description: 'FALL', priority: '3' }), DEFAULT);
});

test('iconFor: no rule matches', async () => {
    assert.equal(await iconFor([], { description: 'FALL' }), undefined);
    assert.equal(await iconFor(compileIcons([{ Query: 'units[$ = "E1"]', Icon: FIRE }]), { units: [] }), undefined);
    assert.equal(await iconFor(compileIcons(), {}), undefined);
});

test('iconFor: a query that fails on an alert does not match', async () => {
    const rules = compileIcons([
        { Query: '$uppercase(priority) = "1"', Icon: FIRE },
        { Query: '', Icon: DEFAULT }
    ]);

    assert.equal(await iconFor(rules, { priority: 1 }), DEFAULT);
});

test('compileIcons: rules without an icon are dropped', () => {
    assert.deepEqual(compileIcons([{ Query: 'true', Icon: ' ' }]), []);
});

test('compileIcons: an invalid query is rejected', () => {
    assert.throws(() => compileIcons([{ Query: 'description = (', Icon: FIRE }]), /Invalid Icons Query/);
});
