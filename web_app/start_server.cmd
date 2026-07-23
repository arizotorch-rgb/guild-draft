@echo off
setlocal

cd /d "%~dp0"

set "BUNDLED_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"

if exist "%BUNDLED_NODE%" (
  start "Boardgame Online Server" cmd /k ""%BUNDLED_NODE%" server.mjs"
) else (
  start "Boardgame Online Server" cmd /k "node server.mjs"
)

timeout /t 1 /nobreak >nul
start "" "http://localhost:3000"
