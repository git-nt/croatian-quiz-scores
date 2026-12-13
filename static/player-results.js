(function () {
  var panel = document.getElementById('player-results-panel');
  if (!panel) return;
  var all = document.getElementById('results-all');
  var options = document.getElementById('results-filter-options');
  var pills = document.getElementById('series-pills');
  var categories = Array.from(panel.querySelectorAll('[data-results-category]'));
  var overview = document.getElementById('results-overview');
  var graph = document.getElementById('history');
  var views = Array.from(panel.querySelectorAll('[data-results-view]'));
  var rows = Array.from(overview.querySelectorAll('tbody tr'));
  var state = { category: 'all', series: '', view: 'overview' };
  var names = { sova: 'SOVA', mmm: 'MMM', oo: 'Osijek Open', wqc: 'WQC', cro: 'Croatian Open', zimko: 'ZIMKO', ovako: 'OVaKO' };

  function render() {
    overview.hidden = state.view !== 'overview';
    if (graph) {
      graph.hidden = state.view === 'overview';
      graph.setAttribute('aria-labelledby', 'results-' + state.view + '-tab');
    }
    views.forEach(function (button) {
      var selected = button.dataset.resultsView === state.view;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    all.classList.toggle('active', state.category === 'all');
    all.setAttribute('aria-expanded', String(!options.hidden));
    categories.forEach(function (button) {
      var selected = button.dataset.resultsCategory === state.category;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    rows.forEach(function (row) {
      row.hidden = (state.category !== 'all' && row.dataset.cat !== state.category) ||
        (state.series !== '' && row.dataset.series !== state.series);
    });
    var hideFinal = state.category === 'hks';
    overview.querySelectorAll('.col-final').forEach(function (cell) { cell.hidden = hideFinal; });
    overview.querySelector('.th-group').colSpan = hideFinal ? 1 : 2;
    document.getElementById('finalist-legend').hidden = hideFinal;
    panel.dispatchEvent(new CustomEvent('player-results-change', { detail: {
      category: state.category, series: state.series, view: state.view
    } }));
  }

  function buildPills() {
    pills.replaceChildren();
    var seen = new Set(rows.filter(function (row) { return row.dataset.cat === state.category; })
      .map(function (row) { return row.dataset.series; }));
    pills.hidden = state.category === 'all' || seen.size <= 1;
    if (pills.hidden) return;
    [''].concat(Array.from(seen)).forEach(function (code) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'pill-btn' + (!code ? ' active' : '');
      button.dataset.series = code;
      button.textContent = names[code] || (code ? code.toUpperCase() : 'Sve');
      button.setAttribute('aria-pressed', String(!code));
      button.addEventListener('click', function () {
        state.series = code;
        pills.querySelectorAll('button').forEach(function (item) {
          var selected = item.dataset.series === code;
          item.classList.toggle('active', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
        render();
      });
      pills.appendChild(button);
    });
  }
  all.addEventListener('click', function () {
    if (state.category !== 'all') {
      state.category = 'all';
      state.series = '';
      options.hidden = true;
      buildPills();
    } else {
      options.hidden = !options.hidden;
    }
    render();
  });
  categories.forEach(function (button) {
    button.addEventListener('click', function () {
      state.category = button.dataset.resultsCategory;
      state.series = '';
      buildPills();
      render();
    });
  });
  views.forEach(function (button, index) {
    button.addEventListener('click', function () { state.view = button.dataset.resultsView; render(); });
    button.addEventListener('keydown', function (event) {
      var next = event.key === 'ArrowRight' ? (index + 1) % views.length :
        event.key === 'ArrowLeft' ? (index + views.length - 1) % views.length :
        event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      views[next].click();
      views[next].focus();
    });
  });
  function followAnchor() {
    if (location.hash === '#history' && graph) {
      state.view = 'percentile';
      panel.open = true;
      render();
    } else if (location.hash === '#results') {
      panel.open = true;
    }
  }
  window.addEventListener('hashchange', followAnchor);
  render();
  followAnchor();
})();
