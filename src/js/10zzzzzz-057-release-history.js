// Informational only: no reads/writes of private state and no network request.
(() => {
  const dialog = document.getElementById('sparkReleaseDialog');
  if (!dialog) return;
  let trigger = null;
  document.querySelectorAll('[data-release-history]').forEach(button => {
    button.addEventListener('click', () => {
      if (dialog.open) return;
      trigger = button;
      dialog.showModal();
      dialog.scrollTop = 0;
      dialog.querySelector('.modal-close')?.focus({preventScroll:true});
    });
  });
  sparkEnableLightDismiss(dialog);
  dialog.addEventListener('close', () => {
    if (trigger?.isConnected && trigger.getClientRects().length && !document.querySelector('dialog[open]'))
      trigger.focus({preventScroll:true});
    trigger = null;
  });
})();
