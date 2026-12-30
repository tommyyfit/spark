# SPARK

**Version 0.5.2** · [Release history](CHANGELOG.md).

![SPARK — Take a moment for yourself](assets/share.jpg)

Take a one-minute pause, settle into a focus session or write a private note. SPARK runs in your browser without an account. After the first successful load, you can reopen it offline if your browser retains the site data.

**Today** opens breathing, focus and journal tools in one tap. **Explore** offers short practices for grounding, worry and low energy. **Progress** lets you revisit your check-ins. Sound is optional, and Gentle Mode hides scores and streaks by default.

SPARK is for everyday wellbeing in adults. It does not diagnose or treat illness. Nobody monitors your entries. If you are in immediate danger, call local emergency services (112 in the EU). [Support and research](docs/SAFETY.md)

## Your data

Notes and check-ins stay in your browser profile. Local copies and exported backups are unencrypted. Use a device you trust. [Storage, recovery and deletion](docs/SAFETY.md#data-and-deletion)

Before changing devices, browsers or domains, download a full backup from **Settings**. Restore it under **Data & Backup → Restore & manage** and check your entries before removing the original. A journal export alone cannot restore the app.

## Run locally

Build with Python 3.10+ using the standard library, then open [localhost](http://127.0.0.1:3000/).

```sh
python3 build.py
python3 -m http.server 3000 --bind 127.0.0.1 --directory out
```

Edit the sources in `src/js` and `src/css`. The build joins files in filename order and generates a revision for the offline cache. Close all tabs and reopen after rebuilding to activate a waiting update.

## Verify

Use Node.js 22.13+ and Python Playwright with Chromium installed. Run after building.

```sh
node --check "out/dist/app.v$(cat VERSION).js"
node --check out/sw.js
node --test tests/*.test.mjs
python3 tests/browser.py
python3 tests/mobile_accessibility_v052.py
```

The browser tests use an isolated profile, synthetic notes and the response headers from `_headers`. Keep personal notes and backup files out of public issues.

## Host on Cloudflare Pages

Connect the repository, select `main` and choose **None** for the framework. Build with `python3 build.py` and publish only `out` at the root of a dedicated HTTPS origin. Set `SITE_URL` to that origin for social previews and `PRIVACY_URL` to your public privacy and contact notice. Both values are public.

[Cloudflare Pages setup and rollback guide in Czech](docs/RELEASE-CS.md)
