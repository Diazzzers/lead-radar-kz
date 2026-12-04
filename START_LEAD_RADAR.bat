@echo off
cd /d "%~dp0"
echo ========================================
echo        LEAD RADAR KZ - STARTING
echo ========================================
if not exist node_modules (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 pause & exit /b 1
)
echo.
echo Dashboard: http://localhost:3100
echo Auto scan: every 20 minutes
echo Keep this window open for automatic scanning.
echo.
start "" http://localhost:3100
npm start
pause
