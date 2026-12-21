"""Opt-in local acceptance run. Creates a new disposable server account and PNG evidence."""
import base64
import json
import os
import secrets
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

import websocket

root = Path(__file__).resolve().parents[1]
out = root / "proof"
out.mkdir(exist_ok=True)
email = f"qa-{secrets.token_hex(5)}@example.test"
password = secrets.token_urlsafe(24)
profile = tempfile.mkdtemp(prefix="guardian-qa-",dir=root/"private")
chrome = Path(os.environ["ProgramFiles"]) / "Google/Chrome/Application/chrome.exe"
proc = subprocess.Popen([str(chrome), "--headless=new", "--remote-debugging-port=0",
                        "--no-first-run", "--disable-extensions", "--disable-gpu",
                        "--user-data-dir="+profile, "http://127.0.0.1:8000/"],
                        stdout=subprocess.DEVNULL)
try:
    portfile = Path(profile) / "DevToolsActivePort"
    for _ in range(120):
        if portfile.exists() and portfile.stat().st_size: break
        time.sleep(.1)
    port = portfile.read_text().splitlines()[0]
    pages = json.load(urlopen(f"http://localhost:{port}/json/list"))
    ws = websocket.create_connection(next(p["webSocketDebuggerUrl"] for p in pages if p["type"]=="page"),
                                     suppress_origin=True, timeout=15)
    seq = 0
    def send(method, **params):
        global seq
        seq += 1
        ws.send(json.dumps(dict(id=seq, method=method, params=params)))
        while True:
            msg=json.loads(ws.recv())
            if msg.get("id")==seq:
                if "error" in msg: raise RuntimeError(msg["error"])
                return msg["result"]
    def js(expr):
        r=send("Runtime.evaluate",expression=expr,returnByValue=True,awaitPromise=True)
        if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"]["text"])
        return r["result"].get("value")
    def wait(expr):
        for _ in range(120):
            if js(expr): return
            time.sleep(.1)
        raise RuntimeError("Timed out: "+expr)
    def click(selector):
        js(f"document.querySelector({json.dumps(selector)}).click()")
    def fill(selector,value):
        js(f"document.querySelector({json.dumps(selector)}).value={json.dumps(value)}")
    def capture(name):
        js("scrollTo(0,0)")
        time.sleep(.7)
        image=send("Page.captureScreenshot",format="png")
        (out/name).write_bytes(base64.b64decode(image["data"]))
    send("Emulation.setDeviceMetricsOverride",width=1440,height=1000,deviceScaleFactor=1,mobile=False)
    send("Emulation.setEmulatedMedia",features=[{"name":"prefers-reduced-motion","value":"reduce"}])
    wait("document.readyState==='complete' && typeof vault!=='undefined'")
    click("#account"); click("#auth-toggle")
    fill("#display-name","Guardian QA"); fill("#email",email)
    fill("#password",password); fill("#password-again",password); click("#submit-auth")
    wait("vault.remote && !document.querySelector('#auth').open")
    click("#dashboard [data-add]"); fill("#domain","portfolio.example"); click("#save")
    wait("vault.list().includes('portfolio.example') && !document.querySelector('#add-dialog').open")
    click("#domains details summary")
    js("[...document.querySelectorAll('#inventory button')].find(b=>b.textContent==='Generate TXT record').click()")
    wait("!!vault.domain('portfolio.example').token && !vault.busy")
    click('nav a[href="#tasks"]')
    for title,stage,priority in [('Publish the ownership TXT record','1','High'),('Review the first DNS baseline','0','Normal')]:
        click("#tasks [data-new]"); fill("#task-title",title);fill("#task-domain","portfolio.example")
        fill("#task-stage",stage);fill("#priority",priority);click("#task-form .primary")
        wait("!document.querySelector('#task-editor').open")
    click("#account");click("#logout");wait("!vault.signedIn && vault.tasks().length===0")
    send("Page.reload",ignoreCache=True)
    wait("document.readyState==='complete' && typeof vault!=='undefined' && !vault.signedIn")
    click("#account");fill("#email",email);fill("#password",password);click("#submit-auth")
    wait("vault.remote && !document.querySelector('#auth').open && vault.tasks().length===2")
    assert js("vault.tasks().every(t=>t.domain==='portfolio.example') && !!vault.domain('portfolio.example').token")
    capture("Guardian-dashboard.png")
    click('nav a[href="#domains"]');capture("Guardian-domains.png")
    click('nav a[href="#tasks"]');capture("Guardian-tasks.png")
    click("#account");capture("Guardian-account.png");click("#logout")
    print("PASS",email,"1 domain, 1 TXT challenge, 2 linked tasks restored after fresh login.")
finally:
    proc.terminate()
    proc.wait(timeout=15)
