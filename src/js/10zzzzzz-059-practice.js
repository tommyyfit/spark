// Layout only. Timing, sound, choice values and session cleanup retain their original owners.
(() => {
  const panel = document.getElementById('mindfulDialog');
  const modes = panel?.querySelector('#mindfulModes');
  const stage = panel?.querySelector('.mindful-stage');
  const actions = panel?.querySelector('.mindful-actions');
  if (!modes || !stage || !actions || panel.querySelector('.practice-picker')) return;

  // Keep the focus sequence and the visual order identical. Stop never sits below the mixer.
  stage.after(actions);

  const picker = document.createElement('details');
  picker.className = 'practice-picker';
  const summary = document.createElement('summary');
  const label = document.createElement('span');
  label.textContent = 'Practice';
  const selected = document.createElement('strong');
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 20 20');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const arrow = document.createElementNS(icon.namespaceURI, 'path');
  arrow.setAttribute('d', 'm5 7.5 5 5 5-5');
  arrow.setAttribute('fill', 'none');
  arrow.setAttribute('stroke', 'currentColor');
  arrow.setAttribute('stroke-width', '1.7');
  arrow.setAttribute('stroke-linecap', 'round');
  arrow.setAttribute('stroke-linejoin', 'round');
  icon.append(arrow);
  summary.append(label, selected, icon);
  modes.before(picker);
  picker.append(summary, modes);

  const refresh = () => {
    selected.textContent = modes.querySelector('input:checked')?.nextElementSibling?.textContent.trim() || 'Choose a practice';
    if (!panel.open || panel.dataset.session !== 'ready') picker.open = false;
  };
  modes.addEventListener('change', refresh);
  new MutationObserver(refresh).observe(panel, {attributes:true, attributeFilter:['open','data-session']});
  refresh();
})();
