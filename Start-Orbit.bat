@echo off
setlocal EnableDelayedExpansion
title Orbit - Expense Manager
cd /d "%~dp0"

echo.
echo   ==============================
echo        Orbit - Expense Manager
echo   ==============================
echo.

rem --- Node.js -------------------------------------------------------------
where node >nul 2>&1
if errorlevel 1 (
  echo [x] Node.js is not installed. Get the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)

rem --- MongoDB -------------------------------------------------------------
sc query MongoDB >nul 2>&1
if not errorlevel 1 (
  sc query MongoDB | find "RUNNING" >nul
  if errorlevel 1 (
    echo [..] Starting MongoDB service...
    net start MongoDB >nul 2>&1
    if errorlevel 1 (
      echo [x] Could not start MongoDB. Right-click this file and choose "Run as administrator",
      echo     or open the Services app and start "MongoDB Server".
      pause
      exit /b 1
    )
  )
  echo [ok] MongoDB is running
) else (
  echo [!] No "MongoDB" Windows service found. Make sure mongod is running on localhost:27017.
)

rem --- First-time install ---------------------------------------------------
set NEEDS_SETUP=0
if not exist "node_modules\.bin\concurrently.cmd" set NEEDS_SETUP=1
if not exist "server\node_modules" set NEEDS_SETUP=1
if not exist "client\node_modules\.bin\vite.cmd" set NEEDS_SETUP=1
rem packages added in later versions of Orbit
if not exist "server\node_modules\pdfjs-dist" set NEEDS_SETUP=1
if not exist "client\node_modules\tesseract.js" set NEEDS_SETUP=1
if not exist "client\node_modules\qrcode" set NEEDS_SETUP=1
if "!NEEDS_SETUP!"=="1" (
  echo [..] Installing packages, this takes a minute...
  call npm.cmd run setup
  if errorlevel 1 (
    echo [x] Install failed. Scroll up to see the error.
    pause
    exit /b 1
  )
)
if not exist "server\.env" node scripts\init-env.js

rem --- Free the ports if an old Orbit window is still running ---------------
for %%P in (5000 5173) do (
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr /r /c:":%%P .*LISTENING"') do (
    tasklist /fi "PID eq %%I" | find /i "node.exe" >nul && (
      echo [..] Stopping an old Orbit process on port %%P
      taskkill /pid %%I /f >nul 2>&1
    )
  )
)

rem --- Go -------------------------------------------------------------------
echo [ok] Starting Orbit. Your browser will open at http://localhost:5173
echo      On your iPhone: open Settings in Orbit and scan the QR code (same Wi-Fi).
echo      Keep this window open while you use the app. Close it (or press Ctrl+C) to stop.
echo.
start "" /b cmd /c "timeout /t 7 /nobreak >nul & start "" http://localhost:5173"
call npm.cmd run dev
pause
