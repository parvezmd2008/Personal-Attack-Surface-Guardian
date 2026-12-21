import json
import os
import re
import sqlite3
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

from .monitor import Monitor
from .storage import Problem, Store


PROJECT = Path(__file__).resolve().parent.parent
PAGES = {
    "/": ("frontend/index.html", "text/html; charset=utf-8"),
    "/domain.js": ("frontend/domain.js", "text/javascript; charset=utf-8"),
    "/guardian.css": ("frontend/guardian.css", "text/css; charset=utf-8"),
    "/dashboard.js": ("frontend/dashboard.js", "text/javascript; charset=utf-8"),
    "/ambience.js": ("frontend/ambience.js", "text/javascript; charset=utf-8"),
    "/studio.js": ("frontend/studio.js", "text/javascript; charset=utf-8"),
    "/nova.js": ("frontend/nova.js", "text/javascript; charset=utf-8"),
    "/vault.js": ("frontend/vault.js", "text/javascript; charset=utf-8"),
    "/assets/nova.png": ("frontend/assets/nova.png", "image/png"),
    "/assets/Guardian-Walkthrough.wav": ("frontend/assets/Guardian-Walkthrough.wav", "audio/wav"),
}
for name in ("Anton-Regular.ttf", "BricolageGrotesque.ttf", "InstrumentSerif-Italic.ttf",
             "chrome-domain.png", "chrome-activity.png", "chrome-tasks.png", "chrome-nova.png"):
    PAGES[f"/assets/{name}"] = (f"frontend/assets/{name}", "font/ttf" if name.endswith(".ttf") else "image/png")

LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
DNS_TYPES = {"A", "AAAA", "MX", "NS", "TXT"}
DNS_ENDPOINT = "https://cloudflare-dns.com/dns-query"
SESSION_TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")


def is_domain_name(domain):
    labels = domain.split(".")
    return (
        len(domain) <= 253
        and len(labels) >= 2
        and all(LABEL.fullmatch(label) for label in labels)
        and any(letter.isalpha() for letter in labels[-1])
    )


def lookup(name, record_type):
    query = urlencode({"name": name, "type": record_type})
    request = Request(DNS_ENDPOINT + "?" + query,
                      headers={"Accept": "application/dns-json", "User-Agent": "Guardian/2.0"})
    try:
        with urlopen(request, timeout=6) as response:
            payload = response.read(65537)
        if len(payload) > 65536:
            raise ValueError()
        answer = json.loads(payload)
        if not isinstance(answer, dict) or type(answer.get("Status")) is not int:
            raise ValueError()
        return answer
    except (HTTPError, URLError, OSError, ValueError, RecursionError):
        raise Problem(502, "DNS lookup unavailable.")


class GuardianServer(ThreadingHTTPServer):
    def __init__(self, path, port=8000, resolver=lookup):
        self.store = Store(path)
        self.monitor = Monitor(self.store, resolver)
        self.limits = {}
        self.lock = threading.Lock()
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(("127.0.0.1", port), GuardianHandler)

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            try:
                request.settimeout(0.2)
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\nConnection: close\r\n"
                                b"Cache-Control: no-store\r\nRetry-After: 5\r\nContent-Length: 0\r\n\r\n")
            except OSError:
                pass
            finally:
                self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def limit(self, name, maximum):
        with self.lock:
            now = time.monotonic()
            hits = self.limits.setdefault(name, deque())
            while hits and hits[0] <= now - 60:
                hits.popleft()
            if len(hits) >= maximum:
                raise Problem(429, "Too many requests. Try again in a minute.")
            hits.append(now)


