// V28 Super — Day Journal (tap-a-day detail + export) and release-label fixes.
// Read-only over existing data: no schema change, no state writes, no migration risk.
// NOTE: storage keys intentionally remain "spark-v25-*". Renaming them would orphan
// every existing user's saved progress.

const V28_VERSION = 'V28';
const V28_TYPE_META = {
  quick: { icon: '⚡', name: 'Quick Win' },
  focus: { icon: '◎', name: 'Focus' },
  reset: { icon: '🍃', name: 'Reset' },
  mood:  { icon: '🙂', name: 'Mood check-in' }
};

const v28Escape = typeof v25EscapeHtml === 'function'
  ? v25EscapeHtml
  : v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));

// ───────────── data helpers ─────────────

function v28EntriesForDay(key) {
  return (state.activityHistory || [])
    .filter(row => row && Number.isFinite(row.at) && localDateKey(new Date(row.at)) === key)
    .sort((a, b) => a.at - b.at);
}

function v28FormatDuration(row) {
  const seconds = Math.max(0, Number(row.duration) || 0);
  if (!seconds) return '';
  // Focus stores minutes; Reset stores seconds — normalise for display.
  if (row.type === 'focus') return `${seconds} min`;
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.round(seconds / 60);
  return `${mins} min`;
}

function v28FeedbackLabel(row) {
  if (row.feedback > 0) return 'Helped';
  if (row.feedback < 0) return 'Didn’t help';
  return '';
}

function v28DayTotals(rows) {
  const count = t => rows.filter(r => r.type === t).length;
  return {
    actions: rows.length,
    xp: rows.reduce((sum, r) => sum + Math.max(0, Number(r.xp) || 0), 0),
    focusMins: rows.filter(r => r.type === 'focus').reduce((sum, r) => sum + Math.max(0, Number(r.duration) || 0), 0),
    wins: count('quick')
  };
}

// ───────────── Day Journal sheet ─────────────

