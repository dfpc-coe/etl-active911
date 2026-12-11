import test from 'node:test';
import assert from 'node:assert';
import { escaped, location, responders, sentAt } from '../lib/alert.js';

test('responders: the latest response of each person wins', () => {
    assert.deepEqual(responders([
        'Got a response of Respond to Jane Doe(123456) at 12/08/2025 18:28:20 MST.',
        'Alert viewed by John Roe(654321) at 12/08/2025 18:28:30 MST.',
        'Got a response of Unavailable to John Roe(654321) at 12/08/2025 18:29:00 MST.',
        'Got a response of On Scene to Jane Doe(123456) at 12/08/2025 18:40:00 MST.'
    ].join('\n')), [
        { name: 'Jane Doe', role: 'On Scene' },
        { name: 'John Roe', role: 'Unavailable' }
    ]);
});

test('responders: a response that can not be parsed is kept as Unknown', () => {
    assert.deepEqual(responders('Got a response of something else'), [{ name: 'Unknown', role: 'Unknown' }]);
    assert.deepEqual(responders(''), []);
});

test('location: empty parts are dropped', () => {
    assert.equal(location({ address: ' 1 Main St ', city: '', state: 'CO' }), '1 Main St, CO');
    assert.equal(location({ address: '', city: '', state: '' }), '');
});

test('sentAt', () => {
    assert.equal(sentAt({ sent: '12/08/2025 18:27:47 MST' }), '2025-12-09T01:27:47.000Z');
    assert.equal(sentAt({ sent: '' }), undefined);
    assert.equal(sentAt({ sent: 'not a date' }), undefined);
});

test('escaped: anything but printable ASCII is shown as a code point', () => {
    assert.equal(escaped('A B\n'), 'A\\u{a0}B\\u{a}');
});
