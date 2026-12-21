# Windows distribution

## Download and run

[Download the Windows-ready repository ZIP](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/archive/refs/heads/main.zip). Extract the archive fully before opening it.

**Requirements:** Windows 10/11, Python 3.10 or newer, and installed Microsoft Edge or Google Chrome. The Python launcher and backend use the standard library and require no pip packages at runtime.

1. Double-click `Start Guardian.cmd` in the extracted root.
2. Wait for the dedicated Guardian app window.
3. Register a local account or explore sample data.

Optional: double-click `Guardian Desktop.pyw` if file associations work, or run the shortcut installer from PowerShell:

```powershell
& '.\Install Guardian Desktop.ps1'
```

### Portable executable

The repository has a build workflow for a bundled-runtime Windows package. It runs the test suite and a packaged health/page smoke test before publishing the ZIP. Check [Releases](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/releases) for an actual published executable ZIP. Until a build succeeds, use the source download above (Python required).

### Troubleshooting

- If the launcher cannot find Python, install Python 3.10+ from python.org and ensure the `py` or `python` command is available.
- If the browser does not open, open http://127.0.0.1:8000/ manually after running `python server.py` from the extracted folder.
- Port 8000 must be available. Stop a previous Guardian server before launching a different copy.
- The desktop server log is at `%LOCALAPPDATA%\Guardian\Desktop\server.log`.
- Closing the app window does not stop scheduled checks. Shut down the server when you want to end monitoring.
- Account data lives locally; back it up before moving or deleting the folder. Guest data belongs to its browser profile.

Do not expose Guardian's local listener to the public internet.
