# Release history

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
