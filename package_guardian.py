"""Create a self-contained frontend and a clean source archive with Python 3."""
from base64 import b64encode
from pathlib import Path
import re
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
FRONT = ROOT / "frontend"


def asset(name, mime):
    data = b64encode((FRONT / "assets" / name).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def build():
    page = (FRONT / "index.html").read_text(encoding="utf-8")
    css = (FRONT / "guardian.css").read_text(encoding="utf-8")
    licenses = sorted((FRONT / "assets").glob("*-OFL.txt"))
    for path in licenses:
        css += "\n/*\n" + path.read_text(encoding="utf-8") + "\n*/"
    page = page.replace('<link rel="stylesheet" href="guardian.css">', f"<style>{css}</style>")
    pattern = r'<script defer src="([a-z]+\.js)"></script>'
    scripts = re.findall(pattern, page)
    page = re.sub(pattern, "", page)
    media = {"png": "image/png", "ttf": "font/ttf", "wav": "audio/wav"}
    paths = sorted(set(re.findall(r'assets/([\w.-]+\.(?:png|ttf|wav))', page)))
    for name in paths:
        page = page.replace("assets/" + name, asset(name, media[name.rsplit(".", 1)[1]]))
    code = []
    for name in scripts:
        js = (FRONT / name).read_text(encoding="utf-8")
        assert "</script" not in js.lower()
        code.append(f"<script>\n{js}\n</script>")
    page = page.replace("</body>", "\n".join(code) + "\n</body>")
    (ROOT / "Guardian.html").write_text(page, encoding="utf-8")
    files = ["README.md", "SECURITY.md", ".gitignore", "Start Guardian.cmd", "windows/README.md", "windows/PORTABLE.md",
             "docs/README.md", "docs/USER_GUIDE.md", "backend/README.md", "frontend/README.md",
             "frontend/assets/README.md", "tests/README.md", "server.py", "backend/server.py", "backend/storage.py", "backend/monitor.py",
             "tests/test_guardian.py", "tests/vault.cjs", "package_guardian.py",
             "Guardian Desktop.pyw", "Install Guardian Desktop.ps1", "frontend/assets/guardian.ico",
             "frontend/index.html", "frontend/guardian.css", *("frontend/" + name for name in scripts),
             *("frontend/assets/" + name for name in paths), *(path.relative_to(ROOT).as_posix() for path in licenses)]
    archive = ROOT / "Guardian-Studio.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
        for path in files:
            bundle.write(ROOT / path, path)
    with ZipFile(archive) as bundle:
        assert bundle.testzip() is None
    print("Built Guardian.html and Guardian-Studio.zip")


if __name__ == "__main__":
    build()
