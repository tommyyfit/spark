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


def bundle(ext):
    files = sorted((ROOT / "src" / ext).glob(f"*.{ext}"))
    return "\n\n".join(f"/* --- {file.name} --- */\n{file.read_text()}" for file in files)


def build(stage):
    (stage / "dist").mkdir()
    for name in ("manifest.webmanifest", "404.html", "_headers", "_redirects"):
        shutil.copyfile(ROOT / name, stage / name)
    (stage / "assets").mkdir()
    for path in (ROOT / "assets").iterdir():
        if path.suffix in {".webp", ".png", ".gif", ".jpg"} and not path.is_symlink():
            shutil.copyfile(path, stage / "assets" / path.name)
    css = re.sub(r"""url\(\s*(["']?)assets/""", r"url(\1../assets/", bundle("css"))
    (stage / "dist/styles.v48.css").write_text(css)
    (stage / "dist/app.v48.js").write_text(bundle("js"))

    html = (ROOT / "index.html").read_text()
    origin = (os.getenv("SITE_URL") or os.getenv("CF_PAGES_URL") or "").rstrip("/")
    if origin:
        if not re.fullmatch(r"https://[a-zA-Z0-9.-]+", origin) or not urlsplit(origin).hostname:
            raise ValueError("SITE_URL must be an HTTPS origin without a path")
        html = html.replace('content="/assets/share.jpg"', f'content="{origin}/assets/share.jpg"')
        html = html.replace('</head>', f'  <meta property="og:url" content="{origin}/">\n</head>')
    notice = os.getenv("PRIVACY_URL")
    if notice:
        url = urlsplit(notice)
        if url.scheme != "https" or not url.hostname or url.username or url.password or any(c.isspace() for c in notice):
            raise ValueError("PRIVACY_URL must be a public HTTPS address")
        html = html.replace("<!-- operator-privacy -->", f'<meta name="operator-privacy" content="{escape(notice)}">')
    (stage / "index.html").write_text(html)
    worker = (ROOT / "sw.js").read_text()
    revision = sha256(worker.encode())
    for path in sorted(stage.rglob("*")):
        if path.is_file():
            revision.update(path.relative_to(stage).as_posix().encode())
            revision.update(path.read_bytes())
    (stage / "sw.js").write_text(worker.replace("__REVISION__", revision.hexdigest()[:16]))
    print("SPARK V48 ·", revision.hexdigest()[:16], "→", OUT)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as temp:
        stage = Path(temp)
        build(stage)
        if OUT.exists():
            if not (OUT / "sw.js").is_file() or "spark-static-" not in (OUT / "sw.js").read_text():
                raise RuntimeError("out/ is not a SPARK build directory")
            shutil.rmtree(OUT)
        stage.rename(OUT)
