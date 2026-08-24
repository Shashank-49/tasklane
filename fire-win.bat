@echo off
REM Tasklane - double-click this file to start everything on Windows.
REM It just runs fire-win.ps1, bypassing PowerShell's execution policy so a
REM freshly downloaded script is allowed to run.

setlocal
set "SCRIPT=%~dp0fire-win.ps1"

where pwsh >nul 2>&1
if %ERRORLEVEL%==0 (
    pwsh -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
)

if %ERRORLEVEL% neq 0 (
    echo.
    echo Something went wrong. The window will stay open so you can read the message above.
    pause
)
endlocal
