# Release history

## 0.8.0 — 2026-12-31

- Added a voluntary, unsaved six-option Today picker that opens the existing practices and tools, with a time-of-day greeting.
- Added a seven-day activity rhythm to Progress, based on the same recorded-day evidence as the weekly reflection. An empty week offers one optional one-minute pause.
- Refined focus, motion, and theme-aware styling; no changes to saved data, backup format or safety checks.

## 0.7.0 — 2026-12-30

- Added Daylight, an optional light environment with coordinated accent palettes and readable, consistent components, while retaining the default dark appearance and saved settings.
- Applied early document content security and referrer policies on static hosting that does not honor custom response headers. Existing hosting-level headers remain configured.
- Integrated the sprint improvements across Today, Explore, Progress, Settings, session tools, accessible keyboard navigation, privacy, backups and offline updates.

## 0.6.2 — 2026-12-30

- Improved command search for keyboard and assistive technology: the active result stays visible, is announced as selected, and arrow navigation no longer rebuilds the result list.
- Reduced calendar rendering work by indexing recorded days once per visible month and skipping hidden or duplicate calendar passes. The data and calendar appearance are unchanged.
- Reused unchanged public images during PWA installation only after verifying their release SHA-256 integrity. Missing or changed images are fetched and verified; update consent, atomic shell installation and offline functionality remain intact.
- Improved text reflow in narrow layouts with enlarged text: practice titles, section headings and theme labels have the space to wrap without clipping.

## 0.6.1 — 2026-12-30

- Reorganized Privacy & sources into clear explanations of temporary exercises, tab drafts, local saved data and downloads. Kept all six original research references and existing safety guidance.
- Corrected browser storage estimates when the reported data is missing or inconsistent and clarified the limits of optional browser storage protection.
- Distinguished current local saves, local recovery copies and recorded external file activity without claiming that a backup file still exists. Clarified backup dates and recovery actions.
- Made in-app update checks recover from a failed service-worker registration without hiding the action or requiring a reload; added clear offline and unsupported-browser states.
- Brought the four existing Sound & motion controls together with larger labelled targets, clear on/off states and system reduced-motion explanations. Existing preferences, data and backup format are preserved.

## 0.6.0 — 2026-12-30

- Reworked Progress layout for both Gentle and full display, with a more coherent weekly overview and calendar on wide screens and reachable actions on phones.
- Made weekly reflection precise to the second; retained dated check-ins without saved mood labels and made quiet-week summaries explicitly date-scoped.
- Improved calendar accessibility with one keyboard tab stop, arrow-key navigation, usable week rows and accurate empty/future labels. Existing saved data is unchanged.
- Clarified Personalisation preferences, including Gentle Mode and optional reminders, confetti and guidance; larger labelled switches preserve existing choices.
- Simplified Suggestions, mode selection and activity history, with clear local-rule language and a distinct local save status rather than a health badge. No new tracking or changes to recommendation rules.

## 0.5.10 — 2026-12-30

- Reorganized Focus Sprint with clear Start/Pause and Reset controls, visible progress near the clock, and sound settings kept below the main session actions.
- Improved Breathing Reset with safety guidance before Start, the countdown inside the dial and stable, reachable pause and stop controls. Existing pacing and duration choices are unchanged.
- Made the journal editor and saved notes more usable on desktop and small screens; clarified local unencrypted storage and export of all saved notes. Existing data and backup format are unchanged.
- Fixed Focus timing edge cases: pausing after a delayed tick no longer records an unfinished sprint automatically, and a previous completion callback cannot interfere with a new sprint.

## 0.5.9 — 2026-12-30

- Made Today’s optional practice chooser easier to scan, with side-by-side choices on wider screens and a direct shortcut to time-based matching on phones.
- Added a keyboard-accessible shortcut to Everyday tools in the stacked Explore layout, retaining all practices.
- Reorganized Guided Pause: a compact practice selector, all five lengths, clear Start and Stop before sound settings, and unchanged session and privacy behavior.
- Fixed Focus duration controls so they are disabled immediately when a session begins and no longer receive unnecessary attribute updates on every timer tick.

## 0.5.8 — 2026-12-30

- Simplified the footer into a quiet, accessible version link without a surrounding box; refined its layout on phones, tablets and desktops.
- Added a persistent Settings section index with a visible current location and compact-screen section chooser.
- Made Today’s Guided Pause match the selected theme, improved readable mobile controls, and tightened the Explore tablet grid.
- Limited mouse motion to visible scenes, removed invisible legacy animations, and ensured interaction ripples are cleaned up when screens change.
- Improved the readability and touch targets of backup and recovery dialogs, and showed export errors where users can see them and retry. Backup formats and encryption are unchanged.

## 0.5.7 — 2026-12-30

- Added What’s New in Settings and the footer: the current version and previous release notes are available directly in the app, including offline.
- Release notes are generated from the public changelog at build time, keeping the visible history in sync with each release.

## 0.5.6 — 2026-12-30

- Unified tool labels, headings and theme accents across Today, Explore and Progress, including compact screens and forced colors.
- Protect unfinished practices during browser navigation; preserve nested journal dialogs and restore keyboard focus.
- Open Today tools directly and clarify the suggested focus duration without changing saved preferences.
- Preserve recovery history if replacing a local snapshot fails; verify the replacement before success.
- Reopen a deferred update from Settings and avoid redundant automatic network checks. Build consistently in UTF-8.

