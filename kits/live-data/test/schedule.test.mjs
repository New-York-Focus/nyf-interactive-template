import { test } from 'node:test';
import assert from 'node:assert/strict';
import { every, activeWindow } from '../worker/schedule.js';

const NORMAL = 15 * 60_000;
const WINDOWS = [{ from: '2026-12-19T05:00:00Z', until: '2026-12-20T05:00:00Z', ms: 5 * 60_000, why: 'December 19 vetoes' }];
const at = (iso) => Date.parse(iso);

test('both edges of a window: in from its first instant, out at its end', () => {
  assert.equal(every(at('2026-12-19T04:59:59.999Z'), NORMAL, WINDOWS), NORMAL);
  assert.equal(every(at('2026-12-19T05:00:00Z'), NORMAL, WINDOWS), 5 * 60_000);
  assert.equal(every(at('2026-12-20T04:59:59.999Z'), NORMAL, WINDOWS), 5 * 60_000);
  assert.equal(every(at('2026-12-20T05:00:00Z'), NORMAL, WINDOWS), NORMAL);
});

test('no windows, or a window slower than normal, never slows anything down', () => {
  assert.equal(every(at('2026-12-19T12:00:00Z'), NORMAL), NORMAL);
  assert.equal(every(at('2026-12-19T12:00:00Z'), NORMAL, [{ ...WINDOWS[0], ms: 60 * 60_000 }]), NORMAL);
});

test('a window that does not read is refused, not ignored', () => {
  assert.throws(() => every(0, NORMAL, [{ from: 'December 19', until: '2026-12-20T05:00:00Z', ms: 1 }]), /bad window/);
  assert.throws(() => every(0, NORMAL, [{ from: '2026-12-20T05:00:00Z', until: '2026-12-19T05:00:00Z', ms: 1 }]), /bad window/);
  assert.throws(() => every(0, NORMAL, [{ ...WINDOWS[0], ms: 0 }]), /bad window/);
  assert.throws(() => every(0, NORMAL, [{ ...WINDOWS[0], from: '2026-12-19T00:00:00' }]), /bad window/);   // no zone
  assert.equal(every(at('2026-12-19T12:00:00Z'), NORMAL, [{ ...WINDOWS[0], from: '2026-12-19T00:00:00-05:00' }]), 5 * 60_000);
});

test('api/status names the window in force', () => {
  assert.deepEqual(activeWindow(at('2026-12-19T12:00:00Z'), WINDOWS), { until: '2026-12-20T05:00:00.000Z', everyMinutes: 5, why: 'December 19 vetoes' });
  assert.equal(activeWindow(at('2026-12-21T12:00:00Z'), WINDOWS), null);
});
