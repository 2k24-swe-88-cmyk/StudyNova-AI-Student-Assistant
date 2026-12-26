@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22 or newer is required. Visit https://nodejs.org/
  pause
  exit /b 1
)
echo Open http://localhost:5173 in your browser.
echo Keep this window open while using StudyNova.
call npm run dev
pause
