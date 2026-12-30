"""Build only SPARK's public assets. No dependency installation or server required."""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from html import escape
from datetime import date
import os
import json
from base64 import b64encode
import re
import shutil

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
VERSION = (ROOT / "VERSION").read_text(encoding='utf-8').strip()
if not re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", VERSION):
    raise ValueError("VERSION must be a semantic version")


def write_public_text(path, text):
    # Fixed encoding and LF output keep artifact bytes independent of the build host.
    path.write_bytes(text.encode("utf-8"))


def bundle(ext):
    files = sorted((ROOT / "src" / ext).glob(f"*.{ext}"))
    return "\n\n".join(f"/* --- {file.name} --- */\n{file.read_text(encoding='utf-8')}" for file in files)


def render_release_history(changelog, current_version):
    """Render the canonical public notes as escaped, offline-safe HTML."""
    releases = []
    for line in changelog.splitlines():
        heading = re.fullmatch(r"## (\d+\.\d+\.\d+) — (\d{4}-\d{2}-\d{2})", line)
        if heading:
            version, date_text = heading.groups()
            date.fromisoformat(date_text)
            releases.append((version, date_text, []))
        elif line.startswith("## "):
            raise ValueError(f"Invalid release heading: {line}")
        elif line.startswith("- ") and releases:
            releases[-1][2].append(line[2:])
    versions = [tuple(map(int, item[0].split("."))) for item in releases]
    if not releases or releases[0][0] != current_version:
        raise ValueError("Top CHANGELOG release must match VERSION")
    if len(set(versions)) != len(versions) or versions != sorted(versions, reverse=True):
        raise ValueError("Release history must be unique and newest first")
    if any(not entry[2] for entry in releases):
        raise ValueError("Every release needs an update note")
    rendered = []
    for index, (version, date_text, notes) in enumerate(releases):
        items = "".join(f"<li>{escape(note)}</li>" for note in notes)
        heading = f'<span class="spark-release-version">v{escape(version)}</span><time datetime="{date_text}">{date_text}</time>'
        if index == 0:
            rendered.append(f'<section class="spark-release-current" aria-label="Current release"><div class="spark-release-row">{heading}<span class="spark-release-badge">Current version</span></div><ul>{items}</ul></section>')
        else:
            rendered.append(f'<details class="spark-release-past"><summary>{heading}</summary><ul>{items}</ul></details>')
    return "\n".join(rendered)


def apply_document_policy(html, headers):
    """Also deliver supported safeguards on static hosts that ignore _headers."""
    sections = headers.splitlines()
    if not sections or sections[0].strip() != "/*":
        raise ValueError("Expected the global header policy")
    # Read only the first (global) route. Never inherit route-specific exceptions.
    values = {}
    for line in sections[1:]:
        if not line.strip():
            continue
        if not line[0].isspace():
            break
        name, _, value = line.strip().partition(":")
        if name.lower() in {"content-security-policy", "referrer-policy"}:
            if name.lower() in values or not value.strip():
                raise ValueError("Ambiguous global privacy policy")
            values[name.lower()] = value.strip()
    csp = values["content-security-policy"]
    policy = "; ".join(d.strip() for d in csp.split(";") if d.strip()
                       and d.split()[0].lower() not in {"frame-ancestors", "report-uri", "sandbox"})
    referrer = values["referrer-policy"]
    marker = "<!-- spark-document-policy -->"
    if not policy or referrer != "no-referrer" or html.count(marker) != 1:
        raise ValueError("Missing or unexpected document privacy policy")
    tags = ('<meta http-equiv="Content-Security-Policy" content="' + escape(policy) + '" />'
            + '\n  <meta name="referrer" content="' + escape(referrer) + '" />')
    return html.replace(marker, tags)


