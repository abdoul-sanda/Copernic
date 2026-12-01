@echo off
title Leonardo AI - Generateur d'installateur Windows .exe
color 0B
cd /d "%~dp0"

echo ======================================================================
echo           LEONARDO AI - COMPILATION DE L'INSTALLATEUR WINDOWS .EXE
echo ======================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    color 0C
    echo [ERREUR] Node.js n'est pas installe ou pas dans le PATH.
    echo Telechargez Node.js LTS sur https://nodejs.org/ puis relancez ce script.
    echo.
    pause
    exit /b 1
)

echo [1/4] Verification des dependances globales du projet...
if not exist "node_modules" (
    echo [Leonardo] Installation des modules principaux...
    call npm install
)

echo.
echo [2/4] Verification des dependances Electron Desktop...
if not exist "desktop-hud\node_modules" (
    echo [Leonardo] Installation des modules desktop-hud...
    pushd desktop-hud
    call npm install
    popd
)

echo.
echo [3/4] Compilation complete du HUD, du serveur embarque et de l'installateur NSIS...
pushd desktop-hud
call npm run dist:win
popd

if errorlevel 1 (
    color 0C
    echo.
    echo [ERREUR] La compilation de l'installateur a echoue.
    echo Consultez les messages d'erreur ci-dessus.
    pause
    exit /b 1
)

echo.
echo [4/4] Finalisation...
set "SETUP_EXE=desktop-hud\release\Leonardo AI Setup 1.0.0.exe"
set "PORTABLE_EXE=desktop-hud\release\Leonardo AI 1.0.0.exe"

if exist "%SETUP_EXE%" (
    color 0A
    echo ======================================================================
    echo  [SUCCES] VOTRE APPLICATION WINDOWS EST PRETE !
    echo ======================================================================
    echo.
    echo  1. Installateur Windows officiel (Assistant d'installation classique) :
    echo     -> %SETUP_EXE%
    echo     * Installe Leonardo dans vos Applications Windows.
    echo     * Cree automatiquement un raccourci direct sur votre Bureau.
    echo     * Apparait dans "Parametres Windows > Applications > Applications installees"
    echo       pour une desinstallation propre en 1 clic quand vous le souhaitez.
    echo.
    echo  2. Version Portable autonome (Sans installation) :
    echo     -> %PORTABLE_EXE%
    echo.
    echo Ouverture du dossier contenant votre installateur .exe...
    explorer.exe /select,"%SETUP_EXE%"
) else (
    echo [Info] Fichiers generes dans le dossier desktop-hud\release\
    explorer.exe "desktop-hud\release"
)

echo.
echo Appuyez sur une touche pour fermer cette fenetre.
pause >nul
