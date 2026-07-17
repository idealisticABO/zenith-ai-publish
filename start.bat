@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Zenith AI Server

echo ============================================
echo   Zenith AI - Starting Server
echo ============================================
echo.

REM === 1. Locate node.exe ===
where node >nul 2>nul
if %errorlevel%==0 (
    set "NODE_EXE=node"
    set "NPM_EXE=npm"
) else if exist "C:\Program Files\nodejs\node.exe" (
    set "NODE_EXE=C:\Program Files\nodejs\node.exe"
    set "NPM_EXE=C:\Program Files\nodejs\npm.cmd"
) else if exist "%LocalAppData%\Programs\nodejs\node.exe" (
    set "NODE_EXE=%LocalAppData%\Programs\nodejs\node.exe"
    set "NPM_EXE=%LocalAppData%\Programs\nodejs\npm.cmd"
) else (
    echo [ERROR] node.exe not found.
    echo Please install Node.js 18+ from https://nodejs.org/
    echo Then double-click this file again.
    pause
    exit /b 1
)

echo [OK] Node:    %NODE_EXE%
"%NODE_EXE%" --version

REM === 2. Auto-create .env if missing ===
if not exist ".env" (
    echo [INFO] .env not found, creating default config...
    (
        echo # Zenith AI Configuration
        echo PORT=3456
        echo JWT_SECRET=zenith-ai-please-change-this-in-production
        echo # RunningHub ^(optional, can also be set in admin panel^)
        echo # RUNNINGHUB_API_KEY=
        echo # RUNNINGHUB_BASE_URL=https://www.runninghub.cn
    ) > .env
    echo [OK] Created .env with defaults
)

REM === 3. Auto-install dependencies if missing ===
if not exist "node_modules" (
    echo.
    echo [INFO] Dependencies missing, running 'npm install'...
    echo This may take a few minutes on first run.
    echo.
    call "%NPM_EXE%" install
    if errorlevel 1 (
        echo.
        echo [ERROR] npm install failed.
        echo Try running 'npm install' manually in this folder.
        pause
        exit /b 1
    )
    echo [OK] Dependencies installed.
)

REM === 4. Auto-build client if dist is missing ===
if not exist "client\dist\index.html" (
    echo.
    echo [INFO] Frontend build missing, running 'npm run build'...
    pushd client
    if not exist "node_modules" (
        call "%NPM_EXE%" install
    )
    call "%NPM_EXE%" run build
    popd
    if not exist "client\dist\index.html" (
        echo [ERROR] Frontend build failed.
        pause
        exit /b 1
    )
    echo [OK] Frontend built.
)

echo.
echo --------------------------------------------
echo  Working dir : %cd%
echo  Server URL  : http://localhost:3456
echo  Default user: admin / admin123
echo --------------------------------------------
echo  Press Ctrl+C to stop the server.
echo.

"%NODE_EXE%" server.js

echo.
echo --------------------------------------------
echo Server exited with code %errorlevel%.
pause
