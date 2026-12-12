const test = require('node:test');
const assert = require('node:assert/strict');
const { compare, timeline, opponents, sortOpponents } = require('../static/h2h-model.js');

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
test('timeline accumulates wins and losses oldest first, keeping ties flat', () => {
  const result = compare(events, a, b, 2023, 2026);
  const history = timeline(result.rows);
  assert.deepEqual(history.map(point => point.row.event.key), ['old2023', 'missing2025', 'tie2025', 'final2026']);
  assert.deepEqual(history.map(point => point.balance), [-1, 0, 0, -1]);
  assert.deepEqual(history.map(point => [point.winsA, point.winsB]), [[0, 1], [1, 1], [1, 1], [1, 2]]);
  assert.equal(history.at(-1).balance, result.winsA - result.winsB);
  assert.equal(result.rows[0].event.key, 'final2026');
});
test('swapping players flips the timeline and filtering restarts its balance', () => {
  const left = timeline(compare(events, a, b, 2023, 2026).rows);
  const right = timeline(compare(events, b, a, 2023, 2026).rows);
  assert.deepEqual(left.map(point => point.balance + 0), right.map(point => -point.balance + 0));
  assert.deepEqual(timeline(compare(events, a, b, 2025, 2025).rows).map(point => point.balance), [1, 1]);
  assert.deepEqual(timeline([]), []);
});

const pa = { ...a, name: 'Ana' };
const pb = { ...b, name: 'Bruno' };
const pc = { slug: 'c', name: 'Cvita', results: {
  final2026: { rank: 3, points: 200, finalist: true },
  tie2025: { rank: 3, points: 90 },
} };
const outsider = { slug: 'outside', name: 'Dora', results: { unlisted2026: { rank: 1 } } };

test('opponent overview excludes self and non-opponents and keeps selected-player orientation', () => {
  const rows = opponents(events, [pa, pb, pc, outsider], pa, 2023, 2026);
  assert.deepEqual(rows.map(r => [r.player.slug, r.wins, r.losses, r.ties, r.played, r.winRate]),
    [['b', 1, 2, 1, 4, .25], ['c', 1, 0, 1, 2, .5]]);
  const reverse = opponents(events, [pa, pb], pb, 2023, 2026)[0];
  assert.equal(reverse.wins, 2);
  assert.equal(reverse.losses, 1);
  assert.equal(reverse.ties, 1);
});

test('overview combines year, quiz, and category filters and uses final rankings', () => {
  const rows = opponents(events, [pa, pb, pc], pa, 2026, 2026, 'mmm', 'live');
  assert.deepEqual(rows.map(r => [r.player.slug, r.wins, r.losses, r.ties, r.played]),
    [['b', 0, 1, 0, 1], ['c', 1, 0, 0, 1]]);
  const hks = opponents(events, [pa, pb, pc], pa, 2023, 2026, '', 'hks');
  assert.deepEqual(hks.map(r => [r.player.slug, r.wins, r.losses, r.played]), [['b', 0, 1, 1]]);
  assert.deepEqual(opponents(events, [pa, pb], pa, 2026, 2026, 'mmm', 'hks'), []);
});

test('overview includes all-draw records, handles missing points, and has empty states', () => {
  const tied = opponents(events, [pa, pb], pa, 2025, 2025, 'oo')[0];
  assert.equal(tied.played, 1);
  assert.equal(tied.ties, 1);
  assert.equal(tied.winRate, 0);
  const missing = opponents(events, [pa, pb], pa, 2025, 2025, 'mmm')[0];
  assert.equal(missing.wins, 1);
  assert.deepEqual(opponents(events, [pa, pb], null, 2023, 2026), []);
  assert.deepEqual(opponents(events, [pa, pb], pa, 2024, 2024), []);
  assert.deepEqual(opponents(events, [pa], pa, 2023, 2026), []);
});

const standings = [
  { player: { name: 'Ana', slug: 'a' }, wins: 2, played: 2, winRate: 1 },
  { player: { name: 'Bruno', slug: 'b' }, wins: 4, played: 10, winRate: .4 },
  { player: { name: 'Cvita', slug: 'c' }, wins: 4, played: 6, winRate: 4 / 6 },
  { player: { name: 'Dora', slug: 'd' }, wins: 2, played: 10, winRate: .2 },
];

test('overview sorts by encounters, wins, or win percentage without mutating its input', () => {
  const slugs = order => sortOpponents(standings, order).map(r => r.player.slug);
  assert.deepEqual(slugs('meetings'), ['b', 'd', 'c', 'a']);
  assert.deepEqual(slugs('wins'), ['b', 'c', 'd', 'a']);
  assert.deepEqual(slugs('rate'), ['a', 'c', 'b', 'd']);
  assert.deepEqual(slugs('unknown'), slugs('meetings'));
  assert.deepEqual(standings.map(r => r.player.slug), ['a', 'b', 'c', 'd']);
});

test('equal overview records sort by name and slug deterministically', () => {
  const tied = ['z', 'a'].map(slug => ({ player: { name: 'Ana', slug }, wins: 2, played: 4, winRate: .5 }));
  assert.deepEqual(sortOpponents(tied, 'wins').map(r => r.player.slug), ['a', 'z']);
});

test('duplicate player slugs use the same canonical record as detailed comparisons', () => {
  const alias = { slug: pb.slug, name: 'Old name', results: { final2026: { rank: 9 } } };
  const rows = opponents(events, [pa, alias, pb], pa, 2026, 2026);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].player, pb);
  assert.equal(rows[0].wins, 0);
  assert.equal(rows[0].losses, 1);
});
