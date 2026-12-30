// V14 accessibility + adaptive performance layer.
const VIEW_LABELS = {
  home: 'Home',
  dashboard: 'Today dashboard',
  explore: 'Explore wellbeing tools',
  focus: 'Focus Sprint',
  reset: 'Breathing Reset',
  progress: 'Progress',
  achievements: 'Achievements',
  rewards: 'Challenge Pass',
  store: 'Reward Store',
  settings: 'Settings'
};

let lastInputWasKeyboard = false;
document.addEventListener('keydown', () => { lastInputWasKeyboard = true; }, { capture: true });
document.addEventListener('pointerdown', () => { lastInputWasKeyboard = false; }, { capture: true, passive: true });

function updateViewAccessibility(name) {
  const target = $(`#view-${name}`);
  if (!target) return;

  $$('.view').forEach(view => {
    const active = view === target;
    view.setAttribute('aria-hidden', String(!active));
  });

  const desktopGroup = desktopNavigationGroupFor(name);
  const mobileGroup = mobileNavigationGroupFor(name);
  $$('.desktop-nav .nav-link[data-view], .mobile-nav .nav-link[data-view]').forEach(btn => {
    const group = btn.closest('.mobile-nav') ? mobileGroup : desktopGroup;
    const current = btn.dataset.view === group;
    if (current) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  const announcer = $('#viewAnnouncer');
  if (announcer) announcer.textContent = `${VIEW_LABELS[name] || name} opened`;

  if (lastInputWasKeyboard) {
    const heading = target.querySelector('h1,h2,.page-label');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      requestAnimationFrame(() => { if (currentView === name) heading.focus({ preventScroll: true }); });
    } else {
      target.setAttribute('tabindex', '-1');
      requestAnimationFrame(() => { if (currentView === name) target.focus({ preventScroll: true }); });
    }
  }
}

function moveTabFocus(buttons, current, direction) {
  const list = buttons.filter(btn => !btn.disabled && btn.offsetParent !== null);
  const index = list.indexOf(current);
  if (index < 0 || !list.length) return;
  const next = list[(index + direction + list.length) % list.length];
  next?.focus();
  next?.click();
}

document.addEventListener('keydown', event => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  if (target.matches('.reward-tab[role="tab"]')) {
    const tabs = $$('.reward-tab[role="tab"]');
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      moveTabFocus(tabs, target, event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = event.key === 'Home' ? tabs[0] : tabs[tabs.length - 1];
      next?.focus(); next?.click();
    }
  }

  if (target.matches('.achievement-filters button,.store-filter')) {
    const selector = target.matches('.store-filter') ? '.store-filter' : '.achievement-filters button';
    const group = $$(selector);
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      moveTabFocus(group, target, event.key === 'ArrowRight' ? 1 : -1);
    }
  }
});

// Make decorative UI glyphs silent while keeping meaningful text announced.
function markDecorativeGlyphs() {
  const selectors = [
    '.brand-bolt', '.chev', '.action-icon', '.metric > span',
    '.summary-stats > div > span', '.settings-action > span:first-child',
    '.settings-action > span:last-child', '.progress-achievements span',
    '.summary-progress span', '.mobile-nav button > span'
  ];
  selectors.forEach(selector => $$(selector).forEach(node => node.setAttribute('aria-hidden', 'true')));
}

// Adaptive performance: preserve functionality while reducing expensive paint work
// for data-saver / low-core devices. This never removes content or controls.
function applyPerformanceProfile() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(connection?.saveData);
  const lowCore = Number(navigator.hardwareConcurrency || 4) <= 2;
  const mobileLike = matchMedia('(max-width: 820px), (pointer: coarse)').matches || Number(navigator.maxTouchPoints || 0) > 0;
  document.body.classList.toggle('perf-mobile', mobileLike);
  document.body.classList.toggle('perf-lite', saveData || lowCore);
}

const reduceMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');
function syncReducedMotionClass() {
  document.body.classList.toggle('os-reduced-motion', reduceMotionQuery.matches);
}
reduceMotionQuery.addEventListener?.('change', syncReducedMotionClass);

// CSS animations are stopped while the tab is backgrounded. Browsers generally
// throttle them already, but the explicit class also prevents expensive filters.
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('page-hidden', document.visibilityState !== 'visible');
});

markDecorativeGlyphs();
applyPerformanceProfile();
syncReducedMotionClass();
