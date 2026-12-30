// V14 accessibility + adaptive performance layer.
const VIEW_LABELS = {
  home: 'Home',
  dashboard: 'Today',
  explore: 'Explore',
  insights: 'Suggestions',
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

function sparkFocusDestination(name) {
  const view = document.getElementById('view-' + name);
  if (!view) return;
  const destination = view.querySelector('h1,h2,.page-label') || view;
  if (!destination.hasAttribute('tabindex')) destination.tabIndex = -1;
  requestAnimationFrame(() => {
    // A navigator may deliberately open another dialog in this same frame.
    if (currentView === name && !document.querySelector('dialog[open]')) destination.focus({preventScroll: true});
  });
}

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

  const label = VIEW_LABELS[name];
  if (label) {
    // Fixed public labels only; never put journal text or a user's choices in history.
    document.title = label + ' | SPARK';
    const announcer = $('#viewAnnouncer');
    if (announcer) announcer.textContent = label + ' opened';
  }

  if (lastInputWasKeyboard) sparkFocusDestination(name);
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
