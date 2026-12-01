@echo off
title Leonardo AI Launcher
cd /d "%~dp0"

if exist "backend\.venv\Scripts\python.exe" (
    echo [Leonardo] Demarrage du cerveau Python Windows ^(port 8765^)...
    start "Leonardo Backend" /min cmd /c "backend\.venv\Scripts\python.exe backend\main.py || pause"
) else (
    echo [Leonardo] Environnement .venv absent, executez setup.ps1 pour activer le controle Windows bas niveau.
)

echo [Leonardo] Demarrage du serveur HUD 3D ^(port 3000^)...
start "Leonardo HUD Server" /min cmd /c "npm run dev || (echo. & echo [ERREUR] Le serveur Leonardo sur le port 3000 s'est arrete. & pause)"

echo [Leonardo] Attente de la disponibilite de http://127.0.0.1:3000 ...
powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/telemetry' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
    echo [ERREUR] Le serveur Leonardo n'a pas repondu sur http://127.0.0.1:3000. Verifiez la fenetre "Leonardo HUD Server".
    pause
    exit /b 1
)

if exist "desktop-hud\node_modules\.bin\electron.cmd" (
    if not exist "desktop-hud\dist-electron\main.js" (
        pushd desktop-hud
        call npx tsc -p electron/tsconfig.json
        popd
    )
    echo [Leonardo] Ouverture de la fenetre Desktop HUD Electron...
    pushd desktop-hud
    set NODE_ENV=development
    set COPERNIC_HUD_URL=http://127.0.0.1:3000
    call node_modules\.bin\electron.cmd dist-electron/main.js
    popd
) else (
    echo [Leonardo] Ouverture du HUD dans votre navigateur...
    start "" "http://127.0.0.1:3000"
)
