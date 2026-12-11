const test = require('node:test');
const assert = require('node:assert/strict');
const { compare } = require('../static/h2h-model.js');

const events = [
  { key: 'final2026', year: 2026, series: 'mmm', category: 'live' },
  { key: 'tie2025', year: 2025, series: 'oo', category: 'live' },
  { key: 'missing2025', year: 2025, series: 'mmm', category: 'live' },
  { key: 'onlyA2024', year: 2024 },
  { key: 'onlyB2024', year: 2024 },
  { key: 'old2023', year: 2023, series: 'wqc', category: 'hks' },
];
const a = { slug: 'a', results: {
  final2026: { rank: 2, points: 140, finalist: true },
  tie2025: { rank: 3, points: 90 },
  missing2025: { rank: 1, points: null },
  onlyA2024: { rank: 1, points: 70 },
  old2023: { rank: 5, points: 80 },
} };
const b = { slug: 'b', results: {
  final2026: { rank: 1, points: 130, finalist: true },
  tie2025: { rank: 3, points: 90 },
  missing2025: { rank: 2, points: null },
  onlyB2024: { rank: 1, points: 70 },
  old2023: { rank: 3, points: 85 },
} };

test('only shared appearances count, preserving supplied event order', () => {
  const result = compare(events, a, b, 2023, 2026);
  assert.deepEqual(result.rows.map(row => row.event.key), ['final2026', 'tie2025', 'missing2025', 'old2023']);
  assert.equal(result.winsA, 1);
  assert.equal(result.winsB, 2);
  assert.equal(result.ties, 1);
});
test('final placement determines winner even when the other finalist has more points', () => {
  const result = compare(events, a, b, 2026, 2026);
  assert.equal(result.winsB, 1);
  assert.equal(result.rows[0].winner, 'b');
});
test('inclusive year bounds and single-year filter retain ties and missing scores', () => {
  const result = compare(events, a, b, 2025, 2025);
  assert.equal(result.rows.length, 2);
  assert.equal(result.winsA, 1);
  assert.equal(result.ties, 1);
  assert.equal(result.rows[1].a.points, null);
});
test('same player, missing selection and years without shared appearances are empty', () => {
  for (const result of [compare(events, a, a, 2023, 2026), compare(events, a, null, 2023, 2026), compare(events, a, b, 2024, 2024)]) {
    assert.deepEqual(result, { rows: [], winsA: 0, winsB: 0, ties: 0 });
  }
});
test('swapping players reverses wins and keeps ties', () => {
  const left = compare(events, a, b, 2023, 2026);
  const right = compare(events, b, a, 2023, 2026);
  assert.equal(left.winsA, right.winsB);
  assert.equal(left.winsB, right.winsA);
  assert.equal(left.ties, right.ties);
});
test('quiz series combines with year range and shared attendance', () => {
  const mmm = compare(events, a, b, 2025, 2026, 'mmm');
  assert.deepEqual(mmm.rows.map(row => row.event.key), ['final2026', 'missing2025']);
  assert.equal(mmm.winsA, 1);
  assert.equal(mmm.winsB, 1);
  const osijek = compare(events, a, b, 2025, 2025, 'oo');
  assert.equal(osijek.ties, 1);
  assert.equal(osijek.rows.length, 1);
  assert.equal(compare(events, a, b, 2026, 2026, 'oo').rows.length, 0);
});
test('Open and HKS categories select only their individual quiz results', () => {
  const live = compare(events, a, b, 2023, 2026, '', 'live');
  assert.deepEqual(live.rows.map(row => row.event.key), ['final2026', 'tie2025', 'missing2025']);
  const hks = compare(events, a, b, 2023, 2026, '', 'hks');
  assert.deepEqual(hks.rows.map(row => row.event.key), ['old2023']);
  assert.equal(compare(events, a, b, 2023, 2026, '', 'all').rows.length, 4);
});
