"""Launch the local Guardian workspace in an Edge or Chrome app window."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parent
FROZEN = getattr(sys, "frozen", False)
URL = "http://127.0.0.1:8000/"
LOCAL = Path(os.environ["LOCALAPPDATA"])
opener = build_opener(ProxyHandler({}))


def healthy():
    try:
        with opener.open(URL + "api/health", timeout=.5) as response:
            info = json.loads(response.read(2048))
            return info.get("service") == "Guardian" and info.get("version") == 2 and info.get("storage") == "ready"
    except (OSError, ValueError, AttributeError):
        return False


def browser():
    for relative in ("Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"):
        for location in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            if os.environ.get(location):
                candidate = Path(os.environ[location]) / relative
                if candidate.is_file():
                    return candidate
    raise RuntimeError("Install Microsoft Edge or Google Chrome to open Guardian Desktop.")


def start_backend():
    if healthy():
        return
    log_dir = LOCAL / "Guardian" / "Desktop"
    log_dir.mkdir(parents=True, exist_ok=True)
    log = log_dir / "server.log"
    with log.open("ab") as output:
        command = [sys.executable, "--server"] if FROZEN else [sys.executable, str(ROOT / "server.py")]
        child = subprocess.Popen(command, cwd=ROOT,
                                 env={**os.environ, "GUARDIAN_PORT":"8000"},
                                 stdin=subprocess.DEVNULL, stdout=output, stderr=output,
                                 creationflags=subprocess.CREATE_NO_WINDOW)
    for _ in range(65):
        if healthy():
            return
        if child.poll() is not None:
            break
        time.sleep(.12)
    if not healthy():
        raise RuntimeError(f"Guardian could not start on port 8000. Check {log} for details.")


def launch():
    executable = browser()
    start_backend()
    subprocess.Popen([str(executable), "--app=" + URL, "--no-first-run",
                      "--no-default-browser-check",
                      "--user-data-dir=" + str(LOCAL / "Guardian" / "Desktop" / "Profile")])


def packaged_server():
    # The windowed executable has no console; keep diagnostics local.
    from backend.server import main
    directory = LOCAL / "Guardian" / "Desktop"
    directory.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("GUARDIAN_DB", str(directory / "guardian.sqlite3"))
    with (directory / "packaged-server.log").open("a", encoding="utf-8", buffering=1) as log:
        sys.stdout = sys.stderr = log
        main()


if __name__ == "__main__":
    try:
        if FROZEN and "--server" in sys.argv[1:]:
            packaged_server()
        else:
            launch()
    except Exception as error:
        ctypes.windll.user32.MessageBoxW(None, str(error), "Guardian Desktop", 16)
