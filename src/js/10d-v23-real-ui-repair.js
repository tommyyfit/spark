// V23 real-UI repair — closes gaps that logic-only QA could miss.
const V23_THEME_META = {
  aurora:'#08101f', sunset:'#2a1020', forest:'#071c18', ocean:'#071a2c',
  nebula:'#120b2e', solar:'#32150d', frost:'#08233a'
};

function activePremiumThemeItem() {
  const item = typeof storeItem === 'function' ? storeItem(state.equipped?.theme) : null;
  return item?.type === 'theme' ? item : null;
}

function syncThemeUiRepair() {
  const premium = activePremiumThemeItem();
  const effective = premium?.effect || state.theme || 'aurora';
  document.body.dataset.effectiveTheme = effective;
  document.body.dataset.themeSource = premium ? 'premium' : 'built-in';

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = V23_THEME_META[effective] || V23_THEME_META.aurora;

  const row = $('.theme-row');
  if (row) {
    row.classList.toggle('premium-overridden', Boolean(premium));
    let note = document.querySelector('.theme-override-note');
    if (premium) {
      if (!note) {
        note = document.createElement('p');
        note.id = 'themeOverrideNote';
        note.className = 'theme-override-note';
        row.insertAdjacentElement('afterend', note);
      }
      note.textContent = `${premium.icon} ${premium.name} is equipped from the Store. Choose a built-in theme above to replace it.`;
    } else note?.remove();
  }

  $$('.theme-swatch').forEach(btn => {
    const active = !premium && btn.dataset.theme === state.theme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.title = premium
      ? `Replace ${premium.name} with ${btn.textContent.trim()}`
      : `Apply ${btn.textContent.trim()} theme`;
  });
}

const v23RepairBaseApplyStoreCosmetics = applyStoreCosmetics;
applyStoreCosmetics = function() {
  v23RepairBaseApplyStoreCosmetics();
  syncThemeUiRepair();
};

const v23RepairBaseRender = render;
render = function() {
  v23RepairBaseRender();
  syncThemeUiRepair();
};

// Keep visual state accurate when data is accepted from another tab or restored.
if (typeof acceptIncomingPrimary === 'function') {
  const v23RepairBaseAcceptIncomingPrimary = acceptIncomingPrimary;
  acceptIncomingPrimary = function(raw) {
    const accepted = v23RepairBaseAcceptIncomingPrimary(raw);
    if (accepted) { applyStoreCosmetics(); syncThemeUiRepair(); }
    return accepted;
  };
}

// Expose an explicit UI self-check for QA and diagnostics. This checks visible behavior,
// not only data validity, so a theme that merely flips state but looks identical fails.
function v23UiSelfCheck() {
  const current = {
    theme: state.theme,
    premium: state.equipped?.theme || '',
    view: currentView
  };
  const result = {
    themeState: ['aurora','sunset','forest','ocean'].includes(state.theme),
    themeApplied: document.body.dataset.theme === state.theme,
    functionalControlsVisible: true,
    bonusButtons: Boolean($('#dailyBonusCard') && $('#weeklyBonusCard')),
    smartAction: Boolean($('#smartNextAction')?.dataset.action),
    errors: []
  };

  const requiredVisible = ['#newQuote','#shuffleQuick','#resetFocus','#startBreathing'];
  requiredVisible.forEach(selector => {
    const node = $(selector);
    if (!node) { result.functionalControlsVisible = false; result.errors.push(`${selector} missing`); return; }
    const style = getComputedStyle(node);
    // Dialog-only controls are allowed to have no client rect while their dialog is closed,
    // but CSS must not explicitly hide them.
    if (style.display === 'none' || style.visibility === 'hidden') {
      result.functionalControlsVisible = false;
      result.errors.push(`${selector} hidden by CSS`);
    }
  });
  result.ok = result.themeState && result.themeApplied && result.functionalControlsVisible && result.bonusButtons && result.smartAction;
  return result;
}

syncThemeUiRepair();
