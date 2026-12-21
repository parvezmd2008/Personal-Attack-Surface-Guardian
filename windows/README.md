# Windows distribution

> [!WARNING]
> **Independent GitHub release — NOT Microsoft Store certified.**
>
> Guardian is not distributed, signed, reviewed, or endorsed by Microsoft. The Windows executable in this release is unsigned, so Microsoft Defender SmartScreen may display a warning or block it. Download only from the official GitHub Releases page and verify the published SHA-256 checksum before running. If you are unsure about the file, do not run it. You can use the Python source distribution instead. Do not disable Windows security protections.

## Microsoft Store packaging (in preparation)

For a trusted, Microsoft-signed installation path, see the [Store submission and MSIX build guide](store/README.md). Guardian is not yet listed in the Microsoft Store.

## Portable executable

[Download Guardian-Windows-x64.zip](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/releases/download/v1.0.0/Guardian-Windows-x64.zip) (Python bundled). Extract the whole archive and open **Guardian.exe**. Edge or Chrome is required. See [portable guide](PORTABLE.md) and the [release checksum](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/releases/tag/v1.0.0). The Windows build passed its test suite and packaged smoke test. The executable is unsigned.

## Source download and run (Python required)

[Download the Windows-ready repository ZIP](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/archive/refs/heads/main.zip). Extract the archive fully before opening it.

**Requirements:** Windows 10/11, Python 3.10 or newer, and installed Microsoft Edge or Google Chrome. The Python launcher and backend use the standard library and require no pip packages at runtime.

1. Double-click `Start Guardian.cmd` in the extracted root.
2. Wait for the dedicated Guardian app window.
3. Register a local account or explore sample data.

Optional: double-click `Guardian Desktop.pyw` if file associations work, or run the shortcut installer from PowerShell:

```powershell
& '.\Install Guardian Desktop.ps1'
```

### Build workflow

The [Windows release workflow](https://github.com/parvezmd2008/Personal-Attack-Surface-Guardian/actions/workflows/windows.yml) runs the test suite and packaged health/page smoke test before publishing a versioned ZIP. The source install above remains available for development.

### Troubleshooting

- If the launcher cannot find Python, install Python 3.10+ from python.org and ensure the `py` or `python` command is available.
- If the browser does not open, open http://127.0.0.1:8000/ manually after running `python server.py` from the extracted folder.
- Port 8000 must be available. Stop a previous Guardian server before launching a different copy.
- The desktop server log is at `%LOCALAPPDATA%\Guardian\Desktop\server.log`.
- Closing the app window does not stop scheduled checks. Shut down the server when you want to end monitoring.
- Account data lives locally; back it up before moving or deleting the folder. Guest data belongs to its browser profile.

Do not expose Guardian's local listener to the public internet.
