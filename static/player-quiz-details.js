(function () {
  'use strict';
  var active = null, closeTimer;
  function close() {
    clearTimeout(closeTimer);
    if (!active) return;
    var link = active;
    active = null;
    var panel = document.getElementById(link.dataset.quizDetail);
    if (panel.matches(':popover-open')) panel.hidePopover();
  }
  function show(link) {
    clearTimeout(closeTimer);
    if (active && active !== link) close();
    active = link;
    var panel = document.getElementById(link.dataset.quizDetail);
    if (!panel.matches(':popover-open')) panel.showPopover();
    position(link, panel);
  }
  function position(link, panel) {
    var anchor = link.getBoundingClientRect();
    var width = document.documentElement.clientWidth, height = document.documentElement.clientHeight;
    panel.style.left = Math.max(8, Math.min(width - panel.offsetWidth - 8,
      anchor.left + anchor.width / 2 - panel.offsetWidth / 2)) + 'px';
    var top = anchor.bottom + 8;
    if (top + panel.offsetHeight > height - 8) top = anchor.top - panel.offsetHeight - 8;
    panel.style.top = Math.max(8, top) + 'px';
  }
  function leave() {
    closeTimer = setTimeout(close, 250);
  }
  document.querySelectorAll('.tl-result').forEach(function (link) {
    var panel = document.getElementById(link.dataset.quizDetail);
    if (typeof panel.showPopover !== 'function') return;
    link.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'mouse') show(link);
    });
    link.addEventListener('pointerleave', leave);
    link.addEventListener('focus', function () { show(link); });
    link.addEventListener('blur', close);
    panel.addEventListener('pointerenter', function () { clearTimeout(closeTimer); });
    panel.addEventListener('pointerleave', leave);
  });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
  document.addEventListener('pointerdown', function (event) {
    if (active && !active.contains(event.target) &&
      !document.getElementById(active.dataset.quizDetail).contains(event.target)) close();
  });
  window.addEventListener('scroll', function (event) {
    if (!active || (event.target.closest && event.target.closest('.player-quiz-detail'))) return;
    var anchor = active.getBoundingClientRect();
    if (anchor.bottom < 0 || anchor.top > document.documentElement.clientHeight ||
      anchor.right < 0 || anchor.left > document.documentElement.clientWidth) close();
    else position(active, document.getElementById(active.dataset.quizDetail));
  }, true);
})();
