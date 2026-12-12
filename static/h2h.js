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
    order: ['meetings', 'wins', 'rate'].includes(params.get('sort')) ? params.get('sort') : 'meetings',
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
  var balanceChart = null;
  var opponentSearch = document.getElementById('h2h-opponents-search');
  var opponentOrder = document.getElementById('h2h-opponents-order');
  opponentSearch.value = params.get('q') || '';
  opponentOrder.value = state.order;
  var opponentCache = { key: '', rows: [] };

  function signed(value) { return value > 0 ? '+' + value : String(value); }

  function renderTimeline(rows, a, b) {
    var tooltip = document.getElementById('h2h-chart-tooltip');
    tooltip.hidden = true;
    if (balanceChart) { balanceChart.destroy(); balanceChart = null; }
    if (!rows.length || !a || !b) return;
    var points = [{ row: null, balance: 0, winsA: 0, winsB: 0 }].concat(HeadToHead.timeline(rows));
    var canvas = document.getElementById('h2h-chart');
    text('h2h-positive', '+ ' + a.name);
    text('h2h-negative', '− ' + b.name);
    function surname(name) { return name.split(/\s+/).slice(1).join(' ') || name; }
    var sameSurname = surname(a.name) === surname(b.name);
    text('h2h-tip-a', sameSurname ? a.name : surname(a.name));
    text('h2h-tip-b', sameSurname ? b.name : surname(b.name));
    canvas.setAttribute('aria-label', 'Međusobni omjer kroz vrijeme. Prvi igrač : drugi igrač. ' +
      points.slice(1).map(function (point) { return point.row.event.label + ': ' + point.winsA + '–' + point.winsB; }).join('; '));
    if (typeof Chart === 'undefined') return;
    var blue = '#1e3a5f', red = '#a53d33';
    balanceChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: points.map(function (point) { return point.row ? point.row.event.label : 'Početak'; }),
        datasets: [{
          data: points.map(function (point) { return point.balance; }),
          borderColor: blue,
          borderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointHitRadius: 12,
          pointBackgroundColor: points.map(function (point) { return point.balance < 0 ? red : point.balance > 0 ? blue : '#9ca3af'; }),
          pointBorderColor: '#fff',
          pointBorderWidth: 1,
          tension: 0,
          segment: { borderColor: function (ctx) { return ctx.p0.parsed.y < 0 && ctx.p1.parsed.y < 0 ? red : blue; } }
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { intersect: false, mode: 'index' },
        scales: {
          x: {
            grid: { display: false },
            ticks: { autoSkip: true, autoSkipPadding: 20, maxTicksLimit: 5, maxRotation: 0, font: { size: 10 }, callback: function (value) {
              return points[value].row ? points[value].row.event.year : '';
            } }
          },
          y: {
            beginAtZero: true,
            suggestedMin: -1,
            suggestedMax: 1,
            title: { display: true, text: 'Razlika u pobjedama', font: { size: 10 } },
            ticks: { precision: 0, maxTicksLimit: 6, callback: signed },
            grid: { color: function (ctx) { return ctx.tick.value === 0 ? '#9ca3af' : '#edf0f3'; },
              lineWidth: function (ctx) { return ctx.tick.value === 0 ? 1.5 : 1; } }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false, external: function (context) {
            var model = context.tooltip;
            if (!model.opacity || !model.dataPoints || !model.dataPoints.length) { tooltip.hidden = true; return; }
            var point = points[model.dataPoints[0].dataIndex];
            text('h2h-tip-title', point.row ? point.row.event.label : 'Početak');
            text('h2h-tip-score-a', point.winsA);
            text('h2h-tip-score-b', point.winsB);
            tooltip.hidden = false;
            var host = canvas.parentElement;
            tooltip.style.left = Math.max(4, Math.min(model.caretX + 12, host.clientWidth - tooltip.offsetWidth - 4)) + 'px';
            tooltip.style.top = Math.max(0, Math.min(model.caretY - tooltip.offsetHeight - 12, host.clientHeight - tooltip.offsetHeight)) + 'px';
          } }
        }
      }
    });
  }
  var pickers = root.querySelectorAll('[data-player-select]');
  var pickerBySide = {};
  function revealOverview() {
    var section = document.getElementById('h2h-opponents');
    if (!section.hidden && section.getBoundingClientRect().top > window.innerHeight * 0.7) {
      root.querySelector('.h2h-controls').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  function setPlayer(side, slug) {
    state[side] = slug;
    var picker = pickerBySide[side], player = bySlug.get(slug);
    picker.dataset.currentSlug = player ? player.slug : '';
    var input = picker.querySelector('input');
    input.value = player ? player.name : '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    picker.querySelector('[role="listbox"]').hidden = true;
    picker.querySelector('[data-h2h-clear]').hidden = !player;
  }
  pickers.forEach(function (picker) {
    var side = picker.dataset.side;
    pickerBySide[side] = picker;
    setPlayer(side, state[side]);
    picker.addEventListener('player-select', function (event) {
      setPlayer(side, event.detail.slug);
      render();
      revealOverview();
    });
    picker.querySelector('[data-h2h-clear]').addEventListener('click', function () {
      setPlayer(side, '');
      render();
      revealOverview();
      picker.querySelector('input').focus();
    });
    picker.querySelector('input').addEventListener('input', function () {
      if (!this.value.trim() && state[side]) { setPlayer(side, ''); render(); }
    });
  });
  function text(id, value) { document.getElementById(id).textContent = value; }
  function cell(parent, tag, value) {
    var el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    parent.appendChild(el);
    return el;
  }
  function fold(value) {
    return value.toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }
  function renderOpponents(player, start, end) {
    var section = document.getElementById('h2h-opponents');
    section.hidden = !player;
    if (!player) return;
    var key = JSON.stringify([player.slug, start, end, state.series, state.category]);
    if (opponentCache.key !== key) {
      opponentCache = { key: key, rows: HeadToHead.opponents(data.events, data.players, player,
        start, end, state.series, state.category) };
    }
    var query = fold(opponentSearch.value.trim());
    var rows = HeadToHead.sortOpponents(opponentCache.rows, state.order).filter(function (row) {
      return fold(row.player.name).includes(query);
    });
    var fragment = document.createDocumentFragment();
    rows.forEach(function (row) {
      var tr = cell(fragment, 'tr');
      var name = cell(tr, 'td');
      var link = cell(name, 'a', row.player.name);
      var url = new URL(window.location.href);
      url.searchParams.set('p1', player.slug);
      url.searchParams.set('p2', row.player.slug);
      link.href = url;
      var record = cell(tr, 'td');
      record.className = 'h2h-opponent-record' + (row.wins > row.losses ? ' h2h-record-ahead' : row.wins < row.losses ? ' h2h-record-behind' : '');
      record.title = player.name + ': ' + row.wins + ' pobjeda, ' + row.losses + ' poraza, ' + row.ties + ' neriješeno';
      var values = cell(record, 'div');
      cell(values, 'strong', row.wins + ' : ' + row.losses);
      if (row.ties) cell(values, 'small', row.ties + (row.ties === 1 ? ' remi' : ' remija'));
      var count = cell(tr, 'td', row.played);
      count.className = 'h2h-opponent-count';
      count.title = 'Postotak pobjeda: ' + format.format(row.winRate * 100) + '%';
    });
    document.getElementById('h2h-opponents-rows').replaceChildren(fragment);
    section.querySelector('caption').textContent = 'Pobjede igrača ' + player.name + ' : pobjede protivnika. Kliknite protivnika za detaljnu usporedbu.';
    var empty = document.getElementById('h2h-opponents-empty');
    empty.hidden = rows.length > 0;
    empty.textContent = opponentCache.rows.length ? 'Nema protivnika za odabranu pretragu.' : 'Nema protivnika za odabrane filtre.';
    document.getElementById('h2h-opponents-table-wrap').hidden = !rows.length;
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
    if (state.order !== 'meetings') url.searchParams.set('sort', state.order);
    else url.searchParams.delete('sort');
    if (opponentSearch.value.trim()) url.searchParams.set('q', opponentSearch.value.trim());
    else url.searchParams.delete('q');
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
    renderOpponents(a && !b ? a : b && !a ? b : null, start, end);
    var result = HeadToHead.compare(data.events, a, b, start, end, state.series, state.category);
    var empty = document.getElementById('h2h-empty');
    empty.hidden = !a || !b || result.rows.length > 0;
    empty.textContent = state.a === state.b ? 'Odaberite dva različita igrača za usporedbu.' :
      'Nema kvizova na kojima su nastupila oba igrača za odabrane filtre.';
    document.getElementById('h2h-results').hidden = !result.rows.length;
    renderTimeline(result.rows, a, b);
    var body = document.getElementById('h2h-history');
    body.replaceChildren();
    if (!a || !b) return;
    text('h2h-wins-a', result.winsA);
    text('h2h-wins-b', result.winsB);
    text('h2h-ties', result.ties);
    document.getElementById('h2h-ties').parentElement.hidden = result.ties === 0;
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
      var mixedFinal = row.a.finalist !== row.b.finalist;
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
        var result = row[side];
        var splitFinal = mixedFinal && result.finalist && result.regular != null && result.points != null;
        var score = splitFinal ? result.regular : result.points;
        var points = cell(placement, splitFinal ? 'button' : 'span');
        points.className = 'h2h-points';
        points.appendChild(document.createTextNode('(' + (score == null ? '—' : format.format(score))));
        points.title = mixedFinal ? 'Bodovi osnovnog dijela; plasman je konačan' : 'Bodovi';
        if (splitFinal) {
          var finalPoints = result.points - result.regular;
          cell(points, 'span', ' +' + format.format(finalPoints)).className = 'h2h-final-points';
          points.type = 'button';
          points.classList.add('h2h-final-score');
          var description = 'Osnovni dio: ' + format.format(score) + ' · Finale: ' + format.format(finalPoints) +
            ' · Ukupno: ' + format.format(result.points) + ' · Konačni plasman: ' + rank + '.';
          points.title = description;
          points.setAttribute('aria-label', description);
          var detail = cell(td, 'div');
          detail.id = 'h2h-score-' + row.event.key + '-' + side;
          detail.className = 'h2h-score-popover';
          detail.setAttribute('popover', 'auto');
          cell(detail, 'strong', 'Bodovi');
          [['Osnovni dio', score], ['Finale', finalPoints], ['Ukupno', result.points], ['Konačni plasman', '#' + rank]].forEach(function (item) {
            var line = cell(detail, 'div');
            cell(line, 'span', item[0]);
            cell(line, 'strong', typeof item[1] === 'number' ? format.format(item[1]) : item[1]);
          });
          points.setAttribute('popovertarget', detail.id);
          points.addEventListener('click', function () {
            var rect = points.getBoundingClientRect();
            detail.style.left = Math.max(8, Math.min(window.innerWidth - 224, rect.right - 208)) + 'px';
            detail.style.top = Math.min(window.innerHeight - 180, rect.bottom + 6) + 'px';
          });
        }
        points.appendChild(document.createTextNode(')'));
      });
    });
    body.appendChild(fragment);
  }
  from.addEventListener('input', render);
  to.addEventListener('input', render);
  opponentSearch.addEventListener('input', render);
  opponentOrder.addEventListener('change', function () { state.order = this.value; render(); });
  document.getElementById('h2h-overview-back').addEventListener('click', function () {
    setPlayer('b', '');
    render();
    revealOverview();
  });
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
  revealOverview();
})();
