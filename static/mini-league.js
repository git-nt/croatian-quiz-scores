(function () {
  'use strict';
  var root = document.querySelector('[data-mini-league]');
  if (!root) return;
  var data = JSON.parse(document.getElementById('league-data').textContent);
  var players = new Map(data.players.map(function (p) { return [p.slug, p]; }));
  var keys = new Set(data.events.map(function (e) { return e.key; }));
  var years = data.events.map(function (e) { return e.year; }).filter(Number.isInteger);
  if (!years.length) return;
  var minYear = Math.min.apply(null, years), maxYear = Math.max.apply(null, years);
  var params = new URLSearchParams(location.search);
  var picker = document.getElementById('league-picker'), input = document.getElementById('league-player');
  var from = document.getElementById('league-from'), to = document.getElementById('league-to');
  var categories = Array.from(root.querySelectorAll('[data-league-category]'));
  var series = Array.from(root.querySelectorAll('[data-league-series]'));
  var state = {
    selected: Array.from(new Set((params.get('players') || '').split(',').filter(function (slug) { return players.has(slug); }))).slice(0, MiniLeague.MAX_PLAYERS),
    category: ['live', 'hks'].includes(params.get('cat')) ? params.get('cat') : 'all',
    series: '',
    excluded: new Set((params.get('exclude') || '').split(',').filter(function (key) { return keys.has(key); }))
  };
  var selectedSeries = series.find(function (button) { return button.dataset.leagueSeries && button.dataset.leagueSeries === params.get('series'); });
  if (selectedSeries) { state.series = selectedSeries.dataset.leagueSeries; state.category = selectedSeries.dataset.category; }
  function initialYear(key, fallback) {
    var value = params.get(key);
    return value && /^\d{4}$/.test(value) ? Math.max(minYear, Math.min(maxYear, +value)) : fallback;
  }
  [from, to].forEach(function (slider) { slider.min = minYear; slider.max = maxYear; });
  from.value = initialYear('from', minYear); to.value = initialYear('to', maxYear);
  var base = root.dataset.baseUrl || '';
  var number = new Intl.NumberFormat('hr-HR', { maximumFractionDigits: 2, useGrouping: false });

  function node(parent, tag, text, className) {
    var element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (className) element.className = className;
    parent.appendChild(element);
    return element;
  }
  function recordText(record) { return record.wins + '–' + record.draws + '–' + record.losses; }
  function quizScore(value, maximum) {
    return Number.isFinite(value) ? number.format(value) + (maximum ? '/' + number.format(maximum) : '') : '—';
  }
  function quizCount(count) {
    var last = count % 10, lastTwo = count % 100;
    return count + (last === 1 && lastTwo !== 11 ? ' kviz' : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? ' kviza' : ' kvizova');
  }
  function bounds() { return { from: Math.min(+from.value, +to.value), to: Math.max(+from.value, +to.value) }; }
  function writeURL() {
    var url = new URL(location.href), range = bounds();
    url.search = '';
    if (state.selected.length) url.searchParams.set('players', state.selected.join(','));
    if (state.category !== 'all') url.searchParams.set('cat', state.category);
    if (state.series) url.searchParams.set('series', state.series);
    if (range.from !== minYear) url.searchParams.set('from', range.from);
    if (range.to !== maxYear) url.searchParams.set('to', range.to);
    if (state.excluded.size) url.searchParams.set('exclude', Array.from(state.excluded).join(','));
    history.replaceState(null, '', url);
    return url.href;
  }
  function renderRoster() {
    var list = document.getElementById('league-players');
    list.replaceChildren();
    state.selected.forEach(function (slug) {
      var player = players.get(slug), item = node(list, 'li');
      node(item, 'span', player.name);
      var remove = node(item, 'button', '×');
      remove.type = 'button'; remove.setAttribute('aria-label', 'Ukloni igrača ' + player.name);
      remove.addEventListener('click', function () {
        state.selected = state.selected.filter(function (value) { return value !== slug; });
        render(true); input.focus();
      });
    });
    picker.dataset.excludeSlugs = state.selected.join(',');
    picker.dataset.currentSlug = '';
    document.getElementById('league-player-count').textContent = state.selected.length + '/' + MiniLeague.MAX_PLAYERS;
    input.disabled = state.selected.length === MiniLeague.MAX_PLAYERS;
    input.placeholder = input.disabled ? 'Odabrano je 8 igrača' : 'Tražite igrača…';
    document.getElementById('league-status').textContent = state.selected.length === 0 ? 'Odaberite od 2 do 8 igrača.' :
      state.selected.length === 1 ? 'Dodajte još barem jednog igrača.' : '';
  }
  function renderFilters() {
    var range = bounds(), width = maxYear - minYear || 1;
    document.getElementById('league-year-from').textContent = range.from;
    document.getElementById('league-year-to').textContent = range.to;
    from.setAttribute('aria-label', +from.value <= +to.value ? 'Od godine' : 'Do godine');
    to.setAttribute('aria-label', +from.value <= +to.value ? 'Do godine' : 'Od godine');
    [from, to].forEach(function (slider) { slider.setAttribute('aria-valuetext', slider.value + '.'); });
    var fill = document.getElementById('league-year-fill');
    fill.style.left = (range.from - minYear) / width * 100 + '%';
    fill.style.width = (range.to - range.from) / width * 100 + '%';
    var narrowed = range.from !== minYear || range.to !== maxYear;
    document.getElementById('league-years').classList.toggle('narrowed', narrowed);
    document.getElementById('league-reset-years').hidden = !narrowed;
    categories.forEach(function (button) {
      var active = button.dataset.leagueCategory === state.category;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
    });
    document.getElementById('league-series').hidden = state.category === 'all';
    series.forEach(function (button) {
      button.hidden = !!button.dataset.category && button.dataset.category !== state.category;
      var active = button.dataset.leagueSeries === state.series;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
    });
  }
  function renderStandings(league) {
    var body = document.getElementById('league-standings');
    body.replaceChildren();
    league.standings.forEach(function (row) {
      var tr = node(body, 'tr', null, row.position === 1 ? 'league-leader' : '');
      node(tr, 'td', row.position);
      var name = node(tr, 'th'); name.scope = 'row';
      var link = node(name, 'a', row.player.name); link.href = base + '/players/' + encodeURIComponent(row.player.slug) + '/';
      node(tr, 'td', row.wins);
      node(tr, 'td', row.draws);
      node(tr, 'td', row.losses);
      var incomplete = row.scoredMatches !== row.played;
      var suffix = incomplete ? '*' : '';
      node(tr, 'td', row.scoredMatches ? number.format(row.pointsFor) + suffix : '—', 'league-score');
      var difference = Math.round(row.scoreDifference * 100) / 100;
      node(tr, 'td', row.scoredMatches ? (difference > 0 ? '+' : '') + number.format(difference) + suffix : '—',
        'league-score' + (difference > 0 ? ' league-positive' : difference < 0 ? ' league-negative' : ''));
      node(tr, 'td', number.format(row.points), 'league-points');
    });
    document.getElementById('league-incomplete-scores').hidden = !league.standings.some(function (row) { return row.scoredMatches < row.played; });
    document.getElementById('league-quiz-count').textContent = quizCount(league.events.length);
  }
  function renderMatrix(league) {
    var table = document.getElementById('league-matrix'); table.replaceChildren();
    node(table, 'caption', 'Pobjede–neriješeno–porazi igrača u retku protiv igrača u stupcu.', 'h2h-sr-only');
    var head = node(node(table, 'thead'), 'tr'); node(head, 'th', 'Igrač').scope = 'col';
    league.standings.forEach(function (row) { node(head, 'th', row.player.name).scope = 'col'; });
    var body = node(table, 'tbody');
    league.standings.forEach(function (row) {
      var tr = node(body, 'tr'); node(tr, 'th', row.player.name).scope = 'row';
      league.standings.forEach(function (other) {
        if (row === other) { node(tr, 'td', '—', 'league-self'); return; }
        var record = league.matchups[row.player.slug][other.player.slug];
        var tone = record.wins > record.losses ? 'ahead' : record.wins < record.losses ? 'behind' : 'even';
        var cell = node(tr, 'td', recordText(record), 'league-record league-' + tone);
        cell.setAttribute('aria-label', row.player.name + ' protiv ' + other.player.name + ': ' + record.wins + ' pobjeda, ' + record.draws + ' neriješeno, ' + record.losses + ' poraza');
      });
    });
  }
  function renderRound(container, event, selected) {
    var round = MiniLeague.build([event], selected), limits = event.limits || {};
    if (state.excluded.has(event.key)) node(container, 'p', 'Ovaj kviz nije uključen u poredak lige.', 'league-round-note');
    var scroll = node(container, 'div', null, 'league-table-scroll');
    scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', event.label + ': rezultati igrača');
    var table = node(scroll, 'table', null, 'league-table league-round-table');
    node(table, 'caption', event.label + ': konačni plasmani, kviz-bodovi i bodovi u ligi.', 'h2h-sr-only');
    var head = node(node(table, 'thead'), 'tr');
    ['Igrač', 'Plasman', 'Osn.', 'Fin.', 'Ukupno', 'Bodovi'].forEach(function (label) { node(head, 'th', label).scope = 'col'; });
    var body = node(table, 'tbody');
    round.standings.forEach(function (row) {
      var result = row.player.results[event.key], tr = node(body, 'tr');
      node(tr, 'th', row.player.name).scope = 'row';
      node(tr, 'td', '#' + result.rank);
      node(tr, 'td', quizScore(result.finalist ? result.regular : result.points, limits.regular));
      var finalScore = result.finalist && Number.isFinite(result.points) && Number.isFinite(result.regular) ? result.points - result.regular : null;
      node(tr, 'td', quizScore(finalScore, limits.final));
      node(tr, 'td', quizScore(result.points, result.finalist ? limits.total : limits.regular));
      node(tr, 'td', row.points, 'league-points');
    });
    node(container, 'p', 'Osn. = osnovni dio · Fin. = finale · Bodovi = bodovi lige u ovom kvizu.', 'league-round-note');
    var eventLink = node(container, 'a', 'Svi rezultati kviza', 'league-round-link');
    eventLink.href = base + '/events/' + encodeURIComponent(event.key) + '/';
    var fixtures = node(container, 'details', null, 'league-round-fixtures');
    node(fixtures, 'summary', 'Susreti (' + round.fixtures + ')');
    var matchTable = node(fixtures, 'table', null, 'league-table league-fixtures');
    node(matchTable, 'caption', 'Rezultati svakog susreta u kvizu ' + event.label, 'h2h-sr-only');
    var columns = node(matchTable, 'colgroup');
    node(columns, 'col'); node(columns, 'col', null, 'league-fixture-score-column'); node(columns, 'col');
    var matches = node(matchTable, 'tbody');
    round.rounds[0].matches.forEach(function (match) {
      var tr = node(matches, 'tr');
      node(tr, 'td', match.a.name, match.winner === 'a' ? 'league-fixture-winner' : '');
      var score = node(tr, 'td', null, 'league-fixture-score');
      var maximum = match.withFinal ? limits.total : limits.regular;
      node(score, 'strong', quizScore(match.scoreA, maximum) + ' – ' + quizScore(match.scoreB, maximum));
      node(score, 'span', match.withFinal ? 'Finale uključeno' : 'Osnovni dio');
      node(tr, 'td', match.b.name, match.winner === 'b' ? 'league-fixture-winner' : '');
    });
  }
  function renderEvents(league) {
    var panel = document.getElementById('league-events-panel');
    panel.hidden = !league.candidates.length;
    document.getElementById('league-events-count').textContent = league.events.length + '/' + league.candidates.length;
    document.getElementById('league-select-all').disabled = league.events.length === league.candidates.length;
    document.getElementById('league-select-all').parentElement.hidden = league.events.length === league.candidates.length;
    var list = document.getElementById('league-events');
    var open = new Set(Array.from(list.querySelectorAll('.league-round[open]')).map(function (item) { return item.dataset.eventKey; }));
    list.replaceChildren();
    league.candidates.forEach(function (event) {
      var item = node(list, 'li'), checkbox = node(item, 'input');
      checkbox.type = 'checkbox'; checkbox.id = 'league-event-' + event.key;
      checkbox.checked = !state.excluded.has(event.key);
      checkbox.setAttribute('aria-label', 'Uključi ' + event.label);
      var details = node(item, 'details', null, 'league-round');
      details.dataset.eventKey = event.key;
      var summary = node(details, 'summary', event.label);
      if (!checkbox.checked) node(summary, 'span', 'Isključeno', 'league-round-excluded');
      var content = node(details, 'div', null, 'league-round-body'), loaded = false;
      details.addEventListener('toggle', function () {
        if (details.open && !loaded) { renderRound(content, event, league.players); loaded = true; }
      });
      details.open = open.has(event.key);
      checkbox.addEventListener('change', function () {
        if (checkbox.checked) state.excluded.delete(event.key); else state.excluded.add(event.key);
        render(true);
        document.getElementById(checkbox.id).focus();
      });
    });
  }
  function render(updateURL) {
    renderRoster(); renderFilters();
    var range = bounds();
    var league = MiniLeague.build(data.events, state.selected.map(function (slug) { return players.get(slug); }), {
      from: range.from, to: range.to, category: state.category, series: state.series, excluded: Array.from(state.excluded)
    });
    document.getElementById('league-results').hidden = !league.events.length;
    var empty = document.getElementById('league-empty');
    empty.hidden = state.selected.length < 2 || league.events.length > 0;
    empty.textContent = league.candidates.length ? 'Uključite barem jedan kviz u ligu.' :
      'Nema kvizova na kojima su nastupili svi odabrani igrači za ove filtre.';
    renderEvents(league);
    if (league.events.length) { renderStandings(league); renderMatrix(league); }
    document.getElementById('league-share-status').textContent = '';
    document.getElementById('league-share-url').hidden = true;
    if (updateURL) writeURL();
  }
  picker.addEventListener('player-select', function (event) {
    if (state.selected.length < MiniLeague.MAX_PLAYERS && !state.selected.includes(event.detail.slug)) state.selected.push(event.detail.slug);
    input.value = ''; render(true);
  });
  categories.forEach(function (button) { button.addEventListener('click', function () {
    state.category = button.dataset.leagueCategory; state.series = ''; render(true);
  }); });
  series.forEach(function (button) { button.addEventListener('click', function () { state.series = button.dataset.leagueSeries; render(true); }); });
  [from, to].forEach(function (slider) { slider.addEventListener('input', function () { render(true); }); });
  document.getElementById('league-reset-years').addEventListener('click', function () { from.value = minYear; to.value = maxYear; render(true); });
  document.getElementById('league-select-all').addEventListener('click', function () { state.excluded.clear(); render(true); });
  document.getElementById('league-share').addEventListener('click', async function () {
    var url = writeURL();
    try {
      await navigator.clipboard.writeText(url);
      document.getElementById('league-share-status').textContent = 'Poveznica je kopirana.';
    } catch (error) {
      var field = document.getElementById('league-share-url'); field.value = url; field.hidden = false; field.focus(); field.select();
      document.getElementById('league-share-status').textContent = 'Kopirajte poveznicu iz polja.';
    }
  });
  render(false);
})();
