// Adapted from Veto Watch's test/manual.test.js, with its bills and decisions as the project's own shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyManual, checkEntries } from '../source/manual.mjs';

const TYPES = ['vetoed', 'signed', 'amended'];
const bill = (id, extra = {}) => ({ id, decision: null, veto: null, ...extra });
const opts = {
  recorded: (b) => b.decision,
  agrees: (own, e) => (own.type === 'vetoed') === (e.decision === 'vetoed'),
  apply: (b, e) => { b.decision = { type: e.decision, date: e.date }; b.veto = e.veto ?? null; },
  check: (id, e) => [
    ...(TYPES.includes(e.decision) ? [] : [`decision must be one of ${TYPES.join(', ')}`]),
    ...(/^\d{4}-\d\d-\d\d$/.test(e.date || '') ? [] : ['date must read like 2026-12-18']),
  ],
  file: 'source/decisions-manual.json',
};

test('an entry fills a record that has no value of its own', () => {
  const bills = [bill('A9349'), bill('S1')];
  const r = applyManual(bills, { _about: 'note', A9349: { decision: 'vetoed', date: '2026-12-18', source: 'Press office list, from Kyle' } }, opts);
  assert.deepEqual(r, { applied: ['A9349'], recorded: [], conflicts: [] });
  assert.deepEqual(bills[0].decision, { type: 'vetoed', date: '2026-12-18' });
  assert.equal(bills[1].decision, null);
});

test('the record wins: an agreeing entry is reported for removal, a disagreeing one as a conflict', () => {
  const bills = [
    bill('A1', { decision: { type: 'vetoed', date: '2026-12-19' }, veto: 90 }),
    bill('A2', { decision: { type: 'amended', date: '2026-12-19' } }),
    bill('A3', { decision: { type: 'signed', date: '2026-12-19' } }),
  ];
  const r = applyManual(bills, {
    A1: { decision: 'vetoed', date: '2026-12-18', source: 's' },
    A2: { decision: 'signed', date: '2026-12-19', source: 's' },
    A3: { decision: 'vetoed', date: '2026-12-19', source: 's' },
  }, opts);
  assert.deepEqual(r.recorded, ['A1', 'A2']);
  assert.equal(r.conflicts.length, 1);
  assert.match(r.conflicts[0], /^A3:/);
  assert.equal(bills[0].veto, 90);                  // the record's own values stay
  assert.equal(bills[2].decision.type, 'signed');   // the site shows the record's
});

test('entries that do not read fail the build: unknown id, no source, the project\'s own checks', () => {
  const ids = new Set(['A9349']);
  assert.deepEqual(checkEntries({ A9349: { decision: 'vetoed', date: '2026-12-18', source: 's', added: '2026-12-20' } }, ids, opts.check), []);
  assert.equal(checkEntries({ A9349B: { decision: 'vetoed', date: '2026-12-18', source: 's' } }, ids, opts.check).length, 1);
  assert.equal(checkEntries({ A9349: { decision: 'veto', date: 'December 18', source: '', added: 'today' } }, ids, opts.check).length, 4);
  assert.equal(checkEntries({ A9349: 'vetoed' }, ids).length, 1);
  assert.throws(() => applyManual([bill('A9349')], { A9349: { decision: 'veto', date: '2026-12-18', source: 's' } }, opts), /decisions-manual\.json: A9349: decision/);
});
