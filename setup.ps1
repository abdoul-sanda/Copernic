param(
    [switch]$EnableStartup = $false,
    [switch]$BuildApk = $false,
    [switch]$BuildExe = $false
)

$ErrorActionPreference = "Stop"
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "   COPERNIC AI - Installation Automatique Windows    " -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# 1. Verification elevation Administrateur (UAC)
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Warning "Droits Administrateur requis pour le pare-feu et le controle systeme. Relancement UAC..."
    Start-Process powershell -Verb RunAs -ArgumentList "-ExecutionPolicy Bypass -File `"$PSCommandPath`" $(if($EnableStartup){'-EnableStartup'}) $(if($BuildApk){'-BuildApk'}) $(if($BuildExe){'-BuildExe'})"
    exit
}

# 2. Creation de l'environnement virtuel Python 3.11+
Write-Host "[1/5] Configuration du cerveau Python (/backend)..." -ForegroundColor White
if (-not (Test-Path "backend\.venv")) {
    python -m venv backend\.venv
}
& "backend\.venv\Scripts\python.exe" -m pip install --upgrade pip
& "backend\.venv\Scripts\pip.exe" install -r backend\requirements.txt

if (-not (Test-Path "backend\.env")) {
    Copy-Item "backend\.env.example" "backend\.env"
}

# 3. Installation des dependances Desktop HUD (Electron + Three.js)
Write-Host "[2/5] Installation de l'interface Desktop HUD (/desktop-hud)..." -ForegroundColor White
Push-Location desktop-hud
npm install
if ($BuildExe) {
    npm run dist:win
}
Pop-Location

# 4. Configuration Pare-feu Windows pour l'app Android (WebSocket/WebRTC/APK)
Write-Host "[3/5] Ouverture des ports locaux dans le Pare-feu Windows (8765-8767)..." -ForegroundColor White
foreach ($port in @(8765, 8766, 8767)) {
    $ruleName = "CopernicAI_Port_$port"
    netsh advfirewall firewall delete rule name="$ruleName" | Out-Null
    netsh advfirewall firewall add rule name="$ruleName" dir=in action=allow protocol=TCP localport=$port | Out-Null
}

# 5. Compilation optionnelle de l'APK Android compagnon
if ($BuildApk) {
    Write-Host "[4/5] Compilation locale de l'application compagnon Android..." -ForegroundColor White
    Push-Location android-app
    .\build-apk.ps1
    Pop-Location
} else {
    Write-Host "[4/5] Compilation APK ignoree (passez -BuildApk pour generer le .apk)." -ForegroundColor DarkGray
}

# 6. Demarrage automatique Windows (Registre HKCU)
if ($EnableStartup) {
    Write-Host "[5/5] Activation du lancement automatique au demarrage de Windows..." -ForegroundColor White
    $batPath = (Resolve-Path "start-copernic.bat").Path
    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "CopernicAI" -Value "`"$batPath`""
} else {
    Write-Host "[5/5] Demarrage automatique Windows desactive (configurable dans les parametres HUD)." -ForegroundColor DarkGray
}

Write-Host "`nInstallation terminee. Executez start-copernic.bat pour demarrer Copernic." -ForegroundColor Green
