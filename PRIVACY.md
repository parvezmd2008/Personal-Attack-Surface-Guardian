# Guardian privacy information

Guardian is designed for local use. This statement describes the current desktop application; review it before Store submission.

- The application stores account information, salted password verifiers, session digests, encrypted workspace data, and domain-monitoring metadata locally on the user's computer. Guest data lives in the browser's local storage.
- User-provided domains and DNS query types are sent to Cloudflare's DNS-over-HTTPS service for DNS verification and monitoring. Public DNS results and TXT challenges may be retained locally as monitoring metadata, which is separate from the encrypted workspace. See [Cloudflare privacy information](https://www.cloudflare.com/privacypolicy/).
- Nova uses local workspace context; general AI conversation is available only when the browser already supports a local language model. Guardian does not require a hosted AI service or upload workspace content to one.
- The installed browser and operating system follow their own privacy policies and settings. Guardian does not include a separate telemetry or advertising service.
- Users can remove workspace entries through the app, sign out, and manage or delete local data using normal operating-system and browser controls. Back up data before deleting files.
- Reports exported by the user are not encrypted by Guardian.

For security boundaries and data handling see [SECURITY.md](SECURITY.md). For support or privacy questions use the [project issue tracker](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/issues); do not post credentials or private account data there.
