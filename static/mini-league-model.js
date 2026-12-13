(function (root) {
  'use strict';
  var MAX_PLAYERS = 8;

  function matchScores(a, b) {
    var mixedFinal = !!a.finalist !== !!b.finalist;
    var left = mixedFinal && a.finalist ? a.regular : a.points;
    var right = mixedFinal && b.finalist ? b.regular : b.points;
    return Number.isFinite(left) && Number.isFinite(right) ? [left, right] : null;
  }

  function build(events, selected, options) {
    options = options || {};
    var players = Array.from(new Map(selected.filter(Boolean).map(function (p) { return [p.slug, p]; })).values());
    var result = { players: players, candidates: [], events: [], rounds: [], standings: [], matchups: {}, fixtures: 0 };
    if (players.length < 2 || players.length > MAX_PLAYERS) return result;
    var excluded = new Set(options.excluded || []);
    result.candidates = events.filter(function (event) {
      if (!Number.isInteger(event.year)) return false;
      if (options.from != null && event.year < options.from) return false;
      if (options.to != null && event.year > options.to) return false;
      if (options.category && options.category !== 'all' && event.category !== options.category) return false;
      if (options.series && event.series !== options.series) return false;
      return players.every(function (p) {
        var entry = p.results[event.key];
        return entry && Number.isFinite(entry.rank) && entry.rank >= 1;
      });
    });
    result.events = result.candidates.filter(function (event) { return !excluded.has(event.key); });
    var rounds = new Map(result.events.map(function (event) { return [event.key, { event: event, matches: [] }]; }));
    result.rounds = Array.from(rounds.values());
    var rows = new Map(players.map(function (p) {
      result.matchups[p.slug] = {};
      return [p.slug, { player: p, wins: 0, draws: 0, losses: 0, played: 0, points: 0, tiePoints: 0,
        pointsFor: 0, pointsAgainst: 0, scoreDifference: 0, scoredMatches: 0 }];
    }));
    players.forEach(function (a, i) {
      players.slice(i + 1).forEach(function (b) {
        var left = { wins: 0, draws: 0, losses: 0, played: result.events.length };
        var pointsA = 0, pointsB = 0, scoredMatches = 0;
        result.events.forEach(function (event) {
          var ar = a.results[event.key].rank, br = b.results[event.key].rank;
          if (ar < br) left.wins++;
          else if (ar > br) left.losses++;
          else left.draws++;
          var scores = matchScores(a.results[event.key], b.results[event.key]);
          if (scores) { pointsA += scores[0]; pointsB += scores[1]; scoredMatches++; }
          rounds.get(event.key).matches.push({ a: a, b: b, scoreA: scores ? scores[0] : null,
            scoreB: scores ? scores[1] : null,
            withFinal: !!a.results[event.key].finalist && !!b.results[event.key].finalist,
            winner: ar < br ? 'a' : ar > br ? 'b' : 'draw' });
        });
        var right = { wins: left.losses, draws: left.draws, losses: left.wins, played: left.played };
        result.matchups[a.slug][b.slug] = left;
        result.matchups[b.slug][a.slug] = right;
        [[a, left], [b, right]].forEach(function (pair) {
          var row = rows.get(pair[0].slug), record = pair[1];
          ['wins', 'draws', 'losses', 'played'].forEach(function (key) { row[key] += record[key]; });
          row.points += 3 * record.wins + record.draws;
          row.pointsFor += pair[0] === a ? pointsA : pointsB;
          row.pointsAgainst += pair[0] === a ? pointsB : pointsA;
          row.scoredMatches += scoredMatches;
          row.scoreDifference = row.pointsFor - row.pointsAgainst;
        });
      });
    });
    result.standings = Array.from(rows.values());
    result.standings.forEach(function (row) {
      result.standings.filter(function (other) { return other !== row && other.points === row.points; })
        .forEach(function (other) {
          var record = result.matchups[row.player.slug][other.player.slug];
          row.tiePoints += 3 * record.wins + record.draws;
        });
    });
    result.standings.sort(function (a, b) {
      return b.points - a.points || b.tiePoints - a.tiePoints ||
        a.player.name.localeCompare(b.player.name, 'hr', { sensitivity: 'base' }) || a.player.slug.localeCompare(b.player.slug);
    });
    result.standings.forEach(function (row, index, list) {
      var previous = list[index - 1];
      row.position = previous && previous.points === row.points && previous.tiePoints === row.tiePoints ? previous.position : index + 1;
    });
    result.fixtures = result.events.length * players.length * (players.length - 1) / 2;
    return result;
  }
  var api = { build: build, MAX_PLAYERS: MAX_PLAYERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MiniLeague = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
