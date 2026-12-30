(() => {
  const support = document.getElementById('supportDialog');
  sparkEnableLightDismiss(support);
  for (const button of document.querySelectorAll('[data-support]')) {
    button.addEventListener('click', () => {
      // Keep other dialogs and unsaved writing in place underneath support.
      document.getElementById('mindfulDialog').dispatchEvent(new Event('support'));
      if (focusTimerId) pauseFocus();
      if (breathInProgress()) stopBreath(false, { resetCounter: true });
      support.showModal();
      support.scrollTop = 0;
    });
  }
  function refreshDate() {
    const date = document.getElementById('todayDate');
    date.dateTime = localDateKey();
    date.textContent = new Intl.DateTimeFormat('en', {weekday:'long', month:'short', day:'numeric'}).format(new Date());
  }
  refreshDate();
  window.addEventListener('focus', refreshDate);
})();