function v28EnsureSheet() {
  if ($('#v28DaySheet')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="v28DaySheet" class="modal-card info-dialog v28-sheet" aria-labelledby="v28SheetTitle">
      <button class="modal-close" id="v28SheetClose" type="button" aria-label="Close day journal"><svg class="spark-icon spark-ui-icon" aria-hidden="true" focusable="false"><use href="#spark-icon-close"></use></svg></button>
      <div class="v28-sheet-head">
        <span class="eyebrow">DAY JOURNAL</span>
        <h2 id="v28SheetTitle">Your day</h2>
        <p id="v28SheetSubtitle"></p>
      </div>
      <div id="v28SheetTotals" class="v28-day-totals"></div>
      <ul id="v28SheetList" class="v28-entry-list"></ul>
      <p id="v28SheetNote" class="v28-sheet-note"></p>
    </dialog>
  `);
  $('#v28SheetClose').addEventListener('click', () => $('#v28DaySheet').close());
  sparkEnableLightDismiss($('#v28DaySheet')); // Read-only day history.
  // Clear on BOTH events. Chromium may deliver `close` late (batched after `cancel`) when a
  // dialog is dismissed with Escape, so relying on `close` alone can leave the highlight stuck.
  const clearSelection = () => $$('.v24-calendar-day.v28-selected').forEach(el => el.classList.remove('v28-selected'));
  $('#v28DaySheet').addEventListener('close', clearSelection);
  $('#v28DaySheet').addEventListener('cancel', clearSelection);
}

function v28OpenDay(key) {
  v28EnsureSheet();
  const rows = v28EntriesForDay(key);
  const date = new Date(`${key}T12:00:00`);
  const totals = v28DayTotals(rows);
  const isToday = key === localDateKey();

  $('#v28SheetTitle').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(date);
  $('#v28SheetSubtitle').textContent = isToday ? 'Today so far' : new Intl.DateTimeFormat(undefined, { year: 'numeric' }).format(date);

  $('#v28SheetTotals').innerHTML = rows.length ? `
    <div><b>${totals.actions}</b><small>Actions</small></div>
    ${state.gentleMode?'':`<div><b>${totals.xp}</b><small>XP</small></div>`}
    <div><b>${totals.focusMins}</b><small>Focus min</small></div>
    <div><b>${totals.wins}</b><small>Quick wins</small></div>` : '';

  $('#v28SheetList').innerHTML = rows.length
    ? rows.map(row => {
        const meta = V28_TYPE_META[row.type] || { icon: '✦', name: 'Action' };
        const when = new Date(row.at);
        const time = Number.isFinite(when.getTime()) ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(when) : 'Time unavailable';
        const duration = v28FormatDuration(row);
        const feedback = v28FeedbackLabel(row);
        return `<li class="v28-entry">
          <span class="v28-entry-icon" aria-hidden="true">${sparkUiIcon(meta.icon)}</span>
          <div class="v28-entry-main"><b>${v28Escape(row.label || meta.name)}</b><small>${v28Escape(meta.name)} · ${v28Escape(time)}${duration ? ` · ${v28Escape(duration)}` : ''}</small></div>
          <div class="v28-entry-side">${state.gentleMode?'':`+${Math.max(0, Number(row.xp) || 0)} XP`}${feedback ? `<em>${v28Escape(feedback)}</em>` : ''}</div>
        </li>`;
      }).join('')
    : sparkDayDisplayStatus(state,key).recorded
      ? '<li class="v28-empty"><b>Activity was recorded</b>No individual activity entries are available for this date.</li>'
      : '<li class="v28-empty"><b>No activity recorded</b>Only saved activity appears here.</li>';

  const dayXp = Math.max(0, Number(state.dailyStats?.[key]?.xp) || Number(state.dailyXp?.[key]) || 0);
  $('#v28SheetNote').textContent = !state.gentleMode && rows.length && dayXp > totals.xp
    ? 'Some XP that day came from bonuses and missions, so it can be higher than the sum of the actions above.'
    : '';

  const dialog = $('#v28DaySheet');
  if (!dialog.open) dialog.showModal();
  $('#v28SheetClose').focus();
}

// Calendar cells are re-created on every render, so use ONE delegated listener
// (V27 fixed a bug caused by re-binding listeners on every render; don't reintroduce it).
function v28MakeCalendarInteractive() {
  const grid = $('#v24StatsCalendar');
  if (grid && !$('#v28CalendarHint')) {
    grid.insertAdjacentHTML('afterend', '<p id="v28CalendarHint" class="v28-calendar-hint">Choose a date to see its history. <span>Use arrow keys to move and Enter to open.</span></p>');
    grid.setAttribute('aria-describedby', 'v28CalendarHint');
  }
}

function v28CellToKey(cell) {
  const dayNum = Number(cell.dataset.v28Day);
  if (!dayNum || typeof v24CalendarCursor === 'undefined') return null;
  return localDateKey(new Date(v24CalendarCursor.getFullYear(), v24CalendarCursor.getMonth(), dayNum));
}

let v28CalendarBound = false;
let v28OpenKey = '';
function v28BindCalendarOnce() {
  if (v28CalendarBound) return;
  const grid = $('#v24StatsCalendar');
  if (!grid) return;
  v28CalendarBound = true;
  const activate = cell => {
    const key = v28CellToKey(cell);
    if (!key) return;
    $$('.v24-calendar-day.v28-selected').forEach(el => el.classList.remove('v28-selected'));
    cell.classList.add('v28-selected');
    v28OpenKey = key;
    v28OpenDay(key);
  };
  grid.addEventListener('click', e => {
    const cell = e.target.closest('.v28-tappable');
    if (cell) { cell.focus({preventScroll:true}); activate(cell); }
  });
  grid.addEventListener('focusin', e => {
    const cell = e.target.closest('[data-v28-day]');
    if (!cell) return;
    const previous = grid.querySelector('[tabindex="0"]');
    if (previous && previous !== cell) previous.tabIndex = -1;
    v24CalendarTabKey = cell.dataset.date;
    cell.tabIndex = 0;
  });
  grid.addEventListener('keydown', e => {
    const cell = e.target.closest('[data-v28-day]');
    if (!cell || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); activate(cell); return;
    }
    const dates = Array.from(grid.querySelectorAll('[data-v28-day]'));
    const i = dates.indexOf(cell);
    const weekday = Number(cell.getAttribute('aria-colindex'))-1;
    const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-weekday,End:6-weekday}[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    dates[Math.min(dates.length-1,Math.max(0,i+delta))]?.focus();
  });
}

// Keep the calendar interactive after every (re)render of its cells.
const v28BaseRenderCalendar = v24RenderCalendar;
v24RenderCalendar = function() {
  v28BaseRenderCalendar();
  v28MakeCalendarInteractive();
  v28BindCalendarOnce();
  // Reconcile highlight with the sheet's real state (a fresh render also drops the class).
  if (!$('#v28DaySheet')?.open) {
    $$('.v24-calendar-day.v28-selected').forEach(el => el.classList.remove('v28-selected'));
  } else if (v28OpenKey) {
    const cell = $$('#v24StatsCalendar .v28-tappable').find(c => v28CellToKey(c) === v28OpenKey);
    cell?.classList.add('v28-selected');
  }
};

// ───────────── Export ─────────────

// Neutralise spreadsheet formula injection: a cell starting with = + - @ (or tab/CR)
// is executed as a formula by Excel/Sheets. Prefixing an apostrophe forces plain text.
function v28CsvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function v28BuildCsv() {
  const header = ['date', 'time', 'type', 'label', 'duration', 'duration_unit', 'xp', 'coins', 'feedback', 'time_bucket', 'energy', 'mode'];
  const rows = [...(state.activityHistory || [])]
    .filter(r => r && Number.isFinite(r.at))
    .sort((a, b) => a.at - b.at)
    .map(r => {
      const d = new Date(r.at);
      const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const unit = !r.duration ? '' : (r.type === 'focus' ? 'minutes' : 'seconds');
      const fb = r.feedback > 0 ? 'helped' : r.feedback < 0 ? 'not_helpful' : '';
      return [localDateKey(d), time, r.type, r.label, r.duration || '', unit, r.xp || 0, r.coins || 0, fb, r.timeBucket || '', r.energy || '', r.mode || '']
        .map(v28CsvCell).join(',');
    });
  return [header.join(','), ...rows].join('\r\n');
}

function v28BuildJson() {
  return JSON.stringify({
    app: 'SPARK',
    exportedAt: new Date().toISOString(),
    exportVersion: 1,
    summary: {
      entries: (state.activityHistory || []).length,
      xp: state.xp, wins: state.wins, focusMinutes: state.focusMinutes,
      focusSessions: state.focusSessions, moodCheckins: state.moodCheckins,
      resetSeconds: state.resetSeconds, streak: typeof streak === 'function' ? streak() : 0
    },
    activityHistory: state.activityHistory || []
  }, null, 2);
}

function v28Download(filename, text, mime) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

function v28Export(kind) {
  const count = (state.activityHistory || []).length;
  if (!count) return toast('Nothing to export yet — complete an action first.');
  const stamp = localDateKey();
  const ok = kind === 'csv'
    ? v28Download(`spark-history-${stamp}.csv`, `\ufeff${v28BuildCsv()}`, 'text/csv;charset=utf-8')
    : v28Download(`spark-history-${stamp}.json`, v28BuildJson(), 'application/json');
  toast(ok ? `Exported ${count} entr${count === 1 ? 'y' : 'ies'} as ${kind.toUpperCase()}` : 'Export was blocked by the browser.');
}

function v28InjectExportPanel() {
  if ($('#v28JournalPanel')) return;
  const host = $('.v24-calendar-panel');
  if (!host) return;
  host.insertAdjacentHTML('afterend', `
    <article id="v28JournalPanel" class="panel v28-journal-panel" aria-labelledby="v28JournalTitle">
      <div class="section-title"><div><span class="eyebrow">YOUR DATA</span><h3 id="v28JournalTitle">Export your history</h3></div></div>
      <p>Activity history is stored in this browser and in unencrypted exports. Export CSV or JSON for analysis; use Settings → Data & Backup for a full restorable backup.</p>
      <div class="v28-export-row">
        <button id="v28ExportCsv" class="primary compact" type="button">Download CSV</button>
        <button id="v28ExportJson" class="ghost compact" type="button">Download JSON</button>
      </div>
    </article>
  `);
  $('#v28ExportCsv').addEventListener('click', () => v28Export('csv'));
  $('#v28ExportJson').addEventListener('click', () => v28Export('json'));
}

// ───────────── Release labels ─────────────
// Several user-visible strings were still frozen at V24/V25.
function v28FixLabels() {
  const about = $('.about-version-row b');
  if (about) about.textContent = `${V28_VERSION} Super`;
  $$('.eyebrow').forEach(el => { if (/^SPARK V2\d$/.test(el.textContent.trim())) el.textContent = `SPARK ${V28_VERSION}`; });
  $$('.v24-onboarding-slide small').forEach(el => { if (/^WELCOME TO V2\d$/.test(el.textContent.trim())) el.textContent = `WELCOME TO ${V28_VERSION}`; });
  $$('.v24-onboarding-slide p, .info-dialog p').forEach(el => {
    if (/SPARK V2[0-9]/.test(el.textContent) && !el.querySelector('*')) el.textContent = el.textContent.replace(/SPARK V2[0-9]/g, `SPARK ${V28_VERSION}`);
  });
}

// ───────────── Wiring ─────────────

const v28BaseRender = render;
render = function() {
  v28BaseRender();
  v28InjectExportPanel();
  // Progress owns calendar rendering on entry and while visible. Its renderer
  // already invokes the interactive wrapper above, exactly once.
};

v28FixLabels();
v28InjectExportPanel();
