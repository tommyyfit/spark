"""Synthetic Journal and timed-session browser checks, using a disposable profile.

Build first: python3 build.py
Run: CHROMIUM=/path/to/chromium python3 tests/journal_session_safety_v06.py
"""
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
import shutil
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from browser import Handler, OUT


def check(browser, base, width):
    context = browser.new_context(viewport={"width": width, "height": 820}, reduced_motion="reduce")
    traffic, errors, prompts = [], [], []
    context.on("request", lambda req: traffic.append((req.method, req.url, req.post_data or "")))
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(6000)
    journal = page.locator("#sparkJournal")
    field = journal.locator("#journalText")
    mood = journal.locator("#journalMood")
    notes = journal.locator("#journalList li")
    save = journal.locator("#journalSave")
    discard = journal.locator("#journalDiscard")
    launch = page.locator(".today-journal")
    nav = page.locator(".mobile-nav" if width < 820 else ".desktop-nav.app-nav")
    draft = f"Synthetic-private-draft-{width}"
    intention = f"Synthetic-private-focus-{width}"
    saved = [f"Synthetic-saved-note-{width}-{i}" for i in range(7)]
    old = saved[0]
    decisions = []

    def confirm(dialog):
        prompts.append(dialog.message)
        assert decisions, f"Unexpected dialog: {dialog.message}"
        (dialog.accept if decisions.pop(0) else dialog.dismiss)()

    def do_confirm(control, accepted, wording):
        decisions.append(accepted)
        control.click()
        assert not decisions, f"No confirmation for {wording}"
        assert wording in prompts[-1], prompts[-1]

    def saved_entries():
        return page.evaluate("state.journalEntries || []")

    def assert_tab_only(marker):
        assert page.evaluate("marker => JSON.stringify(Object.entries(sessionStorage)).includes(marker)", marker)
        assert page.evaluate("""async marker => {
          const data = [Object.entries(localStorage)];
          const ready = req => new Promise((ok, no) => {
            req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error);
          });
          for (const {name} of await indexedDB.databases()) {
            if (!name) continue;
            const db=await ready(indexedDB.open(name));
            try {
              for (const store of db.objectStoreNames)
                data.push(await ready(db.transaction(store).objectStore(store).getAll()));
            } finally {db.close();}
          }
          return !JSON.stringify(data).includes(marker);
        }""", marker), "Session-only text unexpectedly written to persistent storage"

    def counts():
        return page.evaluate("""() => [state.focusSessions, state.focusMinutes, state.resetSeconds]""")

    def go(name):
        target = page.locator("#topbar .avatar[data-view=settings]") if name == "settings" and width >= 820 else nav.locator(f"[data-view={name}]")
        target.click()

    try:
        page.on("dialog", confirm)
        page.goto(base)
        expect(launch).to_be_visible()
        launch.press("Enter")
        expect(journal.locator("#sparkJournalTitle")).to_be_focused()
        expect(notes).to_have_count(0)
        field.fill(draft)
        mood.select_option("calm")
        assert_tab_only(draft)
        do_confirm(discard, False, "Clear this draft?")
        expect(field).to_have_value(draft)
        expect(mood).to_have_value("calm")
        page.keyboard.press("Escape")
        expect(journal).not_to_be_visible()
        expect(launch).to_be_focused()
        go("settings")
        page.locator("button[data-theme=ocean]").click()
        page.reload()
        expect(page.locator("body")).to_have_attribute("data-theme", "ocean")
        go("dashboard")
        launch.click()
        expect(field).to_have_value(draft)
        expect(mood).to_have_value("calm")
        assert_tab_only(draft)
        do_confirm(discard, True, "Saved entries will stay")
        expect(field).to_have_value("")
        expect(mood).to_have_value("")
        assert not page.evaluate("marker => JSON.stringify(Object.entries(sessionStorage)).includes(marker)",draft)
        assert saved_entries() == []

        # Create actual saved entries through the visible UI. Only the test clock
        # changes, so last-seven-days and pagination are tested with real notes.
        now=datetime.now(timezone.utc)
        for i, text in enumerate(saved):
            stamp = now - timedelta(days=9) if i == 0 else now - timedelta(minutes=7-i)
            page.clock.set_fixed_time(stamp)
            field.fill(text)
            if i == 6: mood.select_option("okay")
            save.click()
            expect(journal.locator("#journalStatus")).to_contain_text("Entry saved")
            expect(field).to_have_value("")
        page.clock.set_fixed_time(now)
        expect(notes).to_have_count(6)
        assert len(saved_entries()) == 7
        expect(journal.locator("#journalCount")).to_have_text("Showing 6 of 7 notes")
        expect(notes.first.locator('p')).to_have_text(saved[-1])
        journal.locator("#journalRange").select_option("week")
        expect(notes).to_have_count(6)
        expect(journal.locator("#journalMore")).not_to_be_visible()
        expect(journal.locator("#journalCount")).to_have_text("6 notes")
        assert all(old not in text for text in notes.all_text_contents())
        journal.locator("#journalRange").select_option("all")
        journal.locator("#journalMore").click()
        expect(notes).to_have_count(7)
        expect(notes.last).to_be_focused()
        expect(notes.last.locator('p')).to_have_text(old)

        # Switching to an existing saved note asks first if a fresh draft exists.
        field.fill(draft)
        first_edit = notes.first.get_by_role("button", name="Edit entry", exact=False)
        do_confirm(first_edit, False, "Replace the current draft")
        expect(field).to_have_value(draft)
        do_confirm(first_edit, True, "Replace the current draft")
        expect(field).to_have_value(saved[-1])
        expect(mood).to_have_value("okay")
        expect(field).to_be_focused()
        field.fill(draft)
        assert_tab_only(draft)
        # Escape closes but keeps the draft, while explicit Cancel editing does not save it.
        page.keyboard.press("Escape")
        launch.click()
        expect(field).to_have_value(draft)
        expect(save).to_have_text("Save changes")
        journal.locator("#journalCancel").click()
        expect(field).to_have_value("")
        expect(notes.first.locator('p')).to_have_text(saved[-1])
        assert len(saved_entries()) == 7
        page.reload()
        launch.click()
        expect(field).to_have_value("")
        expect(notes.first.locator('p')).to_have_text(saved[-1])
        assert len(saved_entries()) == 7
        deleted = notes.first.get_by_role("button", name="Delete entry", exact=False)
        do_confirm(deleted, False, "Local recovery copies and exports may still contain it")
        assert len(saved_entries()) == 7
        do_confirm(deleted, True, "Local recovery copies and exports may still contain it")
        assert len(saved_entries()) == 6
        expect(journal.locator("#journalStatus")).to_contain_text("Recovery copies and exports may still contain it")
        # Export describes the privacy boundary before creating a file. Cancel first.
        downloads = []
        page.on("download", lambda download: downloads.append(download))
        do_confirm(journal.locator("#journalExport"), False, "unencrypted file")
        assert not downloads
        with page.expect_download() as downloaded:
            do_confirm(journal.locator("#journalExport"), True, "unencrypted file")
        payload=json.loads(downloaded.value.path().read_text())
        assert {entry["text"] for entry in payload["entries"]} == set(saved[:-1])
        assert draft not in json.dumps(payload)
        page.keyboard.press("Escape")
        go("settings")
        page.locator("button[data-theme=forest]").click()
        page.reload()
        expect(page.locator("body")).to_have_attribute("data-theme", "forest")
        go("dashboard")
        launch.click()
        assert len(saved_entries()) == 6
        expect(notes).to_have_count(6)
        expect(notes.first.locator('p')).to_have_text(saved[-2])
        expect(field).to_have_value("")
        journal.locator("#journalClose").click()

        # A separate blank tab sees saved notes but neither a cancelled draft
        # nor optional focus intention. The primary browser profile is disposable.
        baseline=counts()
        page.locator('#view-dashboard .daily-tools [data-view="focus"]').click()
        page.locator("#focusIntention").fill(intention)
        assert_tab_only(intention)
        page.locator(".focus-duration[data-minutes='5']").click()
        page.clock.install(time=now)
        focus = page.locator("#focusTimer")
        page.locator("#startFocus").press("Enter")
        page.clock.run_for(3100)
        expect(focus).to_have_text("04:57")
        page.locator("#startFocus").press("Enter")
        paused=focus.text_content()
        page.clock.run_for(5000)
        expect(focus).to_have_text(paused)
        expect(page.locator("#startFocus")).to_have_attribute("aria-label","Resume focus sprint")
        page.locator("#startFocus").press("Enter")
        page.locator("#topbar [data-support]").click()
        expect(page.locator("#supportDialog")).to_be_visible()
        paused=focus.text_content()
        page.clock.run_for(5000)
        expect(focus).to_have_text(paused)
        page.keyboard.press("Escape")
        page.locator("#startFocus").press("Enter")
        go("dashboard")
        page.clock.run_for(5000)
        page.locator('#view-dashboard .daily-tools [data-view="focus"]').click()
        expect(focus).to_have_text(paused)
        expect(page.locator("#focusIntention")).to_have_value(intention)
        page.locator("#resetFocus").click()
        expect(focus).to_have_text("05:00")
        assert counts()==baseline, "An incomplete focus session was recorded"

        go("dashboard")
        page.locator('#view-dashboard .daily-tools [data-view="reset"]').click()
        page.locator(".duration[data-seconds='30']").click()
        start=page.locator("#startBreathing")
        stop=page.locator("#endBreathing")
        phase=page.locator("#breathPhase")
        counter=page.locator("#breathCount")
        start.press("Enter")
        expect(start).to_have_text("Pause reset")
        page.clock.run_for(3000)
        expect(counter).to_have_text("27s")
        start.press("Enter")
        expect(phase).to_have_text("Paused")
        paused=counter.text_content()
        page.clock.run_for(5000)
        expect(counter).to_have_text(paused)
        expect(start).to_have_text("Resume reset")
        start.press("Enter")
        stop.press("Enter")
        expect(stop).not_to_be_visible()
        expect(phase).to_have_text("Stopped")
        expect(start).to_be_focused()
        expect(counter).to_have_text("30 seconds")
        start.press("Enter")
        page.clock.run_for(1000)
        go("dashboard")
        page.clock.run_for(31000)
        page.locator('#view-dashboard .daily-tools [data-view="reset"]').click()
        expect(start).to_have_text("Start reset")
        expect(counter).to_have_text("30 seconds")
        start.press("Enter")
        page.locator("#topbar [data-support]").click()
        expect(page.locator("#supportDialog")).to_be_visible()
        page.clock.run_for(31000)
        page.keyboard.press("Escape")
        expect(start).to_have_text("Start reset")
        expect(counter).to_have_text("30 seconds")
        assert counts()==baseline, "An interrupted breathing reset was recorded"
        # Explicitly finishing a real 30-second timer updates only its expected counter.
        start.press("Enter")
        page.clock.run_for(31000)
        expect(phase).to_have_text("Complete")
        assert counts() == [baseline[0],baseline[1],baseline[2]+30]
        # With reduced motion all controls and textual breath cues remain usable.
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        go("dashboard")
        other=context.new_page()
        other.goto(base)
        other.locator('.today-journal').click()
        expect(other.locator('#journalText')).to_have_value("")
        expect(other.locator('#journalList li')).to_have_count(6)
        other.locator('#journalClose').click()
        other.locator('#view-dashboard .daily-tools [data-view="focus"]').click()
        expect(other.locator('#focusIntention')).to_have_value("")
        other.close()
        assert_tab_only(intention)
        assert not decisions
        assert all(m=="GET" and urlsplit(u).netloc==urlsplit(base).netloc for m,u,_ in traffic), traffic
        assert not any(marker in str(traffic) for marker in [draft,intention,*saved]), "Private writing was transmitted"
        assert not errors, errors
    finally:
        context.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=OUT)) as srv, sync_playwright() as pw:
        Thread(target=srv.serve_forever, daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
        try:
            for width in (1280,390):
                check(browser,f"http://127.0.0.1:{srv.server_port}",width)
                print(f"PASS {width}px: private tab drafts and focus intention; saved notes, date filters, history, delete/clear/export confirmations; focus and breathing interruption/resume; no unexpected network or page errors.",flush=True)
        finally:
            browser.close()
            srv.shutdown()
