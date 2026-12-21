@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if not errorlevel 1 (
    py -3 -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
    if not errorlevel 1 (
        py -3 "Guardian Desktop.pyw"
        exit /b
    )
)
where python >nul 2>&1
if not errorlevel 1 (
    python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
    if not errorlevel 1 (
        python "Guardian Desktop.pyw"
        exit /b
    )
)
echo Guardian needs Python 3.10 or newer. Install it from https://www.python.org/downloads/windows/ and retry.
pause
exit /b 1
