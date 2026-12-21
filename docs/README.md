# Source reference

This directory explains the project by individual file, rather than duplicating the project landing page.

| File | Specific responsibility |
| --- | --- |
| [server.py](../server.py) | Entry point that starts the Python local HTTP server. |
| [Guardian Desktop.pyw](../Guardian%20Desktop.pyw) | Starts the server if necessary and opens Chrome or Edge in app mode. |
| [Start Guardian.cmd](../Start%20Guardian.cmd) | Windows double-click entry for Python installations. |
| [Install Guardian Desktop.ps1](../Install%20Guardian%20Desktop.ps1) | Creates an optional Windows shortcut. |
| [package_guardian.py](../package_guardian.py) | Builds standalone demo HTML and a clean distributable source ZIP. |
| [backend/server.py](../backend/server.py) | HTTP routing, input validation, security headers and request limits. |
| [backend/storage.py](../backend/storage.py) | SQLite accounts, session digests, encrypted envelopes and watch records. |
| [backend/monitor.py](../backend/monitor.py) | TXT proof verification, DNS snapshots, scheduling and retry logic. |
| [frontend/index.html](../frontend/index.html) | View structure and app dialogs. |
| [frontend/guardian.css](../frontend/guardian.css) | Responsive presentation, typography, visual hierarchy and transitions. |
| [frontend/studio.js](../frontend/studio.js) | Tour, motion, sound and onboarding. |
| [frontend/ambience.js](../frontend/ambience.js) | Wave and newsprint effects; motion preference handling. |
| [frontend/dashboard.js](../frontend/dashboard.js) | Tasks, reports, dashboard and shortcuts. |
| [frontend/domain.js](../frontend/domain.js) | Domain inventory, verification and DNS history interaction. |
| [frontend/vault.js](../frontend/vault.js) | Browser-side workspace encryption and authenticated API communication. |
| [frontend/nova.js](../frontend/nova.js) | Local assistant, supported on-device model and task drafts. |
| [tests/test_guardian.py](../tests/test_guardian.py) | Python integration and release-security tests. |
| [tests/vault.cjs](../tests/vault.cjs) | JavaScript encryption and server contract test. |
| [tests/desktop_proof.py](../tests/desktop_proof.py) | Separate desktop demonstration/proof utility. |

See [User guide](USER_GUIDE.md) for functionality and [Security](../SECURITY.md) for limitations.
