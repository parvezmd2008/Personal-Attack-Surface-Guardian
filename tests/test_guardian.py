import base64
import http.client
import json
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import threading
import unittest

from backend.server import GuardianServer, PAGES
from backend.storage import Problem


def sealed(salt=None):
    def random(size):
        return base64.b64encode(secrets.token_bytes(size)).decode()
    return {"v": 1, "salt": salt or random(16), "iv": random(12), "value": random(60)}


class GuardianTests(unittest.TestCase):
    domain = "project.example"

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "test.sqlite3"
        self.txt = ""
        self.fail = False
        self.calls = []
        self.server = GuardianServer(self.path, 0, self.resolve)
        self.thread = threading.Thread(target=self.server.serve_forever, args=(.05,))
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join)
        self.addCleanup(self.server.shutdown)
        self.secret = secrets.token_urlsafe(20)

    def resolve(self, name, kind):
        self.calls.append((name, kind))
        if self.fail:
            raise Problem(502, "Offline")
        if kind == "TXT":
            return {"Status": 0, "Answer": [{"type":16,"name":name+".","data":f'"{self.txt}"'}]}
        if kind == "A":
            return {"Status":0, "Answer":[{"type":1,"name":name+".","data":"192.0.2.1"}]}
        return {"Status":0}

    def request(self, path, body=None, token=None, status=200, method=None, headers=None):
        h = {"Content-Type":"application/json", **(headers or {})}
        if token:
            h["Authorization"] = "Bearer " + token
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=10)
        try:
            conn.request(method or ("GET" if body is None else "POST"), path,
                         None if body is None else json.dumps(body), h)
            response = conn.getresponse()
            out = response.read()
            self.assertEqual(response.status, status, (path, out[:200]))
            return json.loads(out) if "application/json" in response.getheader("Content-Type","") else out
        finally:
            conn.close()

    def register(self, email="a@example.com", status=200):
        return self.request("/api/register", {"email":email,"password":self.secret,"vault":sealed()},status=status)

    def test_routes_and_validation(self):
        self.assertEqual(self.request("/api/health")["storage"],"ready")
        for path in PAGES:
            self.assertTrue(self.request(path))
        self.request("/api/preview?domain=project.example")
        self.request("/api/preview?domain=hello",status=400)
        self.request("/api/dns?name=project.example&type=BAD",status=400)
        self.assertFalse(self.calls)
        self.request("/api/status",{},status=401)
        self.request("/api/register",{},status=403,headers={"Origin":"https://elsewhere.example"})
        self.request("/api/register",{},status=403,headers={"Host":"unrelated.example"})
        self.request("/api/register",{},status=415,headers={"Content-Type":"text/plain"})
        self.request("/api/register",{"email":"a@example.com","password":"short"},status=400)
        self.request("/api/register",{"email":"a@example.com","password":self.secret,"vault":{}},status=400)
        self.request("/guardian.sqlite3",status=404)
        self.assertEqual(len(self.request("/assets/Guardian-Walkthrough.wav",status=206,
                                          headers={"Range":"bytes=0-9"})),10)

    def test_accounts_and_revision_conflicts(self):
        a = self.register()
        self.register("A@example.com",409)
        b = self.register("b@example.com")
        self.request("/api/login",{"email":"a@example.com","password":self.secret+"x"},status=401)
        update = {"revision":1,"vault":sealed(a["vault"]["salt"])}
        self.request("/api/workspace",update,a["token"],method="PUT")
        self.request("/api/workspace",update,a["token"],409,"PUT")
        self.assertEqual(self.request("/api/status",{},b["token"])["revision"],1)
        self.request("/api/logout",{},a["token"])
        self.request("/api/status",{},a["token"],401)
        saved = self.request("/api/login",{"email":"a@example.com","password":self.secret})
        self.assertEqual(saved["vault"],update["vault"])
        with self.server.store.db(True) as db:
            db.execute("UPDATE sessions SET expires=0")
        self.request("/api/status",{},saved["token"],401)
        self.assertNotIn(self.secret.encode(),self.path.read_bytes())

    def test_monitor_lifecycle(self):
        user = self.register()
        token = user["token"]
        def action(name, status=200):
            data = {"action":name, "domain":self.domain, "revision":1}
            return self.request("/api/monitor", data, token, status).get("watches",{}).get(self.domain)
        challenge = action("challenge")["token"]
        self.assertFalse(action("verify")["verified"])
        action("start",409)
        action("check",409)
        self.assertTrue(all(k=="TXT" for _,k in self.calls))
        self.txt = challenge
        self.assertTrue(action("verify")["verified"])
        self.assertTrue(action("start")["monitor"])
        worker = self.server.monitor
        self.assertTrue(worker.run_one())
        self.assertFalse(worker.run_one())
        self.assertFalse(self.request("/api/status",{},self.register("b@example.com")["token"])["watches"])
        for _ in range(11):
            item = action("check")
        self.assertEqual(len(item["history"]),10)
        self.assertEqual(item["history"][0]["records"],["project.example. A 192.0.2.1"])
        self.assertFalse(action("pause")["monitor"])
        action("start")
        self.fail = True
        worker.run_one()
        previous = self.request("/api/status",{},token)["watches"][self.domain]
        self.assertTrue(previous["error"])
        self.assertEqual(previous["history"],item["history"])
        self.fail = False
        self.txt = "removed"
        self.assertFalse(action("check")["monitor"])
        self.request("/api/workspace",{"vault":sealed(user["vault"]["salt"]),"revision":1,
                                      "remove":self.domain},token,method="PUT")
        self.assertFalse(self.request("/api/status",{},token)["watches"])
        action("challenge",409)

    def test_throttle(self):
        for i in range(16):
            self.request("/api/login",{},status=429 if i==15 else 400)

    def test_release_security(self):
        account = self.register()
        token = account["token"]
        other = self.register("another@example.com")
        self.request("/api/login", {"email":"'/**/OR/**/1=1--@example.com", "password":self.secret},status=401)
        self.request("/api/status",{},"a"*43,status=401)
        self.request("/api/status",{},token+"x",status=401)
        self.request("/api/status",{},token,status=403,headers={"Sec-Fetch-Site":"cross-site"})
        self.request("/",{},status=403,headers={"Sec-Fetch-Site":"cross-site"})
        self.request("/api/admin",{},token,status=404)
        self.request("/private/guardian.sqlite3",status=404)
        self.request("/.env",status=404)
        self.request("/backend/storage.py",status=404)
        data = {"domain":self.domain,"action":"challenge","revision":1}
        self.request("/api/monitor",data,token)
        self.request("/api/monitor",{**data,"action":"verify"},other["token"],status=404)
        self.request("/api/monitor",{**data,"action":"verify","revision":0},token,status=409)
        bad = sealed(account["vault"]["salt"])
        bad["v"] = True
        self.request("/api/workspace",{"revision":1,"vault":bad},token,400,"PUT")
        with self.server.store.db() as db:
            row = db.execute("SELECT salt,verifier FROM accounts WHERE email=?",("a@example.com",)).fetchone()
            self.assertEqual(len(row["salt"]),16)
            self.assertEqual(len(row["verifier"]),32)
            self.assertNotEqual(row["salt"],db.execute("SELECT salt FROM accounts WHERE email=?",("another@example.com",)).fetchone()[0])
            self.assertTrue(all(len(r[0])==32 for r in db.execute("SELECT hash FROM sessions")))
        for p in self.path.parent.glob("test.sqlite3*"):
            self.assertNotIn(token.encode(),p.read_bytes())
            self.assertNotIn(self.secret.encode(),p.read_bytes())
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            conn.request("GET","/")
            result = conn.getresponse()
            self.assertEqual(result.getheader("Cache-Control"),"no-store")
            self.assertEqual(result.getheader("X-Content-Type-Options"),"nosniff")
            self.assertEqual(result.getheader("X-Frame-Options"),"DENY")
            self.assertIn("frame-ancestors 'none'",result.getheader("Content-Security-Policy"))
            result.read()
        finally:
            conn.close()

    def test_http_framing(self):
        prefix = f"POST /api/login HTTP/1.1\r\nHost: 127.0.0.1:{self.server.server_port}\r\nContent-Type: application/json\r\n"
        for headers, body, status in (
            ("Content-Length: 2\r\nContent-Length: 3", "{}", 400),
            ("Content-Length: +2", "{}", 400),
            ("Content-Length: 99", "{}", 400),
            ("Content-Length: 4300001", "", 413),
            ("Content-Length: 2\r\nTransfer-Encoding: chunked", "{}", 415),
            ("Content-Length: 2\r\nHost: 127.0.0.1", "{}", 400),
        ):
            with self.subTest(headers=headers), socket.create_connection(("127.0.0.1",self.server.server_port),timeout=5) as client:
                client.sendall((prefix+headers+"\r\n\r\n"+body).encode())
                client.shutdown(socket.SHUT_WR)
                response = client.makefile("rb")
                self.assertEqual(int(response.readline().split()[1]),status)
                response.close()

    @unittest.skipUnless(shutil.which("node"), "Node is optional")
    def test_frontend_contract(self):
        subprocess.run(["node",str(Path(__file__).with_name("vault.cjs")),str(self.server.server_port)],
                       check=True,timeout=40)
        self.assertNotIn(b"secret reminder",self.path.read_bytes())


if __name__ == "__main__":
    unittest.main()
