@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 or newer, then run this launcher again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo Folio needs Node.js 24 or newer for its built-in SQLite database.
  pause
  exit /b 1
)
if not exist node_modules (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
call npm.cmd run build
if errorlevel 1 goto failed
echo.
echo Open http://127.0.0.1:4000 in your browser.
echo Keep this window open. Press Ctrl+C to stop.
echo.
call npm.cmd start
if errorlevel 1 goto failed
exit /b
:failed
echo Folio could not start. Check the message above. Close any older Folio server if port 4000 is busy.
pause
