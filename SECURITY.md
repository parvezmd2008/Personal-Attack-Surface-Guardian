# Guardian security and release checklist

Guardian is a **local-only desktop web application**, not a hardened Internet-facing service. Keep its server bound to loopback. Do not expose it through a tunnel or change the bind address for remote access.

## Protections in this release

- No hosted AI API key or privileged administration endpoints. Nova works locally. DNS requests go to the configured Cloudflare DNS-over-HTTPS endpoint.
- Passwords use per-account random salts and PBKDF2-HMAC-SHA256 with 600,000 iterations. The server never stores the plaintext password. Random session tokens are stored only as SHA-256 digests, expire after eight hours and are revoked at logout.
- Workspace writes and monitoring operations require authenticated account ownership. Stale workspace versions are rejected; each watch belongs to its own account. SQLite uses bound parameters for user input.
- The browser encrypts account workspace contents using AES-GCM. Email addresses, monitoring domain names, TXT challenges and public DNS snapshots are separate SQLite metadata and are not encrypted by this workspace layer. Guest data and exported reports are not encrypted. A compromised computer or browser can still access unlocked data.
- The HTTP listener checks the local host and request origin, rejects cross-site API requests and ambiguous request headers, limits request bodies, and serves only explicitly allowed static files. Browser responses include CSP, no-store, no-referrer, nosniff and clickjacking protections.
- Per-process rolling-minute rate limits: 15 authentication attempts, 30 manual DNS checks, 120 public DNS lookups. At most 16 concurrent request handlers. These limits are deliberately local and reset when the server restarts.
- Actual DNS ownership must be verified with the generated TXT challenge before scheduled monitoring starts; the proof is rechecked during scheduled monitoring. Only domains you own or have permission to manage should be added.
- The database, generated proofs, logs and common credential files are excluded from source publication. Before publishing, review the actual tracked file list as well as the ignore rules.

## Verification

Run `python -m unittest discover -s tests -v`. The suite uses temporary SQLite databases and simulated DNS responses; Node.js enables the frontend encryption and real HTTP integration test. It checks account isolation, login, expiry, logout, revision conflicts, ownership verification, rate limits, request framing, forbidden static paths and security headers.

## Before an Internet-facing deployment

For a future production service, add HTTPS, a production server, verified account recovery, persistent and account-aware abuse prevention, monitoring, OS-level database protection, backup and restore tests, and a separate independent security review. Local tests are not evidence of a completed external penetration test or live DNS verification.
