@echo off
echo ============================================
echo   Class Champions - Setup Script (Windows)
echo ============================================

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 22+ is required. Download from https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo [OK] Created .env from .env.example
)

echo Installing dependencies...
call npm install
if %errorlevel% neq 0 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)

echo Running unit tests...
call npm test

echo Setup complete! Run run.bat to start Class Champions.
pause
