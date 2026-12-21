# Guardian portable Windows x64

1. Extract the complete ZIP, including its runtime directory.
2. Open **Guardian.exe**. Python is bundled; install Microsoft Edge or Google Chrome if necessary.
3. Register a local account or explore the sample workspace.

The portable build stores server account data under `%LOCALAPPDATA%\Guardian\Desktop\guardian.sqlite3`. Source installations use a database in the project folder by default; they are not automatically migrated. Avoid running two copies on port 8000 simultaneously.

The desktop browser profile and diagnostic logs also live under `%LOCALAPPDATA%\Guardian\Desktop`. Closing the browser does not stop the local monitoring process. To stop it, close the Guardian server process in Task Manager or restart Windows.

This application runs only on the local machine. Do not expose its loopback server publicly. The executable is not code-signed; verify the ZIP's SHA-256 against the published SHA256SUMS.txt. If Windows displays a security warning and you are unsure about the download, don't run it. Review SECURITY.md for boundaries.
