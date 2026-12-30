// SPARK V25 — Premium Liquid Glass interaction layer.
// Visual-only enhancements: local glass lens, spring press feedback,
// click ripple. Navigation is intentionally not animated as a whole. No state, reward or behavior logic lives here.
(function premiumLiquidGlass(){
  const body = document.body;
  if (!body) return;
  body.classList.add('v25-premium-liquid');

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)');
  const canAnimate = () => Boolean(state?.motion !== false) && !reduceMotion?.matches;

  const lensSelector = [
    '.panel','.action-card','.smart-next-card','.v24-plan-item','.store-item','.metric',
    '.achievement','.daily-mission','.settings-card','.feature-dialog-card','.modal-card'
  ].join(',');

  // Attach one CSS-powered highlight lens per major interactive glass surface.
  const attachLenses = (root=document) => {
    root.querySelectorAll?.(lensSelector).forEach(node => node.classList.add('premium-lens'));
  };
  attachLenses();

  let lensFrame = 0;
  let lensTarget = null;
  let lensEvent = null;
  document.addEventListener('pointermove', event => {
    if (document.hidden || !finePointer?.matches || !canAnimate()) return;
    // Keep glass tracking for eligible controls, not large reading surfaces.
    // In particular Explore's practice panel explicitly hides its lens.
    const target = event.target.closest?.('button,a[href],[role="button"]');
    if (!target?.classList.contains('premium-lens') || target.matches(':disabled,[aria-disabled="true"]')) {
      lensTarget = null; lensEvent = null;
      return;
    }
    lensTarget = target; lensEvent = event;
    if (lensFrame) return;
    lensFrame = requestAnimationFrame(() => {
      lensFrame = 0;
      if (!lensTarget?.isConnected || !lensEvent || document.hidden || !canAnimate()) return;
      const rect = lensTarget.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, lensEvent.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, lensEvent.clientY - rect.top));
      lensTarget.style.setProperty('--gx', `${x}px`);
      lensTarget.style.setProperty('--gy', `${y}px`);
    });
  }, { passive:true });

  // Apple-like tactile response without modifying existing action handlers.
  document.addEventListener('pointerdown', event => {
    const button = event.target.closest?.('button');
    if (!button || button.disabled) return;
    // These controls provide precise CSS-only icon feedback; a generic
    // ripple/scale here would move text and create an unnecessary DOM node.
    if (button.matches('#view-explore .spark-v43-path,#view-explore .spark-toolkit-grid button,#mindfulOpen,#view-dashboard .pause-room-grid button,#view-dashboard .daily-tools button,#pauseRoomStart')) return;
    if (canAnimate()) {
      button.classList.add('premium-press');
      setTimeout(() => button.classList.remove('premium-press'), 130);
    }
    if (!canAnimate() || event.pointerType === 'touch') return;
    const rect = button.getBoundingClientRect();
    if (rect.width < 32 || rect.height < 28) return;
    const ripple = document.createElement('span');
    ripple.className = 'premium-ripple';
    ripple.style.left = `${event.clientX - rect.left}px`;
    ripple.style.top = `${event.clientY - rect.top}px`;
    const previousPosition = getComputedStyle(button).position;
    if (previousPosition === 'static') button.style.position = 'relative';
    button.appendChild(ripple);
    // Hiding a screen or changing motion preference can cancel the CSS
    // animation before animationend; retain a bounded lifetime in all cases.
    const expiry = setTimeout(() => ripple.remove(), 1000);
    const removeRipple = () => { clearTimeout(expiry); ripple.remove(); };
    ripple.addEventListener('animationend', removeRipple, { once:true });
    ripple.addEventListener('animationcancel', removeRipple, { once:true });
  }, { passive:true });

  // Do not fade the new destination from opacity zero on the next frame.
  // That produced a visible flash after every navigation. Only attach lenses
  // to inserted controls; no class observer or view animation is required.
  const main = document.querySelector('#appMain');
  if (main && 'MutationObserver' in window) {
    const observer = new MutationObserver(records => {
      for (const record of records) {
        record.addedNodes.forEach(node => {
          if (node.nodeType !== 1) return;
          if (node.matches?.(lensSelector)) node.classList.add('premium-lens');
          attachLenses(node);
        });
      }
    });
    observer.observe(main, {subtree:true, childList:true});
  }

  // Keep the installed app frame in the same color as the actual workspace.
  // Read only after a real palette change; regular renders may reassign identical attributes.
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  let lastPalette = '';
  const syncThemeColor = () => {
    const key = [body.dataset.effectiveTheme, body.dataset.environment].join(':');
    if (!themeMeta || lastPalette === key) return;
    lastPalette = key;
    const frame = document.querySelector('.app-frame');
    if (frame) themeMeta.content = getComputedStyle(frame).backgroundColor;
  };
  syncThemeColor();
  if ('MutationObserver' in window) {
    new MutationObserver(syncThemeColor).observe(body,{attributes:true,attributeFilter:['data-effective-theme','data-environment']});
  }
})();
