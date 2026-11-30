@echo off
title Copernic AI Launcher
cd /d "%~dp0"

if exist "backend\.venv\Scripts\python.exe" (
    echo [Copernic] Demarrage du cerveau Python Windows ^(port 8765^)...
    start "Copernic Backend" /min cmd /c "backend\.venv\Scripts\python.exe backend\main.py"
) else (
    echo [Copernic] Environnement .venv absent, executez setup.ps1 pour activer le controle Windows bas niveau.
)

echo [Copernic] Demarrage du serveur HUD 3D ^(port 3000^)...
start "Copernic HUD Server" /min cmd /c "npm run dev"

timeout /t 3 /nobreak >nul

if exist "desktop-hud\node_modules\.bin\electron.cmd" (
    if not exist "desktop-hud\dist-electron\main.js" (
        pushd desktop-hud
        call npx tsc -p electron/tsconfig.json
        popd
    )
    echo [Copernic] Ouverture de la fenetre Desktop HUD Electron...
    pushd desktop-hud
    set NODE_ENV=development
    set COPERNIC_HUD_URL=http://localhost:3000
    call node_modules\.bin\electron.cmd dist-electron/main.js
    popd
) else (
    echo [Copernic] Ouverture du HUD dans votre navigateur...
    start "" "http://localhost:3000"
)
