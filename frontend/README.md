# Guardian frontend

The presentation layer is dependency-free HTML, CSS and JavaScript. The app is served by the Python backend on loopback; there is no Node build step.

| Module | Ownership |
| --- | --- |
| `index.html` | Landing page, views, dialogs, navigation and UI structure. |
| `guardian.css` | Responsive layout, chrome/glass controls, editorial typography, focus states and micro-interactions. |
| `studio.js` | Guided tour, sound and UI motion sequences. |
| `ambience.js` | Animated waves, newsprint backgrounds and reduced-motion controls. |
| `dashboard.js` | Security overview, tasks, notifications, search and reports. |
| `domain.js` | Domain validation, ownership challenges, snapshots and change tracking. |
| `vault.js` | Account flows, encrypted workspace, guest data and backend synchronization. |
| `nova.js` | Contextual local assistance and optional browser on-device language model. |
| `assets/` | [Bundled fonts, graphic assets and audio](assets/README.md). |

### Run it

From the repository root, run `python server.py` and open http://127.0.0.1:8000/. Do not simply open this folder's HTML file to test server accounts. For a standalone presentation, build `Guardian.html` from the root with `python package_guardian.py`.

### Design and accessibility

The dark interface uses pink highlights, textured motion and locally bundled type. Decorative animation can be paused; reduced motion is respected. No external font service or hosted model API key is needed. Browser-only/guest storage has different security properties from a server account.
