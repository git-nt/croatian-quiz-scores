(function (root) {
  'use strict';

  function compare(events, a, b, from, to, series, category) {
    var result = { rows: [], winsA: 0, winsB: 0, ties: 0 };
    if (!a || !b || a.slug === b.slug) return result;
    events.forEach(function (event) {
      if (event.year === null || event.year < from || event.year > to) return;
      if (series && event.series !== series) return;
      if (category && category !== 'all' && event.category !== category) return;
      var left = a.results[event.key];
      var right = b.results[event.key];
      if (!left || !right) return;
      // Placement is authoritative, even when qualifying points suggest otherwise.
      var winner = left.rank < right.rank ? 'a' : left.rank > right.rank ? 'b' : 'tie';
      if (winner === 'a') result.winsA++;
      else if (winner === 'b') result.winsB++;
      else result.ties++;
      result.rows.push({ event: event, a: left, b: right, winner: winner });
    });
    return result;
  }

  function timeline(rows) {
    var balance = 0;
    var winsA = 0, winsB = 0;
    // Comparison rows are newest first; the running record starts at the oldest.
    return rows.slice().reverse().map(function (row) {
      balance += row.winner === 'a' ? 1 : row.winner === 'b' ? -1 : 0;
      if (row.winner === 'a') winsA++;
      if (row.winner === 'b') winsB++;
      return { row: row, balance: balance, winsA: winsA, winsB: winsB };
    });
  }

  function opponents(events, players, player, from, to, series, category) {
    if (!player) return [];
    // Match the canonical identity used by the detailed view's slug lookup.
    var unique = new Map(players.map(function (other) { return [other.slug, other]; }));
    return Array.from(unique.values()).filter(function (other) { return other.slug !== player.slug; }).map(function (other) {
      var result = compare(events, player, other, from, to, series, category);
      return { player: other, wins: result.winsA, losses: result.winsB, ties: result.ties,
        played: result.rows.length, winRate: result.rows.length ? result.winsA / result.rows.length : 0 };
    }).filter(function (row) { return row.played > 0; });
  }

  function sortOpponents(rows, order) {
    return rows.slice().sort(function (a, b) {
      var primary = order === 'wins' ? b.wins - a.wins :
        order === 'rate' ? b.winRate - a.winRate : b.played - a.played;
      return primary || b.played - a.played || b.wins - a.wins ||
        a.player.name.localeCompare(b.player.name, 'hr', { sensitivity: 'base' }) ||
        a.player.slug.localeCompare(b.player.slug);
    });
  }

  var api = { compare: compare, timeline: timeline, opponents: opponents, sortOpponents: sortOpponents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HeadToHead = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
