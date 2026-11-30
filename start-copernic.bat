@echo off
title Copernic AI Launcher
cd /d "%~dp0"

echo [Copernic] Demarrage du cerveau Python (port 8765)...
start "Copernic Backend" /min cmd /c "backend\.venv\Scripts\python.exe backend\main.py"

timeout /t 2 /nobreak >nul

echo [Copernic] Demarrage du HUD Electron Windows...
cd desktop-hud
npm run dev
