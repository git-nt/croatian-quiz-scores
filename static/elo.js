(function () {
  'use strict';
  var root = document.querySelector('.elo');
  if (!root) return;
  var data = JSON.parse(document.getElementById('elo-data').textContent);
  var snapshots = data.snapshots, players = data.players;
  if (!snapshots.length) return;
  var query = new URLSearchParams(location.search);
  var initial = snapshots.findIndex(function (s) { return s.key === query.get('event'); });
  var index = initial < 0 ? snapshots.length - 1 : initial;
  var selected = players.findIndex(function (p) { return p.slug === query.get('player'); });
  if (selected < 0) selected = snapshots[index].rows.find(function (r) { return r[7] === 'active'; })?.[0] ?? snapshots[index].rows[0]?.[0] ?? 0;
  var eventSelect = document.getElementById('elo-event'), slider = document.getElementById('elo-step');
  var search = document.getElementById('elo-search'), playerSelect = document.getElementById('elo-player');
  var chart;
  function fold(value) { return value.toLocaleLowerCase('hr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function cell(parent, tag, value) { var el = document.createElement(tag); if (value !== undefined) el.textContent = value; parent.appendChild(el); return el; }
  function renderChart() {
    if (chart) chart.destroy();
    var history = snapshots.slice(0, index + 1).map(function (s) { return { snapshot: s, row: s.rows.find(function (r) { return r[0] === selected; }) }; }).filter(function (p) { return p.row; });
    var canvas = document.getElementById('elo-chart');
    canvas.setAttribute('aria-label', players[selected].name + ': ' + history.map(function (p) { return p.snapshot.label + ' ' + Math.round(p.row[1]); }).join('; '));
    if (typeof Chart === 'undefined') return;
    chart = new Chart(canvas, { type: 'line', data: { labels: history.map(function (p) { return p.snapshot.label; }), datasets: [{ data: history.map(function (p) { return p.row[1]; }), borderColor: '#1e3a5f', backgroundColor: '#1e3a5f', borderWidth: 2,
      pointRadius: history.map(function (p) { return p.row[3] < data.provisional_appearances ? 4 : 2; }),
      pointBackgroundColor: history.map(function (p) { return p.row[3] < data.provisional_appearances ? '#fff' : '#1e3a5f'; }),
      pointBorderColor: '#1e3a5f', pointBorderWidth: 1.5, pointHitRadius: 10, tension: 0 }] }, options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { intersect: false, mode: 'index' },
      scales: { x: { grid: { display: false }, ticks: { autoSkip: true, autoSkipPadding: 20, maxTicksLimit: 5, maxRotation: 0, callback: function (v) { return history[v].snapshot.date.slice(0, 4); } } }, y: { ticks: { precision: 0, maxTicksLimit: 5 } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (ctx) { return 'ELO: ' + Math.round(ctx.parsed.y) + (history[ctx.dataIndex].row[3] < data.provisional_appearances ? ' (privremeno)' : ''); } } } }
    } });
  }
  function render(updateUrl) {
    var snapshot = snapshots[index];
    eventSelect.value = index; slider.value = index; playerSelect.value = selected;
    slider.setAttribute('aria-valuetext', snapshot.label);
    document.getElementById('elo-prev').disabled = index === 0;
    document.getElementById('elo-next').disabled = index === snapshots.length - 1;
    document.getElementById('elo-date').textContent = snapshot.date.split('-').reverse().join('.') + '.';
    var ranked = snapshot.rows.filter(function (r) { return r[7] === 'active'; });
    var ranks = new Map(ranked.map(function (r, i) { return [r[0], i + 1]; }));
    var rows = ranked.filter(function (r) { return fold(players[r[0]].name).includes(fold(search.value.trim())); });
    var body = document.getElementById('elo-rows'); body.replaceChildren();
    rows.forEach(function (r) {
      var tr = cell(body, 'tr');
      if (r[0] === selected) tr.className = 'elo-selected';
      cell(tr, 'td', ranks.get(r[0]) || '—').className = 'elo-number';
      var name = cell(tr, 'td');
      var button = cell(name, 'button', players[r[0]].name); button.type = 'button'; button.className = 'elo-player-button';
      button.title = 'Prikaži ELO kroz vrijeme'; button.addEventListener('click', function () {
        selected = r[0]; render(true);
        document.querySelector('.elo-history').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      var rating = cell(tr, 'td', Math.round(r[1])); rating.className = 'elo-number elo-rating';
      if (r[3] < data.provisional_appearances) {
        rating.title = 'Privremeni rejting';
        rating.setAttribute('aria-label', Math.round(r[1]) + ', privremeni rejting');
      }
    });
    var empty = document.getElementById('elo-empty'); empty.hidden = !!rows.length;
    empty.textContent = ranked.length ? 'Nema igrača za odabranu pretragu.' : 'Za odabrani kviz još nema ELO liste.';
    document.querySelector('.elo-table-wrap').hidden = !rows.length;
    if (updateUrl === true) {
      var url = new URL(location.href); url.searchParams.set('event', snapshot.key); url.searchParams.set('player', players[selected].slug);
      url.searchParams.delete('all');
      history.replaceState(null, '', url);
    }
    renderChart();
  }
  eventSelect.addEventListener('change', function () { index = +this.value; render(true); });
  slider.addEventListener('input', function () { index = +this.value; render(true); });
  document.getElementById('elo-prev').addEventListener('click', function () { index--; render(true); });
  document.getElementById('elo-next').addEventListener('click', function () { index++; render(true); });
  playerSelect.addEventListener('change', function () { selected = +this.value; render(true); });
  search.addEventListener('input', render);
  render();
})();
