// One safe light-dismiss policy for informational/read-only dialogs. Editable,
// password, recovery and active-practice dialogs must opt out, not lose drafts.
const sparkDismissEnabled = new WeakMap();

// Navigation may close the same read-only surface as a backdrop click. Help
// and recovery must stay available until the user deliberately exits them.
function sparkKeepDialogOnHistory(dialog) {
  if (['supportDialog', 'backupReminderDialog', 'recoveryCenterDialog'].includes(dialog.id)) return true;
  return !sparkDismissEnabled.get(dialog)?.();
}
function sparkEnableLightDismiss(dialog, eligible = () => true) {
  if (!dialog || sparkDismissEnabled.has(dialog)) return;
  sparkDismissEnabled.set(dialog, eligible);
  let press = null, ready = false;
  const reset = () => { press = null; ready = false; };
  const outside = event => {
    if (!dialog.open || !eligible() || event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right ||
           event.clientY < rect.top || event.clientY > rect.bottom;
  };
  const moved = (start,event) => Math.hypot(event.clientX-start.x,event.clientY-start.y)>12;
  dialog.addEventListener('pointerdown', event => {
    reset();
    if (event.isPrimary && event.button===0 && outside(event))
      press={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  dialog.addEventListener('pointermove', event => {
    if (press?.id===event.pointerId && moved(press,event)) reset();
  });
  dialog.addEventListener('pointerup', event => {
    const start=press;
    reset();
    ready=Boolean(start && start.id===event.pointerId && event.isPrimary && event.button===0 &&
      !moved(start,event) && outside(event));
  });
  dialog.addEventListener('pointercancel', reset);
  dialog.addEventListener('click', event => {
    const dismiss=ready && event.detail>0 && outside(event);
    reset();
    if (!dismiss) return;
    // Dismiss on click, never on pointerup: don't activate a control underneath.
    event.preventDefault(); event.stopPropagation(); dialog.close();
  });
  dialog.addEventListener('close', reset);
  dialog.addEventListener('cancel', reset);
}
