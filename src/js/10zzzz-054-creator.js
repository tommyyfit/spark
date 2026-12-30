// The creator card is optional and intentionally reads or writes no app state.
(() => {
  const button = document.getElementById('sparkCreatorOpen');
  const dialog = document.getElementById('sparkCreatorDialog');
  if (!button || !dialog) return;
  button.addEventListener('click', () => {
    if (!dialog.open) { dialog.showModal(); dialog.scrollTop = 0; }
  });
  sparkEnableLightDismiss(dialog);
})();
