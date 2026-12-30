"""Build only SPARK's public assets. No dependency installation or server required."""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from html import escape
import os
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


def build(stage):
    (stage / "dist").mkdir()
    for name in ("manifest.webmanifest", "404.html", "_headers", "_redirects"):
        shutil.copyfile(ROOT / name, stage / name)
    (stage / "assets").mkdir()
    for path in (ROOT / "assets").iterdir():
        if path.suffix in {".webp", ".png", ".gif", ".jpg"} and not path.is_symlink():
            shutil.copyfile(path, stage / "assets" / path.name)
    css = re.sub(r"""url\(\s*(["']?)assets/""", r"url(\1../assets/", bundle("css"))
    write_public_text(stage / f"dist/styles.v{VERSION}.css", css)
    write_public_text(stage / f"dist/app.v{VERSION}.js", bundle("js").replace("__SPARK_VERSION__", VERSION))

    html = (ROOT / "index.html").read_text(encoding='utf-8').replace("__SPARK_VERSION__", VERSION)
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
