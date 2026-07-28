@echo off
chcp 65001 >nul
echo ============================================
echo   ST Squad Team - Setup
echo ============================================
echo.
echo [1/3] Checking Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
  echo Please install Node.js v20+ first: https://nodejs.org
  pause
  exit /b 1
)
echo OK.
echo.
echo [2/3] Installing pnpm...
call npm install -g pnpm
echo.
echo [3/3] Installing dependencies...
call pnpm install
echo.
echo Building shared package...
cd packages\shared
call npx tsc
cd ..\..
echo.
echo ============================================
echo   Setup complete!
echo ============================================
echo.
echo.
echo [4/4] Database...
cd packages\server
if not exist prisma\dev.db (
  echo First deployment - initializing database...
  if not exist .env copy .env.example .env
  echo Edit .env and set JWT_SECRET to a random string!
  call npx prisma db push
  echo Database initialized.
) else (
  echo Existing database found - preserved.
  echo Applying schema updates (safe, no data loss)...
  call npx prisma db push
)
cd ..\..
echo.
echo ============================================
echo   Setup complete!
echo ============================================
echo.
echo To start:
echo   Terminal 1: pnpm dev:server
echo   Terminal 2: pnpm dev:web
echo.
echo Open: http://localhost:5173
echo First login: 使用 setup-admin 脚本中设置的管理员账号
echo.
pause