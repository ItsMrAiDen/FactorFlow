@echo off
title FactorFlow Local Server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed on this computer.
  echo Please install Node.js LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies for the first time...
  call npm install
  if errorlevel 1 (
    echo Failed to install dependencies. Check your internet connection.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Building FactorFlow...
  call npm run build
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)

echo.
echo Starting FactorFlow on http://localhost:4173 ...
echo Keep this window open while using FactorFlow locally.
start "" "http://localhost:4173"
call npm run serve
