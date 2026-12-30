/* Local, optional browser storage controls. Read permission status only;
   request persistence and estimate site usage only on their respective clicks. */
(() => {
  const status = document.getElementById('sparkV432StorageStatus');
  const requestButton = document.getElementById('sparkV432StorageRequest');
  const capacity = document.getElementById('sparkV433StorageCapacity');
  const checkCapacity = document.getElementById('sparkV433StorageCheck');
  const storage = navigator.storage;
  if (capacity && checkCapacity) {
    const canEstimate = typeof storage?.estimate === 'function';
    const unavailable = 'Site usage is unavailable in this browser.';
    if (!canEstimate) {
      capacity.textContent = unavailable;
      checkCapacity.hidden = true;
    }
    checkCapacity.addEventListener('click', async () => {
      if (!canEstimate) { capacity.textContent = unavailable; return; }
      if (checkCapacity.disabled) return;
      checkCapacity.disabled = true;
      capacity.textContent = 'Checking this site’s browser storage…';
      try {
        const { usage, quota } = (await storage.estimate()) || {};
        // Missing properties, nulls and impossible totals must not read as 0%.
        if (!Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0 || usage < 0 || usage > quota) {
          capacity.textContent = 'The browser did not provide a reliable site storage estimate.';
        } else {
          const fraction = usage / quota;
          const percent = fraction > 0 && fraction < .01 ? 'Less than 1' : String(Math.round(100 * fraction));
          capacity.textContent = percent + '% of this site’s browser allowance is used (estimate). ' +
            (fraction >= .8 ? 'Near the reported limit; export a backup.' : 'This is not your device’s free space.');
        }
      } catch {
        capacity.textContent = 'Site usage could not be checked. Try again if you like.';
      } finally {
        checkCapacity.disabled = false;
      }
    });
  }
  if (!status || !requestButton) return;
  const canRequest = typeof storage?.persist === 'function';
  const unavailable = 'This browser does not offer a protection request here.';
  if (typeof storage?.persisted !== 'function') {
    status.textContent = unavailable;
    requestButton.hidden = true;
    return;
  }
  requestButton.hidden = true;
  async function refresh() {
    try {
      const current = await storage.persisted();
      if (current === true) {
        status.textContent = 'Protection is enabled. The browser should not clear this site automatically when space runs low.';
        requestButton.hidden = true;
      } else {
        const state = current === false ? 'Protection is off.' : 'Protection status is unknown.';
        status.textContent = state + ' ' + (canRequest ? 'Your browser decides whether to grant it.' : unavailable);
        requestButton.hidden = !canRequest;
      }
    } catch {
      status.textContent = 'Could not check the current protection status. ' + (canRequest ? 'You can still ask your browser for protection.' : unavailable);
      requestButton.hidden = !canRequest;
    }
  }
  requestButton.addEventListener('click', async () => {
    if (!canRequest || requestButton.hidden || requestButton.disabled) return;
    requestButton.disabled = true;
    status.textContent = 'Requesting protection from your browser…';
    try {
      const granted = await storage.persist();
      if (granted === true) {
        status.textContent = 'Protection granted. The browser should not clear this site automatically when space runs low.';
        requestButton.hidden = true;
      } else if (granted === false) {
        status.textContent = 'The browser did not grant protection. This request did not delete your data.';
      } else {
        status.textContent = 'The browser did not confirm whether protection was granted.';
      }
    } catch {
      status.textContent = 'The request could not be completed. Your saved data has not been changed.';
    } finally {
      requestButton.disabled = false;
    }
  });
  void refresh();
})();
