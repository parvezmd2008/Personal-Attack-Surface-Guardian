# Quality assurance

Run from the repository root:

```powershell
python -m unittest discover -s tests -v
```

| File | Coverage |
| --- | --- |
| `test_guardian.py` | Local HTTP routes, malformed requests, login, account isolation, revisions, DNS ownership and monitoring, rate limits, security headers and data protection. |
| `vault.cjs` | Node-based frontend vault test; exercises real local HTTP API and browser-compatible encryption. |
| `desktop_proof.py` | Separate UI demonstration/proof automation; not part of the default test discovery command. |

Python 3.10+ is required; Node enables the frontend contract test. The suite uses temporary databases and simulated DNS so it does not depend on a live owned domain or publish actual test data.

**Prior release:** 7 test groups passed. A new build must rerun the suite; this is not an independent penetration test.