def build(stage):
    (stage / "dist").mkdir()
    for name in ("manifest.webmanifest", "_headers", "_redirects"):
        shutil.copyfile(ROOT / name, stage / name)
    headers = (stage / "_headers").read_text(encoding="utf-8")
    write_public_text(stage / "404.html", apply_document_policy(
        (ROOT / "404.html").read_text(encoding="utf-8"), headers))
    (stage / "assets").mkdir()
    for path in (ROOT / "assets").iterdir():
        if path.suffix in {".webp", ".png", ".gif", ".jpg"} and not path.is_symlink():
            shutil.copyfile(path, stage / "assets" / path.name)
    css = re.sub(r"""url\(\s*(["']?)assets/""", r"url(\1../assets/", bundle("css"))
    write_public_text(stage / f"dist/styles.v{VERSION}.css", css)
    write_public_text(stage / f"dist/app.v{VERSION}.js", bundle("js").replace("__SPARK_VERSION__", VERSION))

    html = (ROOT / "index.html").read_text(encoding='utf-8').replace("__SPARK_VERSION__", VERSION)
    html = apply_document_policy(html, headers)
    marker = "<!-- spark-release-history -->"
    if html.count(marker) != 1:
        raise ValueError("Expected one release history marker")
    html = html.replace(marker, render_release_history(
        (ROOT / "CHANGELOG.md").read_text(encoding="utf-8"), VERSION))
    site_url = (os.getenv("SITE_URL") or os.getenv("CF_PAGES_URL") or "").rstrip("/")
    if site_url:
        if not re.fullmatch(r"https://[a-zA-Z0-9.-]+(?:/[a-zA-Z0-9_-]+)*", site_url) or not urlsplit(site_url).hostname:
            raise ValueError("SITE_URL must be an HTTPS address with an optional safe base path")
        html = html.replace('content="/assets/share.jpg"', f'content="{site_url}/assets/share.jpg"')
        html = html.replace('</head>', f'  <meta property="og:url" content="{site_url}/">\n</head>')
        base_path = urlsplit(site_url).path.rstrip("/") + "/"
        not_found = stage / "404.html"
        write_public_text(not_found, not_found.read_text(encoding='utf-8').replace('href="/"', f'href="{base_path}"'))
    notice = os.getenv("PRIVACY_URL")
    if notice:
        url = urlsplit(notice)
        if url.scheme != "https" or not url.hostname or url.username or url.password or any(c.isspace() for c in notice):
            raise ValueError("PRIVACY_URL must be a public HTTPS address")
        html = html.replace("<!-- operator-privacy -->", f'<meta name="operator-privacy" content="{escape(notice)}">')
    write_public_text(stage / "index.html", html)
    worker = (ROOT / "sw.js").read_text(encoding='utf-8').replace("__SPARK_VERSION__", VERSION)
    # Only public images enter this table. The worker's explicit allowlist
    # determines which ones can be reused; no HTML/JS/manifest or user data.
    image_hashes = {
        'assets/' + p.name: 'sha256-' + b64encode(sha256(p.read_bytes()).digest()).decode('ascii')
        for p in sorted((stage / 'assets').iterdir()) if p.is_file()
    }
    marker = '/* spark:release-image-hashes */ {}'
    if worker.count(marker) != 1:
        raise ValueError('Expected one release image integrity marker')
    worker = worker.replace(marker, json.dumps(image_hashes, separators=(',', ':')))
    revision = sha256(worker.encode())
    for path in sorted(stage.rglob("*")):
        if path.is_file():
            revision.update(path.relative_to(stage).as_posix().encode())
            revision.update(path.read_bytes())
    write_public_text(stage / "sw.js", worker.replace("__REVISION__", revision.hexdigest()[:16]))
    print(f"SPARK v{VERSION}", revision.hexdigest()[:16], "->", OUT)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as temp:
        stage = Path(temp)
        build(stage)
        if OUT.exists():
            worker = OUT / "sw.js"
            if not worker.is_file() or not (OUT / "index.html").is_file() or not any(marker in worker.read_text(encoding='utf-8') for marker in ("const CACHE_PREFIX = 'spark-static-';", "const CACHE_PREFIX = 'spark-shell:'")):
                raise RuntimeError("out/ is not a SPARK build directory")
            shutil.rmtree(OUT)
        stage.rename(OUT)