class GuardianHandler(BaseHTTPRequestHandler):
    timeout = 15
    server_version = "Guardian"
    sys_version = ""

    def log_request(self, code="-", size="-"):
        # Never log request bodies, domain query strings or session credentials.
        pass

    def log_error(self, format, *args):
        # Parsing errors can contain untrusted header values or request URLs.
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                         "img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; "
                         "object-src 'none'; base-uri 'none'; form-action 'self'")
        super().end_headers()

    def json(self, status, obj):
        self.reply(status, "application/json; charset=utf-8", json.dumps(obj).encode())

    def dispatch(self):
        try:
            if any(len(self.headers.get_all(name, [])) > 1 for name in
                   ("Host", "Origin", "Authorization", "Content-Length", "Content-Type", "Sec-Fetch-Site")):
                raise Problem(400, "Ambiguous request headers.")
            host = self.headers.get("Host", "")
            port = self.server.server_port
            if host not in (f"localhost:{port}", f"127.0.0.1:{port}"):
                raise Problem(403, "Use the local Guardian address.")
            if self.headers.get("Origin", "http://" + host) != "http://" + host:
                raise Problem(403, "Invalid request origin.")
            if (self.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site")
                    and (self.command, self.path) != ("GET", "/")):
                raise Problem(403, "Open Guardian directly.")
            if self.command == "GET":
                return self.read_resource()
            if self.headers.get_content_type() != "application/json" or "Transfer-Encoding" in self.headers:
                raise Problem(415, "Send JSON.")
            raw_length = self.headers.get("Content-Length", "")
            if not re.fullmatch(r"[0-9]{1,8}", raw_length):
                raise Problem(400, "Invalid content length.")
            length = int(raw_length)
            if not 0 < length <= 4300000:
                raise Problem(413, "Invalid request size. Workspace limit is 3 MiB.")
            body = self.rfile.read(length)
            if len(body) != length:
                raise Problem(400, "Incomplete request body.")
            data = json.loads(body.decode("utf-8"))
            if not isinstance(data, dict):
                raise Problem(400, "Send a JSON object.")
            self.json(200, self.api(data))
        except Problem as exc:
            self.json(exc.status, {"error": str(exc)})
        except (ValueError, RecursionError, OverflowError):
            self.json(400, {"error": "Invalid request."})
        except sqlite3.Error:
            self.json(503, {"error": "Storage unavailable. Retry shortly."})
        except OSError:
            self.close_connection = True

    do_GET = do_POST = do_PUT = dispatch

    def api(self, data):
        store = self.server.store
        route = self.command, self.path
        if route in (("POST", "/api/register"), ("POST", "/api/login")):
            self.server.limit("auth", 15)
            return store.authenticate(data, self.path == "/api/register")
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer ") or not SESSION_TOKEN.fullmatch(auth[7:]):
            raise Problem(401, "Sign in first.")
        token = auth[7:]
        owner = store.owner(token)
        if route == ("POST", "/api/logout"):
            store.logout(token)
            return {"locked": True}
        if route == ("PUT", "/api/workspace"):
            return store.save(owner, data)
        if route == ("POST", "/api/status"):
            return store.status(owner)
        if route == ("POST", "/api/monitor"):
            domain, action = data.get("domain"), data.get("action")
            if not isinstance(domain, str) or len(domain) > 243 or not is_domain_name(domain):
                raise Problem(400, "Invalid domain.")
            if action not in ("challenge", "verify", "start", "pause", "check"):
                raise Problem(400, "Unknown monitoring action.")
            if action == "challenge":
                store.challenge(owner, domain, data.get("revision"))
            else:
                if action != "pause":
                    self.server.limit("checks", 30)
                self.server.monitor.update(owner, domain, action, revision=data.get("revision"))
            return store.status(owner)
        raise Problem(404, "Endpoint unavailable.")

    def read_resource(self):
        url = urlsplit(self.path)
        if url.path == "/api/health":
            with self.server.store.db() as db:
                db.execute("SELECT 1 FROM accounts LIMIT 1")
            return self.json(200, {"service": "Guardian", "version": 2, "storage": "ready"})
        if url.path == "/api/preview":
            domain = parse_qs(url.query).get("domain", [""])[0].strip().lower()
            if is_domain_name(domain):
                status = 200
                message = f"{domain} - ownership has not been verified."
            else:
                status = 400
                message = "Enter a domain such as example.com."
            data = json.dumps({"message": message}).encode()
            self.reply(status, "application/json", data)
        elif url.path == "/api/dns":
            parameters = parse_qs(url.query)
            name = parameters.get("name", [""])[0].strip().lower()
            record_type = parameters.get("type", [""])[0].upper()
            valid_name = len(name) <= 253 and (
                is_domain_name(name) or (
                    name.startswith("_guardian.") and is_domain_name(name[len("_guardian."):])
                )
            )
            if not valid_name or record_type not in DNS_TYPES:
                return self.reply(400, "application/json", b'{"error":"Invalid DNS query."}')
            self.server.limit("dns", 120)
            self.json(200, self.server.monitor.lookup(name, record_type))
        elif url.path in PAGES:
            name, content_type = PAGES[url.path]
            path = PROJECT / name
            if content_type == "audio/wav":
                return self.serve_audio(path)
            self.reply(200, content_type, path.read_bytes())
        else:
            self.send_error(404)

    def serve_audio(self, path):
        size = path.stat().st_size
        start, end = 0, size - 1
        requested = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", self.headers.get("Range", ""))
        if requested and any(requested.groups()):
            first, last = requested.groups()
            if first:
                start = int(first)
                if last:
                    end = min(end, int(last))
            else:
                start = max(0, size - int(last))
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        else:
            self.send_response(200)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        with path.open("rb") as recording:
            recording.seek(start)
            self.wfile.write(recording.read(end - start + 1))

    def reply(self, status, content_type, data):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    folder = PROJECT / "private"
    path = os.environ.get("GUARDIAN_DB") or folder / "guardian.sqlite3"
    port = int(os.environ.get("GUARDIAN_PORT", 8000))
    with GuardianServer(path, port) as server:
        stop = threading.Event()
        worker = threading.Thread(target=server.monitor.run, args=(stop,), daemon=True)
        worker.start()
        print(f"Open http://127.0.0.1:{server.server_port} in your browser.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            stop.set()
            worker.join(2)


if __name__ == "__main__":
    main()
