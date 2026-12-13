const test = require('node:test');
const assert = require('node:assert/strict');
const { build, MAX_PLAYERS } = require('../static/mini-league-model.js');

const events = [
  { key: 'open2026', year: 2026, series: 'mmm', category: 'live' },
  { key: 'tie2025', year: 2025, series: 'oo', category: 'live' },
  { key: 'wqc2025', year: 2025, series: 'wqc', category: 'hks' },
  { key: 'partial2024', year: 2024, series: 'mmm', category: 'live' },
];
const a = { slug: 'a', name: 'Ana', results: {
  open2026: { rank: 2, points: 160, finalist: true }, tie2025: { rank: 1 }, wqc2025: { rank: 3 }, partial2024: { rank: 1 }
} };
const b = { slug: 'b', name: 'Bruno', results: {
  open2026: { rank: 1, points: 140, finalist: true }, tie2025: { rank: 1 }, wqc2025: { rank: 2 }, partial2024: { rank: 2 }
} };
const c = { slug: 'c', name: 'Cvita', results: {
  open2026: { rank: 3, points: null }, tie2025: { rank: 4 }, wqc2025: { rank: 1 }
} };

test('only quizzes attended by every selected player form the common schedule', () => {
  const league = build(events, [a, b, c]);
  assert.deepEqual(league.events.map(e => e.key), ['open2026', 'tie2025', 'wqc2025']);
  assert.equal(league.fixtures, 9);
  for (const row of league.standings) {
    assert.equal(row.played, 6);
    assert.equal(row.wins + row.draws + row.losses, row.played);
    assert.equal(row.points, 3 * row.wins + row.draws);
  }
  assert.equal(build(events, [a, b]).events.length, 4);
});

test('final placement determines results even when qualifying or total points suggest otherwise', () => {
  const league = build(events, [a, b, c], { from: 2026, to: 2026 });
  assert.deepEqual(league.standings.map(r => [r.player.slug, r.points]), [['b', 6], ['a', 3], ['c', 0]]);
  assert.deepEqual(league.matchups.a.b, { wins: 0, draws: 0, losses: 1, played: 1 });
});

test('draws earn one point for each player, wins earn three, and losses earn zero', () => {
  const league = build(events, [a, b, c], { series: 'oo' });
  assert.deepEqual(league.standings.map(r => [r.player.slug, r.wins, r.draws, r.losses, r.points]),
    [['a', 1, 1, 0, 4], ['b', 1, 1, 0, 4], ['c', 0, 0, 2, 0]]);
  assert.equal(league.standings[0].position, 1);
  assert.equal(league.standings[1].position, 1);
  assert.equal(league.standings[2].position, 3);
});

test('ten all-draw quizzes yield 0–10–0 and ten points for both players', () => {
  const quizzes = Array.from({ length: 10 }, (_, i) => ({ key: 'q' + i, year: 2026 }));
  const results = Object.fromEntries(quizzes.map(e => [e.key, { rank: 2 }]));
  const league = build(quizzes, [{ ...a, results }, { ...b, results }]);
  assert.ok(league.standings.every(r => r.wins === 0 && r.draws === 10 && r.losses === 0 && r.points === 10 && r.position === 1));
});

test('year, category, series and explicit event exclusions combine without changing candidates', () => {
  const league = build(events, [a, b, c], { from: 2025, to: 2026, category: 'live', excluded: ['tie2025'] });
  assert.deepEqual(league.candidates.map(e => e.key), ['open2026', 'tie2025']);
  assert.deepEqual(league.events.map(e => e.key), ['open2026']);
  assert.equal(build(events, [a, b, c], { category: 'hks', series: 'mmm' }).events.length, 0);
  assert.deepEqual(build(events, [a, b, c], { category: 'hks' }).events.map(e => e.key), ['wqc2025']);
});

test('one missing or invalid rank excludes that quiz from every pairing', () => {
  for (const invalid of [null, undefined, NaN, 0, -1, '2']) {
    const altered = { ...c, results: { ...c.results, open2026: { rank: invalid } } };
    const league = build(events, [a, b, altered], { from: 2026 });
    assert.equal(league.events.length, 0);
    assert.equal(league.matchups.a.b.played, 0);
  }
});

