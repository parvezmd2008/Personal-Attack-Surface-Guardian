# Personal Attack Surface Guardian

**A local-first cybersecurity desktop workspace for tracking your own domains, DNS changes, and remediation tasks.**

[**Download Guardian for Windows x64**](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/releases/download/v1.0.0/Guardian-Windows-x64.zip) · [Source ZIP](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/archive/refs/heads/main.zip) · [Windows setup](windows/README.md) · [Security model](SECURITY.md) · [Frontend](frontend/README.md) · [Backend](backend/README.md)

> [!WARNING]
> **Independent GitHub release — NOT Microsoft Store certified.**
>
> Guardian is not distributed, signed, reviewed, or endorsed by Microsoft. The Windows executable in this release is unsigned, so Microsoft Defender SmartScreen may display a warning or block it. Download only from the official GitHub Releases page and verify the published SHA-256 checksum before running. If you are unsure about the file, do not run it. You can use the Python source distribution instead. Do not disable Windows security protections.

## What Guardian does

| Feature | Function |
| --- | --- |
| Domain inventory | Add domains you own or are authorized to manage. |
| Ownership verification | Generate a TXT challenge and verify it before enabling scheduled monitoring. |
| DNS monitoring | Track record changes and review snapshots in Activity. |
| Encrypted workspace | Manage your account, tasks and browser-encrypted workspace in a local SQLite-backed app. |
| Nova assistant | Ask workspace questions, review suggested tasks, and use on-device chat where supported. |
| Desktop experience | Dedicated Chrome or Edge app window, animated navigation, reporting and a guided tour. |

## App screenshots

Screenshots from Guardian's desktop QA run with a synthetic test workspace.

### Dashboard

![Guardian dashboard](docs/screenshots/Guardian-dashboard.png)

### Domain inventory and ownership verification

![Guardian domain inventory](docs/screenshots/Guardian-domains.png)

### Security task board

![Guardian tasks](docs/screenshots/Guardian-tasks.png)

### Local account and encrypted workspace

![Guardian account](docs/screenshots/Guardian-account.png)

## Quick start on Windows

### Portable executable (unsigned GitHub release)

1. [Download Guardian-Windows-x64.zip](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/releases/download/v1.0.0/Guardian-Windows-x64.zip).
2. Verify the ZIP against the [published SHA-256 checksum](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/releases/tag/v1.0.0).
3. Extract the complete archive and open **Guardian.exe** if you trust the verified release. Python is bundled; Edge or Chrome is required.

### Source installation (Python required)

1. [Download the ZIP](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/archive/refs/heads/main.zip) and extract it.
2. Install Python 3.10+ if it is not installed, and have Microsoft Edge or Google Chrome available.
3. Double-click **Start Guardian.cmd**. The application opens at `http://127.0.0.1:8000/`.

No Python dependencies are required for the source distribution. See [Windows installation and troubleshooting](windows/README.md).

## Architecture

```text
Windows launcher / browser
          |
          v
Frontend (HTML, CSS, vanilla JS)
          |  local HTTP + authenticated API
          v
Python HTTP server  -- DNS-over-HTTPS --> public DNS
          |
          v
SQLite (encrypted workspace + monitoring metadata)
```

| Location | Documentation |
| --- | --- |
| `frontend/` | [UI, animation, vault, and Nova](frontend/README.md) |
| `frontend/assets/` | [Fonts, graphics and audio](frontend/assets/README.md) |
| `backend/` | [API endpoints, persistence and monitoring](backend/README.md) |
| `tests/` | [Test suite and quality checks](tests/README.md) |
| `windows/` | [Windows downloads, launcher and package](windows/README.md) |
| `docs/` | [File-by-file source reference](docs/README.md) |
| `SECURITY.md` | [Security protections and deployment limitations](SECURITY.md) |

## Verification

```powershell
python -m unittest discover -s tests -v
```

Seven test groups passed before the first public release. The automated Windows build also passed the tests and packaged health/page smoke test. Install Node.js to include the frontend encryption and HTTP integration checks. DNS verification is simulated in the automated tests.

## Working with Guardian

See the [user guide](docs/USER_GUIDE.md) for dashboard, domain verification, controls, Nova, account storage and reporting. To generate the standalone demonstration HTML and source archive, run `python package_guardian.py`.

**Security boundary:** Guardian listens on loopback only. It is not a public hosting service or vulnerability exploitation tool. Monitoring is limited to authorized domains. Do not expose the local server to the internet.
