(function () {
  'use strict';
  var active = null, pinned = false, closeTimer;
  function close() {
    clearTimeout(closeTimer);
    if (!active) return;
    var button = active;
    active = null;
    pinned = false;
    button.setAttribute('aria-expanded', 'false');
    var panel = document.getElementById(button.getAttribute('popovertarget'));
    if (panel.matches(':popover-open')) panel.hidePopover();
  }
  function show(button) {
    clearTimeout(closeTimer);
    if (active && active !== button) close();
    active = button;
    var panel = document.getElementById(button.getAttribute('popovertarget'));
    if (!panel.matches(':popover-open')) panel.showPopover();
    button.setAttribute('aria-expanded', 'true');
    position(button, panel);
  }
  function position(button, panel) {
    var anchor = button.getBoundingClientRect();
    var width = document.documentElement.clientWidth, height = document.documentElement.clientHeight;
    panel.style.left = Math.max(8, Math.min(width - panel.offsetWidth - 8,
      anchor.left + anchor.width / 2 - panel.offsetWidth / 2)) + 'px';
    var top = anchor.bottom + 8;
    if (top + panel.offsetHeight > height - 8) top = anchor.top - panel.offsetHeight - 8;
    panel.style.top = Math.max(8, top) + 'px';
  }
  function leave() {
    if (!pinned) closeTimer = setTimeout(close, 160);
  }
  document.querySelectorAll('.tl-result').forEach(function (button) {
    var panel = document.getElementById(button.getAttribute('popovertarget'));
    if (typeof panel.showPopover !== 'function') return;
    button.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'mouse') show(button);
    });
    button.addEventListener('pointerleave', leave);
    button.addEventListener('focus', function () { show(button); });
    button.addEventListener('click', function (event) {
      event.preventDefault();
      if (active === button && pinned) close();
      else { show(button); pinned = true; }
    });
    button.addEventListener('blur', function (event) {
      if (!panel.contains(event.relatedTarget) && !pinned) close();
    });
    panel.addEventListener('pointerenter', function () { clearTimeout(closeTimer); });
    panel.addEventListener('pointerleave', leave);
    panel.addEventListener('focusout', function (event) {
      if (!panel.contains(event.relatedTarget) && event.relatedTarget !== button) close();
    });
    panel.addEventListener('toggle', function (event) {
      if (event.newState === 'closed') {
        button.setAttribute('aria-expanded', 'false');
        if (active === button) { active = null; pinned = false; }
      }
    });
  });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
  window.addEventListener('resize', close);
  window.addEventListener('scroll', function (event) {
    if (!active || (event.target.closest && event.target.closest('.player-quiz-detail'))) return;
    var anchor = active.getBoundingClientRect();
    if (anchor.bottom < 0 || anchor.top > document.documentElement.clientHeight ||
      anchor.right < 0 || anchor.left > document.documentElement.clientWidth) close();
    else position(active, document.getElementById(active.getAttribute('popovertarget')));
  }, true);
})();