test('pair records mirror each other and totals conserve wins, losses and draws', () => {
  const league = build(events, [a, b, c]);
  let wins = 0, losses = 0, draws = 0;
  for (const row of league.standings) {
    wins += row.wins; losses += row.losses; draws += row.draws;
    for (const other of league.standings) {
      if (row === other) continue;
      const left = league.matchups[row.player.slug][other.player.slug];
      const right = league.matchups[other.player.slug][row.player.slug];
      assert.equal(left.wins, right.losses);
      assert.equal(left.draws, right.draws);
    }
  }
  assert.equal(wins, losses);
  assert.equal(wins + draws / 2, league.fixtures);
});

test('reordering the selection does not change rankings or records', () => {
  const forward = build(events, [a, b, c]);
  const reverse = build(events, [c, b, a]);
  assert.deepEqual(forward.standings, reverse.standings);
  assert.deepEqual(forward.matchups, reverse.matchups);
});

test('head-to-head points among equally ranked players decide the tiebreak', () => {
  const quizzes = [1, 2, 3].map(i => ({ key: 'q' + i, year: 2026 }));
  const make = (slug, ranks) => ({ slug, name: slug,
    results: Object.fromEntries(ranks.map((rank, i) => ['q' + (i + 1), { rank }])) });
  const league = build(quizzes, [make('z', [1, 1, 4]), make('a', [2, 2, 2]),
    make('c', [3, 4, 1]), make('d', [4, 3, 3])]);
  const winner = league.standings[0], runner = league.standings[1];
  assert.equal(winner.points, 18);
  assert.equal(runner.points, 18);
  assert.equal(winner.player.slug, 'z');
  assert.equal(winner.tiePoints, 6);
  assert.equal(runner.tiePoints, 3);
  assert.equal(winner.position, 1);
  assert.equal(runner.position, 2);
});

test('unresolved circular ties share a position, not an arbitrary alphabetical sporting advantage', () => {
  const quizzes = [1, 2, 3].map(i => ({ key: 'q' + i, year: 2026 }));
  const make = (slug, ranks) => ({ slug, name: slug,
    results: Object.fromEntries(ranks.map((rank, i) => ['q' + (i + 1), { rank }])) });
  const league = build(quizzes, [make('a', [1, 2, 3]), make('b', [2, 3, 1]), make('c', [3, 1, 2])]);
  assert.ok(league.standings.every(r => r.points === 9 && r.tiePoints === 9 && r.position === 1));
});

test('selection supports two through eight unique players and deduplicates identities', () => {
  assert.equal(MAX_PLAYERS, 8);
  assert.equal(build(events, []).standings.length, 0);
  assert.equal(build(events, [a]).standings.length, 0);
  assert.equal(build(events, [a, a]).standings.length, 0);
  assert.equal(build(events, [a, b, a]).standings.length, 2);
  const eight = Array.from({ length: 8 }, (_, i) => ({ ...a, slug: 'p' + i, name: 'P' + i }));
  assert.equal(build(events, eight).standings.length, 8);
  assert.equal(build(events, eight).fixtures, 4 * 28);
  assert.equal(build(events, eight.concat({ ...b, slug: 'ninth' })).standings.length, 0);
});

test('no common quizzes and excluding all common quizzes retain useful empty states', () => {
  const outsider = { slug: 'z', name: 'Z', results: { unrelated: { rank: 1 } } };
  assert.equal(build(events, [a, outsider]).candidates.length, 0);
  const excluded = build(events, [a, b], { excluded: events.map(e => e.key) });
  assert.equal(excluded.candidates.length, 4);
  assert.equal(excluded.events.length, 0);
  assert.ok(excluded.standings.every(r => r.points === 0));
});

const scoredEvent = [{ key: 'q', year: 2026 }];
const scorer = (slug, rank, points, regular, finalist) => ({ slug, name: slug,
  results: { q: { rank, points, regular, finalist } } });

