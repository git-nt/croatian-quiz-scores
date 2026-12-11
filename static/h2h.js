(function () {
  'use strict';
  var root = document.querySelector('[data-h2h]');
  if (!root) return;
  var data = JSON.parse(document.getElementById('h2h-data').textContent);
  var bySlug = new Map(data.players.map(function (p) { return [p.slug, p]; }));
  var years = data.events.map(function (e) { return e.year; }).filter(Number.isInteger);
  if (!years.length || data.players.length < 2) {
    document.getElementById('h2h-empty').hidden = false;
    document.getElementById('h2h-empty').textContent = 'Još nema dovoljno rezultata za usporedbu.';
    return;
  }
  var minYear = Math.min.apply(null, years);
  var maxYear = Math.max.apply(null, years);
  var params = new URLSearchParams(window.location.search);
  var seriesButtons = Array.from(root.querySelectorAll('[data-h2h-series]'));
  var categoryButtons = Array.from(root.querySelectorAll('[data-h2h-category]'));
  var state = {
    a: bySlug.has(params.get('p1')) ? params.get('p1') : '',
    b: bySlug.has(params.get('p2')) ? params.get('p2') : '',
    series: seriesButtons.some(function (button) { return button.dataset.h2hSeries === params.get('series'); }) ? params.get('series') : '',
    category: ['live', 'hks'].includes(params.get('cat')) ? params.get('cat') : 'all'
  };
  if (state.series) {
    state.category = seriesButtons.find(function (button) { return button.dataset.h2hSeries === state.series; }).dataset.category;
  }
  var from = document.getElementById('h2h-from');
  var to = document.getElementById('h2h-to');
  function yearParam(key, fallback) {
    var raw = params.get(key);
    var year = raw && /^\d{4}$/.test(raw) ? Number(raw) : fallback;
    return Math.max(minYear, Math.min(maxYear, year));
  }
  [from, to].forEach(function (input) { input.min = minYear; input.max = maxYear; });
  from.value = yearParam('from', minYear);
  to.value = yearParam('to', maxYear);
  if (Number(from.value) > Number(to.value)) { var temp = from.value; from.value = to.value; to.value = temp; }
  var baseUrl = root.dataset.baseUrl;
  var format = new Intl.NumberFormat('hr-HR', { maximumFractionDigits: 2 });
  var pickers = root.querySelectorAll('[data-player-select]');
  pickers.forEach(function (picker) {
    var player = bySlug.get(state[picker.dataset.side]);
    picker.dataset.currentSlug = player ? player.slug : '';
    picker.querySelector('input').value = player ? player.name : '';
    picker.addEventListener('player-select', function (event) {
      state[picker.dataset.side] = event.detail.slug;
      render();
    });
  });
  function text(id, value) { document.getElementById(id).textContent = value; }
  function cell(parent, tag, value) {
    var el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    parent.appendChild(el);
    return el;
  }
  function render() {
    var a = bySlug.get(state.a), b = bySlug.get(state.b);
    var start = Math.min(+from.value, +to.value), end = Math.max(+from.value, +to.value);
    text('h2h-year-from', start);
    text('h2h-year-to', end);
    from.setAttribute('aria-valuetext', from.value + '.');
    to.setAttribute('aria-valuetext', to.value + '.');
    from.setAttribute('aria-label', +from.value <= +to.value ? 'Od godine' : 'Do godine');
    to.setAttribute('aria-label', +from.value <= +to.value ? 'Do godine' : 'Od godine');
    var span = maxYear - minYear || 1;
    var fill = document.getElementById('h2h-year-fill');
    fill.style.left = (start - minYear) / span * 100 + '%';
    fill.style.width = (end - start) / span * 100 + '%';
    var narrowed = start !== minYear || end !== maxYear;
    document.getElementById('h2h-years').classList.toggle('narrowed', narrowed);
    document.getElementById('h2h-reset').hidden = !narrowed;
    var url = new URL(window.location.href);
    ['a', 'b'].forEach(function (side, index) {
      var key = 'p' + (index + 1);
      if (state[side]) url.searchParams.set(key, state[side]);
      else url.searchParams.delete(key);
    });
    if (start !== minYear) url.searchParams.set('from', start);
    else url.searchParams.delete('from');
    if (end !== maxYear) url.searchParams.set('to', end);
    else url.searchParams.delete('to');
    if (state.series) url.searchParams.set('series', state.series);
    else url.searchParams.delete('series');
    if (state.category !== 'all') url.searchParams.set('cat', state.category);
    else url.searchParams.delete('cat');
    window.history.replaceState(null, '', url);
    categoryButtons.forEach(function (button) {
      var selected = button.dataset.h2hCategory === state.category;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    document.getElementById('h2h-series').hidden = state.category === 'all';
    seriesButtons.forEach(function (button) {
      button.hidden = !!button.dataset.category && button.dataset.category !== state.category;
      var selected = button.dataset.h2hSeries === state.series;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    var result = HeadToHead.compare(data.events, a, b, start, end, state.series, state.category);
    var empty = document.getElementById('h2h-empty');
    empty.hidden = !a || !b || result.rows.length > 0;
    empty.textContent = state.a === state.b ? 'Odaberite dva različita igrača za usporedbu.' :
      'Nema kvizova na kojima su nastupila oba igrača za odabrane filtre.';
    document.getElementById('h2h-results').hidden = !result.rows.length;
    var body = document.getElementById('h2h-history');
    body.replaceChildren();
    if (!a || !b) return;
    text('h2h-wins-a', result.winsA);
    text('h2h-wins-b', result.winsB);
    text('h2h-ties', result.ties);
    ['a', 'b'].forEach(function (side) {
      var player = side === 'a' ? a : b;
      var link = document.getElementById('h2h-name-' + side);
      link.textContent = player.name;
      link.href = baseUrl + '/players/' + encodeURIComponent(player.slug) + '/';
      text('h2h-column-' + side, player.name);
    });
    [['a', result.winsA], ['b', result.winsB], ['ties', result.ties]].forEach(function (part) {
      document.getElementById('h2h-bar-' + part[0]).style.width =
        (result.rows.length ? 100 * part[1] / result.rows.length : 0) + '%';
    });
    var fragment = document.createDocumentFragment();
    result.rows.forEach(function (row) {
      var tr = cell(fragment, 'tr');
      var eventCell = cell(tr, 'th');
      eventCell.scope = 'row';
      var link = cell(eventCell, 'a', row.event.label);
      link.href = baseUrl + '/events/' + encodeURIComponent(row.event.key) + '/';
      ['a', 'b'].forEach(function (side) {
        var td = cell(tr, 'td');
        td.className = 'h2h-placement' + (row.winner === side ? ' h2h-better' : '');
        var placement = cell(td, 'div');
        placement.className = 'h2h-rank';
        var rankSlot = cell(placement, 'span');
        rankSlot.className = 'h2h-rank-slot';
        var rank = row[side].rank;
        if (rank >= 1 && rank <= 3) {
          var medal = cell(rankSlot, 'span', rank);
          medal.className = 'medal-chip medal-' + rank;
          medal.title = rank + '. mjesto';
          medal.setAttribute('aria-label', rank + '. mjesto');
        } else {
          cell(rankSlot, 'strong', '#' + rank);
        }
        var points = cell(placement, 'span', '(' + (row[side].points === null ? '—' : format.format(row[side].points)) + ')');
        points.className = 'h2h-points';
        points.title = 'Bodovi';
      });
    });
    body.appendChild(fragment);
  }
  from.addEventListener('input', render);
  to.addEventListener('input', render);
  document.getElementById('h2h-reset').addEventListener('click', function () {
    from.value = minYear; to.value = maxYear; render();
  });
  seriesButtons.forEach(function (button) {
    button.addEventListener('click', function () { state.series = button.dataset.h2hSeries; render(); });
  });
  categoryButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      state.category = button.dataset.h2hCategory;
      state.series = '';
      render();
    });
  });
  render();
})();
