// Fixed public view tokens only; never notes, selected moods or sessions.
const sparkNavRoutes = Object.freeze([
  ['today','dashboard'], ['explore','explore'], ['progress','progress'],
  ['focus','focus'], ['breathe','reset'], ['suggestions','insights'],
  ['settings','settings'], ['home','home'], ['achievements','achievements'],
  ['challenges','rewards'], ['store','store']
]);
const sparkNavOptional = new Set(['achievements','rewards','store']);
function sparkRouteForView(name) {
  const route = sparkNavRoutes.find(([,view]) => view === name);
  return route ? '#/' + route[0] : null;
}
function sparkViewForRoute(hash) {
  const route = sparkNavRoutes.find(([token]) => hash === '#/' + token);
  const view = route ? route[1] : 'dashboard';
  return state.gentleMode && sparkNavOptional.has(view) ? 'dashboard' : view;
}
function sparkWriteRoute(name, replace = false) {
  const route = sparkRouteForView(name);
  if (!route || route === window.location.hash) return;
  try { window.history[replace ? 'replaceState' : 'pushState'](null, '', route); }
  catch { /* Navigation remains available without the History API. */ }
}
let sparkNavigationReady = false;
let sparkReadingRoute = false;
const sparkBeforeRouteShowView = showView;
showView = function(name) {
  const previous = currentView;
  const result = sparkBeforeRouteShowView(name);
  if (sparkNavigationReady && !sparkReadingRoute && currentView === name && previous !== name) sparkWriteRoute(name);
  return result;
};
let sparkRouteDeferred = false;
function sparkSyncNavigation() {
  if (window.location.hash === '#appMain') return;
  const target = sparkViewForRoute(window.location.hash);
  if (target !== currentView) {
    const dialogs = Array.from(document.querySelectorAll('dialog[open]'));
    // Never discard an in-memory exercise or close the journal underneath Help.
    // Back/Forward may change again while a modal is open: read the live route
    // when it is safe, instead of queuing stale destinations or re-pushing state.
    if (dialogs.some(sparkKeepDialogOnHistory)) { sparkRouteDeferred = true; return; }
    const restoreFocus = sparkRouteDeferred || dialogs.length > 0;
    for (const dialog of dialogs) dialog.close();
    sparkReadingRoute = true;
    try { showView(target); } finally { sparkReadingRoute = false; }
    if (restoreFocus && !lastInputWasKeyboard) sparkFocusDestination(target);
  }
  sparkRouteDeferred = false;
  sparkWriteRoute(target, true);
}
function sparkBootNavigation() {
  showView(sparkViewForRoute(window.location.hash));
  sparkWriteRoute(currentView, true);
  sparkNavigationReady = true;
  document.addEventListener('close', () => { if (sparkRouteDeferred) sparkSyncNavigation(); }, true);
  window.addEventListener('popstate', sparkSyncNavigation);
  window.addEventListener('hashchange', sparkSyncNavigation);
  document.querySelector('.skip-link')?.addEventListener('click', event => {
    const main = document.getElementById('appMain');
    if (!main) return;
    event.preventDefault();
    main.focus();
  });
}
document.querySelectorAll('#view-explore .spark-toolkit-grid button > small').forEach(label => {
  const parts = label.textContent.split(' · ');
  if (parts.length !== 2 || !/^\d+(?:[–-]\d+)? min$/.test(parts[1].trim())) return;
  const duration = document.createElement('span');
  duration.className = 'spark-practice-duration';
  duration.textContent = parts[1];
  label.replaceChildren(parts[0] + ' ', duration);
});
