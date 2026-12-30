// The same preference groups, represented by one accessible section index.
// No state storage: the current location follows focus and the visible headings.
(() => {
  const view = document.getElementById('view-settings');
  const nav = view?.querySelector('.settings-jumps');
  const picker = document.getElementById('sparkSettingsJump');
  if (!view || !nav || !picker) return;
  const items = Array.from(nav.querySelectorAll('button[data-settings-jump]'), button => {
    const name=button.dataset.settingsJump;
    const heading=document.getElementById('setting-title-' + name);
    if (!heading) return null;
    const icon=heading.querySelector('svg')?.cloneNode(true);
    if (icon) { icon.classList.add('settings-section-icon'); button.prepend(icon); }
    return {name, button, heading};
  }).filter(Boolean);
  if (!items.length) return;
  picker.closest('label').firstChild.textContent = 'Section';
  const emptyOption=picker.querySelector('option[value=""]');
  if (emptyOption) emptyOption.hidden = true;
  let active='', frame=0;
  function select(name) {
    if (!items.some(item=>item.name===name)) return;
    if (active!==name) {
      active=name;
      for (const item of items) {
        if(item.name===name) item.button.setAttribute('aria-current','location');
        else item.button.removeAttribute('aria-current');
      }
    }
    // The existing jump handler resets the native selector; restore its actual
    // location instead of leaving a misleading placeholder on a long page.
    if (picker.value!==name) picker.value=name;
  }
  function update() {
    frame=0;
    if (!view.classList.contains('active')) return;
    const margin=Number.parseFloat(getComputedStyle(items[0].heading).scrollMarginBlockStart) || 0;
    const padding=Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
    const offset=margin+padding;
    let visible=items[0];
    for (const item of items) {
      if(item.heading.getBoundingClientRect().top<=offset+4) visible=item;
    }
    // The final section may be shorter than a viewport, so it cannot always
    // be aligned with the top edge when the page reaches its end.
    if (document.documentElement.scrollHeight-window.innerHeight-window.scrollY<3 &&
        items[items.length-1].heading.getBoundingClientRect().top<innerHeight*0.7) {
      visible=items[items.length-1];
    }
    select(visible.name);
  }
  function schedule() {
    if (!frame) frame=requestAnimationFrame(update);
  }
  function currentFocus() {
    const item=items.find(entry=>entry.heading===document.activeElement);
    if(item) select(item.name);
  }
  select(items[0].name);
  // Preserve the established jump handler and keyboard focus; only reflect the
  // destination now that it has been resolved.
  nav.addEventListener('click', event => {
    if(event.target.closest('button[data-settings-jump]')) currentFocus();
  });
  picker.addEventListener('change',currentFocus);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  view.addEventListener('focusin',event => {
    const item=items.find(entry=>entry.heading.parentElement.contains(event.target));
    if(item) select(item.name);
  });
  const visibility=new MutationObserver(schedule);
  visibility.observe(view,{attributes:true,attributeFilter:['class']});
  if (typeof ResizeObserver==='function') {
    const size=new ResizeObserver(schedule);
    size.observe(view.querySelector('.settings-workspace'));
  }
  schedule();
})();
