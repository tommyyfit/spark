/* SPARK V43.2 — optional protection against browser storage eviction.
   No new data or analytics are collected. Never call persist() automatically. */
(() => {
  const status = document.getElementById('sparkV432StorageStatus');
  const requestButton = document.getElementById('sparkV432StorageRequest');
  const capacity = document.getElementById('sparkV433StorageCapacity');
  const checkCapacity = document.getElementById('sparkV433StorageCheck');
  if (capacity && checkCapacity) {
    checkCapacity.addEventListener('click', async () => {
      if (typeof navigator.storage?.estimate !== 'function') {
        capacity.textContent = 'Storage capacity information is unavailable in this browser. Keep a separate backup.';
        return;
      }
      checkCapacity.disabled = true;
      capacity.textContent = 'Checking browser storage capacity…';
      try {
        const estimate = await navigator.storage.estimate();
        const used = Number(estimate?.usage);
        const quota = Number(estimate?.quota);
        if (!Number.isFinite(used) || !Number.isFinite(quota) || quota <= 0 || used < 0) {
          capacity.textContent = 'The browser did not provide a reliable storage estimate. Keep a separate backup.';
        } else {
          const percent = Math.min(100, Math.max(0, Math.round(100 * used / quota)));
          capacity.textContent = `Estimated site storage usage: ${percent}% of the browser-reported quota. This is approximate and does not guarantee your data will be retained. ${percent >= 80 ? 'Storage is nearing its reported limit; export a backup.' : 'Keep a separate backup file.'}`;
        }
      } catch {
        capacity.textContent = 'Storage usage could not be checked. Your data has not been changed.';
      } finally {
        checkCapacity.disabled = false;
      }
    });
  }
  if (!status || !requestButton) return;
  const storage = navigator.storage;
  if (!storage || typeof storage.persisted !== 'function' || typeof storage.persist !== 'function') {
    status.textContent = 'This browser does not offer a storage-protection control here. Export a backup file regularly.';
    requestButton.hidden = true;
    return;
  }
  async function refresh() {
    try {
      const granted = await storage.persisted();
      if (granted) {
        status.textContent = 'Storage protection is enabled for this site. Keep a separate backup for device loss or manual deletion.';
        requestButton.hidden = true;
      } else {
        status.textContent = 'Browser data may be cleared automatically when storage is low. You can request extra protection.';
        requestButton.hidden = false;
      }
    } catch {
      status.textContent = 'Could not check browser storage protection. Your existing data has not been changed.';
      requestButton.hidden = false;
    }
  }
  requestButton.addEventListener('click', async () => {
    requestButton.disabled = true;
    status.textContent = 'Requesting storage protection from your browser…';
    try {
      const granted = await storage.persist();
      if (granted) {
        status.textContent = 'Storage protection was granted. Keep a separate backup for device loss or manual deletion.';
        requestButton.hidden = true;
      } else {
        status.textContent = 'The browser did not grant storage protection. Your data remains available here; export a backup file regularly.';
      }
    } catch {
      status.textContent = 'The request could not be completed. Existing data has not been changed; please keep a separate backup.';
    } finally {
      requestButton.disabled = false;
    }
  });
  void refresh();
})();