## 0.5.5 — 2026-12-30

- Unified hover and keyboard-focus feedback for interactive cards and rows across Today, Explore, Progress and Settings; no layout shift, with reduced-motion and Motion Effects controls respected.
- Settings now initially shows ordinary setup and storage groups expanded; an intentional collapse is remembered for the current browser tab. Reset remains a deliberate action with its original confirmation.
- Unified safe outside-click dismissal for informational dialogs including Get help, Privacy & sources, About, creator details and day history. Clicking inside, dragging, password/restore dialogs and unsaved writing do not trigger light dismissal.

## 0.5.4 — 2026-12-30

- Refined six photographic color themes and responsive theme chooser.
- Improved desktop, tablet and phone layout, footer accessibility and typography.
- New creator dialog with original Blender-rendered sun; source scene supplied separately.

- Refined Today, Explore, navigation, typography and responsive Settings. Reworked local interaction motion without full-page flashes or pressure-based engagement.
- Added a refined footer and a creator card with public Threads and X profiles.
- Repaired visual theme switching across the app; added Iris and Graphite. Themes and environments remain independent.
- Added optional password-protected full backup and restore, using browser-native AES-256-GCM and PBKDF2-SHA256. Existing local data and legacy unencrypted backups remain compatible. Local storage and CSV/JSON exports are not encrypted.
- Verify local recovery points before replacing saved state. Keep the 0.5.3 safe update prompt and offline shell protection.

## 0.5.3 — 2026-12-30

- Show a non-blocking notice when a fully downloaded offline update is ready, with Update now and Later. Check for updates from Settings.
- On explicit approval, activate a waiting worker only when no other SPARK window is open. Reload once; no journal, activity or browser data is erased.
- If offline or an update fails, keep the current valid shell and allow retry.

## 0.5.2 — 2026-12-30

- Unified Today’s practice chooser, retained all existing recommendations, and refined editorial typography, Guided Pause and Explore. Removed the leftover panel outline.
- Added fixed view routes and browser back/forward navigation without private values in URLs. Retained existing timer-stop and offline behavior.
- Redesigned Progress around genuine recorded activity: no invented zero score, neutral Gentle Mode calendar and weekly reflection, clear missing data.
- Distinguished browser saves, recorded exports and newer-save conflicts; prioritized backup and restore, made diagnostics optional, and placed the journal privacy note before saving.
- Replaced app-provided emoji with theme-aware SVG icons throughout static and dynamic UI. User-authored text and legacy saved identifiers are preserved.
- Modernized the responsive footer, improved short landscape and focus behavior, and made Privacy & Sources dismissible via a genuine outside click without discarding exercise notes or dismissing crisis help.
- Clarified regional crisis resources and non-medical intended use with provider sources. No clinical evaluation or legal compliance certification is claimed.

## 0.5.1 — 2026-12-30

- Removed competing whole-page entrance animations and deferred scroll transitions. Navigation now keeps the destination and header visible.
- Desktop uses a full-width header and open web layout, with more compact Today, a dual-column Explore and side-by-side Progress charts. Mobile retains responsive controls with a shorter hero.
- Retained active breathing, focus, tactile feedback, reduced motion, privacy and storage behavior. Added navigation-frame regression checks.
- Offline updates bypass stale HTTP-cached HTML and reject mixed-version shells before activating, keeping the previous valid cache intact.

## 0.5.0 — 2026-12-30

- New Ember editorial visual system: calmer materials, readable typography, more coherent desktop and mobile navigation, and a redesigned welcome screen.
- Today and Explore: new editorial hero, quick-access rail, and a clearer index of existing practices.
- Focus and Breathing Reset: more spacious session layouts, refined timer visuals, and clearer controls.
- Journal, check-in, help, and practice dialogs: more readable, consistent surfaces; existing privacy and support information retained.
- Progress, Settings, suggestions and optional rewards: clearer headings, stats, controls and responsive layouts.
- Design-only release. Existing HTML, JavaScript, storage, backup, service worker source and app assets unchanged. No new integrations or permissions.

## 0.4.9 — 2026-12-30

- Today: optional suggestion based on selected energy and the current-day check-in, with a shortcut to the existing tool. No new tracking or automatic action.
- Breathing reset: steady text, gentle movement, pause/resume/stop, optional short sound cues, and automatic pause when the tab is hidden. Unfinished resets are not saved.
- Journal: clearly separated editor and saved entries, date filter, six-note pagination, and optional seven-day reflection without reading journal text or grading mood.
- Mobile: improved landscape navigation, accessible labels and touch targets. Offline cache scoped to the installation path to avoid removing another installation’s cache.
- Existing primary storage and backup formats remain unchanged. No account, external tracking, or paid service added.

## 0.4.8 — 2026-12-30

- Public version adopts semantic version notation; the earlier V48 release becomes 0.4.8.
- Ember monogram and sage/amber identity across the header, About, onboarding and footer.
- Clearer visual hierarchy and restrained interaction feedback for Today.
- Version-aware static filenames and offline cache; existing browser storage keys, backup format and recovery behavior remain compatible.

Earlier development history is preserved in Git commits.
