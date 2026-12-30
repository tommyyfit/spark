# SPARK · V47

![SPARK, a quiet forest lake with the words Take a moment for yourself](assets/share.jpg)

An English-language web app for adults who want a short pause, a manageable next step or a place to write. Start with **Today → Start a 1-minute pause**. You can stop at any point. No account or installation is required.

**SPARK does not diagnose or treat depression or other conditions.** No one monitors entries. If you feel unable to stay safe, call local emergency services now. In the EU call **112**, or **155** for an ambulance in Czechia. For ongoing difficulties, speak with a qualified professional. [Support and evidence](docs/SAFETY.md)

## What is included

- Seven timed mindfulness modes, breathing, grounding and short guided exercises for low energy, worry and self-kindness.
- Optional lake and rain soundscapes generated in the browser. Silence is the default. Opening support pauses the practice.
- Focus sessions, an optional mood check-in, journal editing, activity history and manual backups. The default Gentle Mode hides reward prompts. You can leave a session without entering anything.
- Offline use after the first successful load on a secure origin, subject to browser storage availability.

**Privacy on shared devices** · The app stores saved notes in the browser profile. Recovery copies and exports are unencrypted. Anyone who can access that profile or file may read them. See [data handling and removal](docs/SAFETY.md#data-and-deletion).

## Run locally

Use Python 3.10+ and Node.js 22.13+ for checks. The build uses only Python's standard library. Run from the repository root.

```sh
python3 build.py
node --check out/dist/app.v47.js
node --check out/sw.js
node --test tests/*.test.mjs
python3 -m http.server 3000 --bind 127.0.0.1 --directory out
```

Open [the local app](http://127.0.0.1:3000/). Use a test profile and fictional notes. Close all tabs and reopen after rebuilding to activate a waiting offline update.

For the Chromium integration suite, install Python Playwright in a virtual environment and use an installed Chromium or run `python -m playwright install chromium`. Run `python tests/browser.py` after building. The test starts its own loopback server and applies the response headers from `_headers`. It uses a fresh browser context, isolated downloads and synthetic entries.

## Deploy on Cloudflare Pages

Connect the GitHub repository, select **main**, choose **None** for framework, set the build command to `python3 build.py` and output directory to `out`. Publish only that directory on a dedicated HTTPS origin. Set `SITE_URL` to the canonical origin and `PRIVACY_URL` to your public privacy and contact notice. Review the [launch checklist and social copy in Czech](docs/RELEASE-CS.md) before sharing.

## Architecture and compatibility

The static client in V46 is the basis for this release. The numbered files under `src/js` and `src/css` are concatenated in filename order. Older version numbers in filenames and storage keys are intentional. The generated worker uses a content revision to keep offline releases separate. It caches the public shell and a fixed list of assets.

V47 omits the original Sites/Vinext server, cloud identity and D1 integration. There is no remote restore endpoint. It keeps the local save keys and SPARK_BACKUP v1. Browser data is scoped to the origin and profile. To move, export a full backup on the old site and import it in **Settings → Data & Backup → Manage** on the new one. A journal JSON export alone cannot restore the app. Keep the original file until you verify the restore.

The supplied artwork is included with the project. Publication here does not grant a general redistribution license. Do not post personal notes, recovery files or screenshots containing real data in public issues.
