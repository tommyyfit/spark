if (typeof syncSoundscapeButtons === 'function') syncSoundscapeButtons();
else $$('.soundscape').forEach(x => x.setAttribute('aria-pressed', String(x.classList.contains('active'))));
if (typeof updateBreathDurationUI === 'function') updateBreathDurationUI();
else $$('.duration').forEach(x => x.setAttribute('aria-pressed', String(x.classList.contains('active'))));
seedAchievementUnlocks();
missionResetTimer = setInterval(updateMissionResetCountdown, 60000);
applyMotionStagger();
render();
updateQuick();
updateFocus();
// Returning users land directly on the useful workspace. Home stays available from SPARK.
sparkBootNavigation();

// Optional in-app reminder only for returning users who enabled nudges.
// Never interrupt the first session or push guilt-based streak messaging.
setTimeout(() => {
  const today = localDateKey(new Date());
  if (state.notifications && state.onboardingDone && state.activeDays.length > 0 &&
      !state.gentleMode && !state.activeDays.includes(today) && currentView === 'dashboard') {
    toast('If it helps, you can take a short break whenever you like.');
  }
}, 1400);
