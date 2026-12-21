# Guardian user guide

Personal domain inventory, DNS change tracking and a task board in a local web app.

## Open the app

On Windows, double-click **Guardian Desktop.pyw** in this project folder. It starts the local server and opens a dedicated Chrome or Edge window. Server accounts use the same database as the web app. Guest and browser-only data belong to the browser profile that created them. Closing the window leaves the server running for scheduled DNS checks until it stops or Windows shuts down. To add the shortcut to your Windows desktop, run `& '.\Install Guardian Desktop.ps1'` from the project folder in PowerShell.

For a quick presentation, open Guardian.html in a modern browser and choose **Explore with sample data** on the home page. The demo is temporary. No sample domains are sent to a DNS provider.

For your existing Guardian data, use the original browser profile and address. Run the following from the extracted project folder in PowerShell with Python 3.10 or newer. Stop an older copy with Ctrl+C first.

```powershell
python server.py
```

Open [Guardian](http://127.0.0.1:8000/) and keep that terminal running. This version serves the app on the local machine. No package installation is required. To rebuild the standalone HTML and source archive, run `python package_guardian.py` from the root. It replaces both generated files.

## Features

- Use **Waves** beside the speaker to switch to a moving **Newsprint** background. Click **Newsprint** to switch back. These controls move to the footer on workspace pages. The browser remembers the last choice when storage is available. Pause stops decorative motion, and the app respects your reduced-motion setting.
- Click the pink computer to talk to Nova, or use **Play tour** to see five short scenes. The sound toggle turns on optional interface sounds. For the original narration, open **Quick guide** and choose **Play walkthrough**.
- The dashboard shows a 7- or 14-day count of saved checks, a setup indicator and items needing attention. Setup means the domain is verified, has a baseline and has monitoring enabled. It is not a security rating.
- Use **Domains** to add names you own or have permission to manage. A preview checks name formatting. Verify control by publishing the generated TXT record. Save a snapshot of your DNS records, then set a reference baseline. Review differences before accepting a replacement.
- **Activity** shows DNS snapshots and the latest ownership check. Server accounts support scheduled checks on verified domains while the server runs. Browser and guest accounts check while the tab is visible.
- Create a task from a domain or the board. Set priority and due date, then move it from To do to In progress and Done. Removing a domain keeps its tasks. Dashboard alerts include overdue tasks.
- Use **Ctrl+K** or **Cmd+K** for search and actions. **Reports** exports JSON or opens print preview for a PDF. Exports are unencrypted.
- Nova uses local workspace information for relevant questions. Try “What needs attention?”, “What changed for journal.example?” in the demo, or “Remind me to review my DNS tomorrow”. Task drafts need your confirmation. A local retrieval guide works without internet. General conversation uses an already available on-device LanguageModel if the browser supports it. The mode appears above the conversation. No API key, hosted AI service or automatic model download is used. Chat resets on workspace change or refresh.

## Data and security boundaries

See [SECURITY.md](../SECURITY.md) for the release security checklist, validation coverage and limits. This is a local-only app; do not expose the server on the public internet.

Server accounts store the encrypted workspace and salted password verifier in SQLite. Refresh locks the workspace. The server receives the password during local sign-in. An email address identifies the account. Monitoring stores the domain, challenge and up to ten public DNS snapshots separately so checks can continue after sign-out. TXT ownership is checked before each scheduled snapshot.

The default Windows database is private/guardian.sqlite3 in the project folder. Set GUARDIAN_DB to choose another file and GUARDIAN_PORT to change port 8000. Back up the database with the server stopped. Use the original browser and address for existing browser-only accounts and select This browser only when signing in. Guest data and file-mode accounts remain local to the browser. DNS queries use Cloudflare. Run python -m unittest discover -s tests -v to test with temporary databases and simulated DNS.

## Source map

| File | Responsibility |
| --- | --- |
| frontend/index.html, frontend/guardian.css | App views, dialogs, art direction and responsive layouts |
| frontend/studio.js | Typographic motion, tour and sound |
| frontend/ambience.js | Wave rendering, newsprint animation controls and shortcut lighting |
| frontend/vault.js | Local account encryption, guest storage and sample workspace |
| frontend/dashboard.js | Dashboard, tasks, notifications, navigation, reports and search |
| frontend/domain.js | Domain inventory, verification and DNS history |
| frontend/nova.js | On-device chat and local guide |
| backend/server.py | Local static assets and the existing HTTP endpoints |
| package_guardian.py | Build the standalone page and source archive |

## Type and artwork

Bricolage Grotesque, Instrument Serif Italic and Anton are bundled locally. The SIL Open Font License for each family is included in `frontend/assets` and in the standalone page. The four chrome shortcut illustrations are transparent PNG renders. No external font or image service is required.
