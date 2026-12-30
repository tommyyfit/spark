// V23 Stable UI Repair — real Features/About surfaces and final interaction polish.
function openStableDialog(dialog) {
  if (!dialog) return false;
  // Native modal dialogs cannot be stacked reliably. Close an existing informational dialog first.
  ['featuresDialog','aboutDialog'].forEach(id => {
    const node = document.getElementById(id);
    if (node && node !== dialog && node.open) node.close();
  });
  try {
    if (!dialog.open) dialog.showModal();
    const focusTarget = dialog.querySelector('.modal-close,button,[href],input,select,textarea');
    requestAnimationFrame(() => focusTarget?.focus({ preventScroll:true }));
    return true;
  } catch {
    return false;
  }
}

function openFeaturesDialog() {
  showView('home');
  return openStableDialog($('#featuresDialog'));
}

function openAboutSparkDialog() {
  return openStableDialog($('#aboutDialog'));
}

['openFeatures','openFeaturesInline'].forEach(id => $(`#${id}`)?.addEventListener('click', openFeaturesDialog));
['openAboutHome','openAboutInline'].forEach(id => $(`#${id}`)?.addEventListener('click', openAboutSparkDialog));

$('#featuresGetStarted')?.addEventListener('click', () => {
  $('#featuresDialog')?.close();
  showView('dashboard');
});

$$('[data-feature-view]').forEach(button => button.addEventListener('click', () => {
  const target = button.dataset.featureView;
  $('#featuresDialog')?.close();
  if (target) showView(target);
}));

$$('[data-feature-action]').forEach(button => button.addEventListener('click', () => {
  const action = button.dataset.featureAction;
  $('#featuresDialog')?.close();
  if (action === 'quick') {
    showView('dashboard');
    setTimeout(() => typeof chooseQuick === 'function' && chooseQuick(), 40);
  } else if (action === 'mood') {
    showView('dashboard');
    setTimeout(() => typeof openMoodDialog === 'function' && openMoodDialog(), 40);
  }
}));

$('#aboutOpenDashboard')?.addEventListener('click', () => {
  $('#aboutDialog')?.close();
  showView('dashboard');
});

$('#aboutOpenRecovery')?.addEventListener('click', () => {
  $('#aboutDialog')?.close();
  showView('settings');
  setTimeout(() => $('#openRecoveryCenter')?.click(), 40);
});

// Clicking the dimmed backdrop closes only these informational dialogs.
['featuresDialog','aboutDialog'].forEach(id => {
  const dialog = $(`#${id}`);
  dialog?.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside && dialog.open) dialog.close();
  });
});

// Landing actions are real controls now; announce what opened instead of silently scrolling a few pixels.
$('#featuresDialog')?.addEventListener('toggle', () => {});
