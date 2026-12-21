# Microsoft Store packaging

Guardian's GitHub portable executable is unsigned. Microsoft Store distribution of a certified MSIX package provides a Microsoft-signed install path. This folder builds an **unsigned Store candidate**, not a public installer; do not sideload it or add a self-signed certificate to your trusted roots.

## What is prepared

- x64 desktop MSIX manifest, Store tiles and full-trust app capability.
- Automated build and validation using Windows SDK MakeAppx.
- Bundled Python and frontend, with local backend smoke test before packaging.
- SHA-256 checksum and downloadable CI artifact.
- No publishing credentials, test secrets or user database in the package.

## Before a Store submission

1. Sign up for a Microsoft Partner Center developer account at [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com/).
2. Reserve the app name (suggested: **Personal Attack Surface Guardian**).
3. Open **Product management > Product identity** and collect the exact **Package/Identity/Name**, **Package/Identity/Publisher**, and **PublisherDisplayName**. Use the reserved display name. These strings are not passwords.
4. In [Microsoft Store MSIX candidate](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/actions/workflows/msix.yml), select **Run workflow**, supply those four strings and an unused four-part version ending in `.0`. A push-triggered run uses a placeholder preview identity and is **not** for submission.
5. Download the generated artifact, extract it, and upload the MSIX with the matching identity in Partner Center. Complete listing, support details, screenshots, age rating and privacy disclosures. Submit only after testing on a clean Windows machine and reviewing Store policies.
6. Microsoft certifies and signs the Store package; a successful packaging build does not guarantee certification or an approved listing.

## Capability justification (draft)
 
Guardian is a local desktop app that runs a Python HTTP server on loopback and launches an installed Chrome or Edge browser in app mode. It needs `runFullTrust` for its classic desktop executable and process launch, and internet access for public DNS-over-HTTPS checks. It does not require administrator privileges or change firewall settings. Monitoring should only be used for domains the user is authorized to manage.

## Listing draft

**Short description:** Local-first domain inventory, DNS change tracking and security task workspace.

**Detailed description:** Guardian helps you maintain a personal inventory of authorized domains, verify control with DNS TXT records, compare DNS snapshots, and manage remediation tasks. Your account workspace is encrypted in your browser and stored locally. Nova offers workspace assistance locally; supported browser on-device language models are optional. Guardian opens a desktop browser window and requires Edge or Chrome.

**Privacy policy draft:** [PRIVACY.md](../../PRIVACY.md). Review and finalize before submission.

## Testing note

CI checks the unpackaged bundled server and MSIX structure; install/launch behavior under actual Windows package identity and Store certification must be tested separately. Preview candidates are intentionally unsigned and must not be advertised as downloadable end-user software.
