// Cache only the versioned public shell. An installed update waits for the user's choice.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost','127.0.0.1'].includes(location.hostname))) {
  (() => {
    const sw = navigator.serviceWorker;
    const notice = document.getElementById('sparkUpdateNotice');
    const status = document.getElementById('sparkUpdateStatus');
    const now = document.getElementById('sparkUpdateNow');
    const later = document.getElementById('sparkUpdateLater');
    const check = document.getElementById('sparkCheckUpdate');
    const checkStatus = document.getElementById('sparkCheckUpdateStatus');
    let registration, prompted, dismissed, applying = false, didReload = false, reloadReady = false, timeout;
    const initialController = sw.controller;
    const autoCheckInterval = 5 * 60 * 1000;
    let inFlight, registering, lastCheck = -Infinity;
    const offline = 'You are offline. Reconnect to check for updates.';
    const firstInstall = 'Setting up update checks in this browser…';
    const failed = 'Could not reach the update service. Select Check for updates to try again.';
    const watched = new WeakSet();
    const readyText = 'A new version is ready. Save unfinished notes and finish your current practice before updating.';
    function show(force = false) {
      const waiting = registration?.waiting;
      if (!waiting || !sw.controller || applying || reloadReady) return false;
      if (force || (waiting !== prompted && waiting !== dismissed)) {
        prompted = waiting;
        status.textContent = readyText;
        notice.hidden = false;
      }
      return true;
    }
    function feedback(message) { checkStatus.hidden = false; checkStatus.textContent = message; }
    function reset(message) {
      clearTimeout(timeout);
      applying = false;
      now.disabled = later.disabled = false;
      status.textContent = message;
    }
    function watch(worker) {
      if (!worker || watched.has(worker)) return;
      watched.add(worker);
      const inspect = () => {
        if (worker.state === 'installed') {
          if (show()) feedback('An update is ready above.');
        } else if (worker.state === 'activated' && checkStatus.textContent === firstInstall) {
          feedback('Update checks are ready in this browser.');
        } else if (worker.state === 'redundant' && !registration?.waiting) {
          feedback('The update could not be prepared. Your current version still works. Try again later.');
        }
      };
      worker.addEventListener('statechange', inspect);
      inspect();
    }
    async function checkForUpdate(manual = false, reconnected = false) {
      if (!registration || applying) return;
      if (reloadReady) {
        if (manual) {
          notice.hidden = false;
          feedback('A newer version is active. Reload when you are ready.');
        }
        return;
      }
      if (show(manual)) { if (manual) feedback('An update is ready above.'); return; }
      if (!navigator.onLine) { feedback(offline); return; }
      // Returning to the tab should discover a waiting worker immediately (above),
      // without sending a fresh network check every time focus changes.
      const clock = Date.now();
      if (!manual && (inFlight || (!reconnected && clock >= lastCheck && clock - lastCheck < autoCheckInterval))) return;
      if (manual) {check.disabled = true; feedback('Checking for updates…');}
      try {
        if (!inFlight) {
          lastCheck = clock;
          inFlight = registration.update().finally(() => { inFlight = undefined; });
        }
        await inFlight;
        if (show(manual)) { if (manual) feedback('An update is ready above.'); }
        else if (registration.installing) {
          if (manual || reconnected) feedback(sw.controller ? 'Preparing the update…' : firstInstall);
          watch(registration.installing);
        } else if (manual || reconnected) feedback('No new update found.');
      } catch {
        if (manual || reconnected) feedback(navigator.onLine ? failed : offline);
      } finally { if (manual) check.disabled = false; }
    }
    later.addEventListener('click', () => { dismissed = registration?.waiting; notice.hidden = true; feedback('Update postponed. You can reopen it from Settings.'); });
    function reloadOnce() { if (didReload) return; didReload = true; clearTimeout(timeout); location.reload(); }
    now.addEventListener('click', () => {
      if (reloadReady) { reloadOnce(); return; }
      const waiting = registration?.waiting;
      if (!waiting || applying) { status.textContent = 'No ready update right now. Check again in Settings.'; return; }
      applying = true;
      now.disabled = later.disabled = true;
      status.textContent = 'Installing the update. Please keep this tab open.';
      const channel = new MessageChannel();
      channel.port1.onmessage = event => {
        if (event.data?.type === 'SPARK_UPDATE_BLOCKED') reset('Close other SPARK tabs or windows, then select Update now again. Your current session is unchanged.');
        else if (event.data?.type === 'SPARK_UPDATE_FAILED') reset('Could not activate this update. Try again later.');
        channel.port1.close();
      };
      timeout = setTimeout(() => {
        channel.port1.close();
        if (sw.controller === waiting) { reloadOnce(); return; }
        reset('The update has not activated yet. Try again or close all SPARK windows and reopen.');
      }, 30000);
      try { waiting.postMessage({type:'SPARK_ACTIVATE_UPDATE'}, [channel.port2]); }
      catch {channel.port1.close(); reset('Could not activate this update. Try again later.');}
    });
    sw.addEventListener('controllerchange', () => {
      // The first installation must not reload the app. Other tabs do not consent to reload.
      if (applying) { reloadOnce(); }
      else if (initialController && sw.controller !== initialController) {
        reloadReady = true;
        notice.hidden = false;
        status.textContent = 'A newer version is active. Save unfinished work, then reload this tab to use it.';
        now.disabled = false;
        now.textContent = 'Reload';

      }
    });
    function connect() {
      if (!registering) {
        registering = sw.register('./sw.js', {updateViaCache:'none'}).then(reg => {
          registration = reg;
          reg.addEventListener('updatefound', () => watch(reg.installing));
          watch(reg.installing);
        }).finally(() => { registering = undefined; });
      }
      return registering;
    }
    async function runCheck(manual = false, reconnected = false) {
      if (registration) return checkForUpdate(manual, reconnected);
      if (!navigator.onLine) { feedback(offline); return; }
      if (manual) { check.disabled = true; feedback('Checking for updates…'); }
      try {
        await connect();
        await checkForUpdate(manual, reconnected);
      } catch {
        feedback(navigator.onLine ? failed : offline);
      } finally { if (manual) check.disabled = false; }
    }
    check.hidden = false;
    check.addEventListener('click', () => runCheck(true));
    addEventListener('load', () => runCheck(), {once:true});
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && registration) checkForUpdate();
    });
    addEventListener('offline', () => {
      if (!reloadReady && !applying && !registration?.waiting) feedback(offline);
    });
    addEventListener('online', () => {
      if (checkStatus.textContent === offline) {
        checkStatus.textContent = '';
        checkStatus.hidden = true;
      }
      runCheck(false, true);
    });
  })();
} else {
  const updateStatus = document.getElementById('sparkCheckUpdateStatus');
  updateStatus.hidden = false;
  updateStatus.textContent = 'In-app update checks are unavailable in this browser. You can still use SPARK.';
}
