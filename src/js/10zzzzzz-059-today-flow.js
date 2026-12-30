/* Progressive shortcut for the stacked chooser. Native details, suggestions,
   practice launch, and all stored preferences stay in their original hands. */
(function wireTodayChoiceFlow() {
  'use strict';
  function mount() {
    const room = document.querySelector('#view-dashboard .pause-room-more');
    const original = room?.querySelector('#todayPickToggle');
    const title = room?.querySelector('#sparkPauseTitle');
    if (!original || !title || room.querySelector('.today-time-shortcut')) return;
    const actions = document.createElement('span');
    actions.className = 'today-pick-actions';
    original.before(actions);
    actions.append(original);
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'today-time-shortcut';
    jump.textContent = 'Choose by time';
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    icon.setAttribute('class', 'spark-icon'); icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#spark-icon-arrow-down');
    icon.append(use);
    jump.append(icon);
    actions.append(jump);
    title.tabIndex = -1;
    jump.addEventListener('click', () => {
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once:true });
  else mount();
}());
