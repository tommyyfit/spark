// Named in-page jumps; do not overwrite the current route or scroll anonymously.
function sparkJumpToSetting(name) {
  const heading = document.getElementById('setting-title-' + name);
  if (!heading) return;
  heading.focus({preventScroll:true});
  heading.scrollIntoView({block:'start',behavior:'instant'});
}
document.querySelector('#view-settings .settings-jumps')?.addEventListener('click', event => {
  const button = event.target.closest('button[data-settings-jump]');
  if (button) sparkJumpToSetting(button.dataset.settingsJump);
});
document.querySelector('#sparkSettingsJump')?.addEventListener('change', event => {
  const picker = event.currentTarget;
  sparkJumpToSetting(picker.value);
  picker.value = '';
});

// Start ordinary groups open; remember only intentional panel visibility in
// this tab's session, separate from journal/progress and backup data.
(() => {
  const key='spark-settings-disclosures';
  let prefs={};
  try {
    const parsed=JSON.parse(sessionStorage.getItem(key) || '{}');
    if(parsed && typeof parsed==='object' && !Array.isArray(parsed)) prefs=parsed;
  } catch {}
  for(const detail of document.querySelectorAll('#view-settings [data-settings-disclosure]')) {
    const id=detail.dataset.settingsDisclosure;
    if(typeof prefs[id]==='boolean') detail.open=prefs[id];
    let last=detail.open;
    detail.addEventListener('toggle', () => {
      if(last===detail.open) return;
      last=detail.open;
      prefs[id]=detail.open;
      try {sessionStorage.setItem(key,JSON.stringify(prefs));} catch {}
    });
  }
})();