test('quiz scores are counted per match, with final totals only between two finalists', () => {
  const league = build(scoredEvent, [scorer('a', 1, 200, 150, true),
    scorer('b', 2, 190, 140, true), scorer('c', 3, 130, 130, false)]);
  assert.deepEqual(league.standings.map(r => [r.player.slug, r.pointsFor, r.pointsAgainst, r.scoreDifference, r.scoredMatches]),
    [['a', 350, 320, 30, 2], ['b', 330, 330, 0, 2], ['c', 260, 290, -30, 2]]);
  assert.deepEqual(league.standings.map(r => r.points), [6, 3, 0]);
});

test('mixed-final matchups compare regular scores, but their outcome still uses final placements', () => {
  const league = build(scoredEvent, [scorer('a', 1, 180, 90, true), scorer('b', 2, 95, 95, false)]);
  assert.equal(league.standings[0].player.slug, 'a');
  assert.equal(league.standings[0].pointsFor, 90);
  assert.equal(league.standings[0].pointsAgainst, 95);
  assert.equal(league.standings[0].scoreDifference, -5);
  assert.equal(league.standings[0].points, 3);
});

test('missing scores skip the whole pair symmetrically and are not invented as zero', () => {
  const league = build(scoredEvent, [scorer('a', 1, 200, null, true),
    scorer('b', 2, 180, 140, true), scorer('c', 3, 90, 90, false)]);
  assert.deepEqual(league.standings.map(r => [r.scoredMatches, r.played]), [[1, 2], [2, 2], [1, 2]]);
  assert.equal(league.standings[0].pointsFor, 200);
  assert.equal(league.standings[0].scoreDifference, 20);
  assert.equal(league.standings.reduce((n, r) => n + r.scoreDifference, 0), 0);
});

test('real zero and fractional scores count, and event exclusions remove their score totals', () => {
  const selected = [scorer('a', 1, 0.5, 0.5, false), scorer('b', 2, 0, 0, false)];
  const league = build(scoredEvent, selected);
  assert.equal(league.standings[0].pointsFor, 0.5);
  assert.equal(league.standings[0].scoreDifference, 0.5);
  assert.equal(league.standings[1].pointsFor, 0);
  assert.equal(league.standings[1].scoredMatches, 1);
  const empty = build(scoredEvent, selected, { excluded: ['q'] });
  assert.ok(empty.standings.every(r => r.pointsFor === 0 && r.pointsAgainst === 0 && r.scoredMatches === 0));
});

test('quiz-by-quiz details expose every distinct pairing with the same score basis as the totals', () => {
  const league = build(scoredEvent, [scorer('a', 1, 200, 150, true),
    scorer('b', 2, 190, 140, true), scorer('c', 3, 130, 130, false)]);
  assert.equal(league.rounds.length, 1);
  assert.equal(league.rounds[0].matches.length, 3);
  assert.deepEqual(league.rounds[0].matches.map(m => [m.a.slug, m.b.slug, m.scoreA, m.scoreB, m.withFinal, m.winner]),
    [['a', 'b', 200, 190, true, 'a'], ['a', 'c', 150, 130, false, 'a'], ['b', 'c', 140, 130, false, 'a']]);
  for (const row of league.standings) {
    const sum = league.rounds.flatMap(r => r.matches).reduce((n, m) => n +
      (m.a.slug === row.player.slug ? m.scoreA : m.b.slug === row.player.slug ? m.scoreB : 0), 0);
    assert.equal(sum, row.pointsFor);
  }
});

test('excluded quizzes have no round details; missing pair scores stay missing and draws stay explicit', () => {
  const selected = [scorer('a', 1, null, null, false), scorer('b', 1, 100, 100, false)];
  const league = build(scoredEvent, selected);
  assert.equal(league.rounds[0].matches[0].scoreA, null);
  assert.equal(league.rounds[0].matches[0].scoreB, null);
  assert.equal(league.rounds[0].matches[0].winner, 'draw');
  assert.deepEqual(build(scoredEvent, selected, { excluded: ['q'] }).rounds, []);
});
