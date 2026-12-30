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
