# Guardian backend

Python standard-library HTTP service and SQLite persistence. The server binds to 127.0.0.1 and uses port 8000 by default.

## Modules

| File | Responsibility |
| --- | --- |
| `server.py` | Static resource allowlist, HTTP API, host/origin checks, content validation, rate limits and error responses. |
| `storage.py` | Account registration, salted PBKDF2 password verification, hashed sessions, workspace revisions, watch persistence. |
| `monitor.py` | DNS-over-HTTPS resolution, TXT proof verification, snapshots, scheduled checks, retry and pause. |

## API surface

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/health` | Local health status |
| GET | `/api/preview?domain=example.com` | Domain-format preview |
| GET | `/api/dns?name=example.com&type=A` | Rate-limited DNS query |
| POST | `/api/register` | Registration |
| POST | `/api/login` | Password authentication |
| POST | `/api/logout` | Bearer token |
| POST | `/api/status` | Bearer token |
| PUT | `/api/workspace` | Bearer token; revision-checked update |
| POST | `/api/monitor` | Bearer token; account-owned TXT challenge / monitoring |

## Storage and privacy

Account workspace ciphertext, salted password verifier, session digest and monitoring metadata are in SQLite. The default database is `private/guardian.sqlite3`; override with `GUARDIAN_DB`. `GUARDIAN_PORT` selects the local port. Monitoring metadata is not protected by browser workspace encryption. The server sends authorized public DNS lookups to Cloudflare DNS-over-HTTPS.

The backend is a local service, not production-ready hosting. See [security checklist](../SECURITY.md) for threat boundaries.
