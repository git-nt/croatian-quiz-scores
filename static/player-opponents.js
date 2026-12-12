(function () {
  'use strict';
  var root = document.querySelector('[data-player-opponents]');
  if (!root) return;
  var data = JSON.parse(document.getElementById('player-opponents-data').textContent);
  var params = new URLSearchParams(location.search);
  var tabs = Array.from(document.querySelectorAll('[data-player-view]'));
  var seriesButtons = Array.from(root.querySelectorAll('[data-opponents-series]'));
  var categoryButtons = Array.from(root.querySelectorAll('[data-opponents-category]'));
  var years = data.events.map(function (event) { return event.year; }).filter(Number.isInteger);
  var minYear = Math.min.apply(null, years), maxYear = Math.max.apply(null, years);
  var from = document.getElementById('opponents-from'), to = document.getElementById('opponents-to');
  var search = document.getElementById('opponents-search'), order = document.getElementById('opponents-order');
  var state = {
    series: seriesButtons.some(function (button) { return button.dataset.opponentsSeries === params.get('series'); }) ? params.get('series') : '',
    category: ['live', 'hks'].includes(params.get('cat')) ? params.get('cat') : 'all',
    order: ['meetings', 'wins', 'rate'].includes(params.get('sort')) ? params.get('sort') : 'meetings'
  };
  if (state.series) state.category = seriesButtons.find(function (button) { return button.dataset.opponentsSeries === state.series; }).dataset.category;
  function yearParam(key, fallback) {
    var raw = params.get(key);
    return Math.max(minYear, Math.min(maxYear, raw && /^\d{4}$/.test(raw) ? Number(raw) : fallback));
  }
  [from, to].forEach(function (input) { input.min = minYear; input.max = maxYear; });
  from.value = yearParam('from', minYear); to.value = yearParam('to', maxYear);
  if (+from.value > +to.value) { var temp = from.value; from.value = to.value; to.value = temp; }
  search.value = params.get('q') || ''; order.value = state.order;
  document.getElementById('opponents-years').hidden = minYear === maxYear;
  var cache = { key: '', rows: [] }, rendered = false;
  var percent = new Intl.NumberFormat('hr-HR', { maximumFractionDigits: 1 });
  function fold(value) { return value.toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function cell(parent, tag, value) {
    var element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    parent.appendChild(element);
    return element;
  }
  function applyParams(url) {
    var start = Math.min(+from.value, +to.value), end = Math.max(+from.value, +to.value);
    [['from', start !== minYear ? start : ''], ['to', end !== maxYear ? end : ''],
      ['cat', state.category !== 'all' ? state.category : ''], ['series', state.series],
      ['sort', state.order !== 'meetings' ? state.order : ''], ['q', search.value.trim()]].forEach(function (part) {
      if (part[1] !== '') url.searchParams.set(part[0], part[1]);
      else url.searchParams.delete(part[0]);
    });
    return url;
  }
  function writeURL(view) {
    var url = applyParams(new URL(location.href));
    if (view === 'opponents') url.searchParams.set('view', 'opponents');
    else url.searchParams.delete('view');
    history.replaceState(null, '', url);
  }
  function render(updateURL) {
    var start = Math.min(+from.value, +to.value), end = Math.max(+from.value, +to.value);
    document.getElementById('opponents-year-from').textContent = start;
    document.getElementById('opponents-year-to').textContent = end;
    from.setAttribute('aria-valuetext', from.value + '.'); to.setAttribute('aria-valuetext', to.value + '.');
    from.setAttribute('aria-label', +from.value <= +to.value ? 'Od godine' : 'Do godine');
    to.setAttribute('aria-label', +from.value <= +to.value ? 'Do godine' : 'Od godine');
    var span = maxYear - minYear || 1, fill = document.getElementById('opponents-year-fill');
    fill.style.left = (start - minYear) / span * 100 + '%'; fill.style.width = (end - start) / span * 100 + '%';
    var narrowed = start !== minYear || end !== maxYear;
    document.getElementById('opponents-years').classList.toggle('narrowed', narrowed);
    document.getElementById('opponents-reset').hidden = !narrowed;
    categoryButtons.forEach(function (button) {
      var selected = button.dataset.opponentsCategory === state.category;
      button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
    });
    document.getElementById('opponents-series').hidden = state.category === 'all';
    seriesButtons.forEach(function (button) {
      button.hidden = !!button.dataset.category && button.dataset.category !== state.category;
      var selected = button.dataset.opponentsSeries === state.series;
      button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
    });
    var key = JSON.stringify([start, end, state.series, state.category]);
    if (cache.key !== key) cache = { key: key, rows: HeadToHead.opponents(data.events, data.players, data.player,
      start, end, state.series, state.category) };
    var query = fold(search.value.trim());
    var rows = HeadToHead.sortOpponents(cache.rows, state.order).filter(function (row) { return fold(row.player.name).includes(query); });
    var fragment = document.createDocumentFragment();
    rows.forEach(function (row) {
      var tr = cell(fragment, 'tr'), name = cell(tr, 'td'), link = cell(name, 'a', row.player.name);
      var url = applyParams(new URL(root.dataset.baseUrl + '/h2h/', location.origin));
      url.searchParams.set('p1', data.player.slug); url.searchParams.set('p2', row.player.slug); url.searchParams.set('source', 'profile');
      link.href = url;
      var record = cell(tr, 'td', row.wins + ' : ' + row.losses);
      record.className = 'opponent-record' + (row.wins > row.losses ? ' opponent-ahead' : row.wins < row.losses ? ' opponent-behind' : '');
      record.title = data.player.name + ': ' + row.wins + ' pobjeda, ' + row.losses + ' poraza, ' + row.ties + ' neriješeno';
      cell(tr, 'td', row.played);
      cell(tr, 'td', percent.format(row.winRate * 100) + '%');
    });
    document.getElementById('opponents-rows').replaceChildren(fragment);
    var empty = document.getElementById('opponents-empty'); empty.hidden = rows.length > 0;
    empty.textContent = cache.rows.length ? 'Nema protivnika za odabranu pretragu.' : 'Nema protivnika za odabrane filtre.';
    document.getElementById('opponents-table-wrap').hidden = !rows.length;
    rendered = true;
    if (updateURL === true) writeURL('opponents');
  }
  function showView(view, updateURL) {
    tabs.forEach(function (button) {
      var selected = button.dataset.playerView === view;
      button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1;
    });
    document.getElementById('player-results-panel').hidden = view !== 'results';
    document.getElementById('player-opponents-panel').hidden = view !== 'opponents';
    if (view === 'opponents' && !rendered) render(false);
    if (updateURL) writeURL(view);
  }
  tabs.forEach(function (button, index) {
    button.addEventListener('click', function () { showView(button.dataset.playerView, true); });
    button.addEventListener('keydown', function (event) {
      var next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length :
        event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault(); showView(tabs[next].dataset.playerView, true); tabs[next].focus();
    });
  });
  [from, to, search].forEach(function (input) { input.addEventListener('input', function () { render(true); }); });
  order.addEventListener('change', function () { state.order = this.value; render(true); });
  document.getElementById('opponents-reset').addEventListener('click', function () { from.value = minYear; to.value = maxYear; render(true); });
  seriesButtons.forEach(function (button) { button.addEventListener('click', function () { state.series = button.dataset.opponentsSeries; render(true); }); });
  categoryButtons.forEach(function (button) { button.addEventListener('click', function () { state.category = button.dataset.opponentsCategory; state.series = ''; render(true); }); });
  showView(params.get('view') === 'opponents' ? 'opponents' : 'results', false);
})();
