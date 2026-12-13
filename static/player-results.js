(function () {
  var panel = document.getElementById('player-results-panel');
  if (!panel) return;
  var quiz = document.getElementById('results-quiz');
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

  Array.from(quiz.querySelectorAll('optgroup')).forEach(function (group, index) {
    var category = index === 0 ? 'live' : 'hks';
    var seen = new Set(rows.filter(function (row) { return row.dataset.cat === category; })
      .map(function (row) { return row.dataset.series; }));
    group.hidden = !seen.size;
    seen.forEach(function (code) {
      var option = document.createElement('option');
      option.value = category + ':' + code;
      option.textContent = names[code] || code.toUpperCase();
      group.appendChild(option);
    });
  });
  quiz.addEventListener('change', function () {
    var selection = quiz.value.split(':');
    state.category = selection[0];
    state.series = selection[1] || '';
    render();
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
