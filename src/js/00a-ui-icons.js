// SVG presentation for app-provided glyphs only. Legacy icon/effect values stay data.
const sparkUiGlyphs = new Map(Object.entries({
  '🏆':'trophy','◎':'focus','🔥':'flame','💗':'heart','💜':'heart','⚡':'bolt','🧘':'lotus',
  '🎯':'focus','🍃':'leaf','🙂':'heart','🌌':'spark','🌅':'sun','❄️':'snow','❄':'snow',
  '✨':'spark','🌈':'ambient','🌤️':'cloud','🪷':'lotus','👑':'crown','💠':'gem',
  '🟡':'coin','🪐':'planet','🎨':'palette','🏔️':'mountain','✦':'spark','◇':'gem',
  '⭐':'star','🌟':'star','☀':'sun','🌙':'moon','🌿':'leaf','🔮':'gem','☷':'grid',
  '↗':'up','▦':'grid','◈':'gem','⚙':'settings','⊞':'grid','🛡':'shield','🛡️':'shield',
  '⌘':'command','◷':'clock','◌':'moon','☼':'sun','■':'moon','→':'right','←':'back',
  '✓':'check','!':'alert','🔒':'lock','⌕':'search','↵':'right','›':'chevron',
  '↑':'arrow-up','↓':'arrow-down','×':'close','👍':'thumb-up','➖':'minus','👎':'thumb-down',
  '▶':'play','Ⅱ':'pause','🪙':'coin','💾':'save'
}));
const sparkUiNames = new Set(sparkUiGlyphs.values());
function sparkUiIcon(token) {
  const name = sparkUiGlyphs.get(token) || (sparkUiNames.has(token) ? token : 'spark');
  return `<svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-${name}"></use></svg>`;
}
