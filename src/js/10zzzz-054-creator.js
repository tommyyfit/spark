// The creator card is optional and intentionally reads or writes no app state.
(() => {
  const button = document.getElementById('sparkCreatorOpen');
  const dialog = document.getElementById('sparkCreatorDialog');
  if (!button || !dialog) return;
  button.addEventListener('click', () => {
    if (!dialog.open) { dialog.showModal(); dialog.scrollTop = 0; }
  });
  let press = null;
  let dismiss = false;
  const outside = event => {
    if (event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom;
  };
  const reset = () => { press = null; dismiss = false; };
  dialog.addEventListener('pointerdown', event => {
    reset();
    if (event.isPrimary && event.button === 0 && outside(event)) press = {id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  dialog.addEventListener('pointermove', event => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x,event.clientY - press.y) > 10) reset();
  });
  dialog.addEventListener('pointerup', event => {
    dismiss = press?.id === event.pointerId && event.button === 0 && outside(event) &&
      Math.hypot(event.clientX - press.x,event.clientY - press.y) <= 10;
    press = null;
  });
  dialog.addEventListener('pointercancel', reset);
  dialog.addEventListener('click', event => {
    if (dismiss && outside(event) && event.detail > 0) dialog.close();
    reset();
  });
  // Escape and the close button use native dialog dismissal/focus restoration.
  dialog.addEventListener('close', reset);
})();
