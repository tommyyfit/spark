// V27 Final Polish — coherence, edge-case fixes, environment fidelity and premium QA.

function v27EnvironmentPalette() {
  return {
    'deep-space':     { meta:'#050914', label:'Deep Space' },
    'midnight-glass': { meta:'#060a12', label:'Midnight Glass' },
    'arctic':         { meta:'#0a1620', label:'Arctic' },
    'sunset':         { meta:'#1a0c14', label:'Sunset' },
    'pure-black':     { meta:'#000000', label:'Pure Black' }
  }[state.environment] || { meta:'#060a12', label:'Midnight Glass' };
}

const v27BaseApplyEnvironment = v26ApplyEnvironment;
v26ApplyEnvironment = function() {
  v27BaseApplyEnvironment();
  const palette = v27EnvironmentPalette();
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.content = palette.meta;
};

function v27SyncAmbientPriority() {
  const ownsAudio = ['rain','brown'].includes(state.focusAmbient);
  $$('.soundscape').forEach(btn => {
    btn.disabled = ownsAudio;
    btn.setAttribute('aria-disabled', String(ownsAudio));
  });
  const panel = $('#v26AmbientPanel');
  panel?.classList.toggle('audio-priority', ownsAudio);
  if (panel) panel.dataset.audioPriority = ownsAudio ? 'true' : 'false';
  const label = $('#v27AmbientAudioNote');
  if (label) label.textContent = !state.sound ? 'Sound is off. Turn it on above to listen during focus.' : ownsAudio
    ? `${state.focusAmbient === 'rain' ? 'Rain' : 'Brown noise'} is controlling session audio.`
    : 'Tones, Ambient or Forest can be combined with this visual mode.';
}

const v27BaseRenderAmbientUI = v26RenderAmbientUI;
v26RenderAmbientUI = function() {
  v27BaseRenderAmbientUI();
  if ($('#v26AmbientPanel') && !$('#v27AmbientAudioNote')) {
    $('#v26AmbientPanel').insertAdjacentHTML('beforeend', '<small id="v27AmbientAudioNote" class="v27-ambient-note"></small>');
  }
  v27SyncAmbientPriority();
};

// Delay optional rating until the completion card / reward ceremony has had room to breathe.
if (typeof v25QueueFeedback === 'function') {
  v25QueueFeedback = function(entryId) {
    if (state.gentleMode) return;
    const row = (state.activityHistory || []).find(item => item.id === entryId);
    if (!row || v25HasRating(row.feedback)) return;
    v25PendingFeedbackId = entryId;
    clearTimeout(v25FeedbackTimer);
    v25FeedbackTimer = setTimeout(() => v25OpenFeedback(entryId), 2450);
  };
}

// Weekly review is useful, but should feel intentional rather than intrusive.
// Automatic prompt: Sunday or Monday, after enough activity, maximum once per week.
v26MaybePromptWeeklyReview = function(viewName = currentView) {
  if (state.gentleMode || !state.notifications) return;
  const now = new Date();
  const day = now.getDay(); // 0 Sunday, 1 Monday
  if (![0,1].includes(day)) return;
  const key = weekKey();
  if (!['dashboard','progress'].includes(viewName)) return;
  if ((state.activityHistory || []).length < 4) return;
  if (state.weeklyReviewSeen?.[key] || state.weeklyReviewAutoprompted?.[key]) return;
  state.weeklyReviewAutoprompted[key] = Date.now();
  save({ reason:'v27-review-prompt', skipSnapshot:true, skipPrevious:true });
  setTimeout(() => {
    if (!document.querySelector('dialog[open]')) v26OpenWeeklyReview(true);
  }, 560);
};

// Give completion cards contextual language instead of only raw rewards.
const v27BaseShowCompletionCard = v26ShowCompletionCard;
v26ShowCompletionCard = function(payload = {}) {
  v27BaseShowCompletionCard(payload);
  const note = $('#v26CompletionMeta');
  if (!note) return;
  const reward = `+${payload.xp || 0} XP · +${payload.coins || 0} coins`;
  const context = {
    quick:'Momentum started',
    focus:'Deep work banked',
    reset:'State reset complete',
    mood:'Awareness logged'
  }[payload.type] || 'Progress saved';
  note.textContent = `${context} · ${reward}`;
};

function v27UpgradeInjectedUI() {
  const card = $('#v26AdaptiveHomeCard');
  if (card && !card.querySelector('.v27-card-shine')) card.insertAdjacentHTML('afterbegin','<span class="v27-card-shine" aria-hidden="true"></span>');

  const env = $('#v26EnvironmentChooser');
  if (env && !$('#v27EnvironmentIntro')) {
    env.querySelector('.v26-section-label')?.insertAdjacentHTML('afterend','<p id="v27EnvironmentIntro" class="v27-environment-intro">Choose a background for your workspace.</p>');
  }

  const reviewBtn = $('#v26OpenWeeklyReview');
  if (reviewBtn) reviewBtn.setAttribute('aria-label','Open Weekly SPARK Review');

  const dialog = $('#v26WeeklyReviewDialog');
  if (dialog && !dialog.querySelector('.v27-review-mark')) {
    dialog.querySelector('.info-dialog-head')?.insertAdjacentHTML('afterbegin','<span class="v27-review-mark" aria-hidden="true"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-spark"></use></svg></span>');
  }
}

// Run after each render, but keep it cheap/idempotent.
const v27BaseRender = render;
render = function() {
  v27BaseRender();
  v27UpgradeInjectedUI();
  v26ApplyEnvironment();
  v26RenderAmbientUI();
};

// Keep focus minimal state accurate when ambient mode changes mid-session.
const v27BaseShowView = showView;
showView = function(name) {
  v27BaseShowView(name);
  if (name === 'focus') {
    $('#view-focus')?.classList.toggle('v26-minimal-active', Boolean(focusTimerId && state.focusAmbient === 'minimal'));
    v26RenderAmbientUI();
  }
};

v27UpgradeInjectedUI();
v26ApplyEnvironment();
v26RenderAmbientUI();
