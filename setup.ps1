param(
    [switch]$EnableStartup = $false,
    [switch]$BuildApk = $false,
    [switch]$BuildExe = $false
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -Path $ProjectRoot

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "   COPERNIC AI - Installation Automatique Windows 11 " -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "Dossier projet : $ProjectRoot" -ForegroundColor DarkGray

# 1. Verification elevation Administrateur (UAC) en conservant le dossier du projet
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Warning "Droits Administrateur requis pour le pare-feu et le controle systeme. Relancement UAC..."
    $argList = @("-ExecutionPolicy", "Bypass", "-File", "`"$PSCommandPath`"")
    if ($EnableStartup) { $argList += "-EnableStartup" }
    if ($BuildApk) { $argList += "-BuildApk" }
    if ($BuildExe) { $argList += "-BuildExe" }
    Start-Process powershell -Verb RunAs -WorkingDirectory $ProjectRoot -ArgumentList $argList
    exit
}

function Resolve-PythonCommand {
    $candidates = @(
        @{ Cmd = "py"; Args = @("-3") },
        @{ Cmd = "python"; Args = @() },
        @{ Cmd = "python3"; Args = @() }
    )
    foreach ($c in $candidates) {
        $cmdInfo = Get-Command $c.Cmd -ErrorAction SilentlyContinue
        if (-not $cmdInfo) { continue }
        if ($cmdInfo.Source -like "*WindowsApps*") { continue }
        try {
            $ver = & $c.Cmd @($c.Args + @("--version")) 2>&1
            if ($LASTEXITCODE -eq 0 -and "$ver" -match "Python 3\.(1[0-9]|[2-9][0-9])") {
                return $c
            }
        } catch {
            continue
        }
    }
    return $null
}

function Invoke-NpmInstallClean {
    param([string]$WorkingDir)
    Push-Location $WorkingDir
    try {
        npm install --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "npm install standard a echoue dans $WorkingDir, nouvelle tentative avec --legacy-peer-deps..."
            npm install --no-fund --no-audit --legacy-peer-deps
            if ($LASTEXITCODE -ne 0) {
                throw "Echec de npm install dans $WorkingDir (code $LASTEXITCODE)."
            }
        }
    } finally {
        Pop-Location
    }
}

# 2. Verification des prerequis Node.js & Python
if (-not (Get-Command "npm" -ErrorAction SilentlyContinue)) {
    throw "Node.js / npm introuvable. Installez Node.js 20+ (LTS) puis relancez setup.ps1."
}

$pyLauncher = Resolve-PythonCommand
if (-not $pyLauncher) {
    throw "Python 3.10+ introuvable (le raccourci Microsoft Store WindowsApps ne suffit pas). Installez Python 3.11/3.12 depuis python.org puis relancez setup.ps1."
}

if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Copy-Item ".env.example" ".env"
}

# 3. Installation des dependances Node racine (Serveur Express + HUD Web 3D sur port 3000)
Write-Host "`n[1/6] Installation des dependances HUD & Serveur racine..." -ForegroundColor White
Invoke-NpmInstallClean -WorkingDir $ProjectRoot

# 4. Creation de l'environnement virtuel Python (/backend)
Write-Host "`n[2/6] Configuration du cerveau Python (/backend)..." -ForegroundColor White
if (-not (Test-Path "backend\.venv\Scripts\python.exe")) {
    & $pyLauncher.Cmd @($pyLauncher.Args + @("-m", "venv", "backend\.venv"))
}

$venvPy = Join-Path $ProjectRoot "backend\.venv\Scripts\python.exe"
$venvPip = Join-Path $ProjectRoot "backend\.venv\Scripts\pip.exe"

& $venvPy -m pip install --upgrade pip setuptools wheel

$corePythonPkgs = @(
    "fastapi>=0.115.0",
    "uvicorn[standard]>=0.32.0",
    "websockets>=13.0",
    "pydantic>=2.9.0",
    "python-dotenv>=1.0.1",
    "cryptography>=43.0.0",
    "pyyaml>=6.0.2",
    "watchdog>=5.0.0",
    "psutil>=6.0.0",
    "GPUtil>=1.4.0",
    "WMI>=1.5.1",
    "pywin32>=306",
    "pycaw>=20240210",
    "screen-brightness-control>=0.23.0",
    "pyautogui>=0.9.54",
    "mss>=9.0.1",
    "opencv-python>=4.10.0",
    "Pillow>=10.4.0",
    "pyttsx3>=2.98",
    "numpy>=1.26.4",
    "sounddevice>=0.5.0",
    "httpx>=0.27.2",
    "openai>=1.55.0",
    "anthropic>=0.40.0",
    "google-genai>=1.0.0",
    "qrcode[pil]>=8.0",
    "python-multipart>=0.0.17"
)

Write-Host "Installation des paquets Python essentiels..." -ForegroundColor DarkGray
& $venvPip install --prefer-binary @corePythonPkgs

$optionalPythonPkgs = @("aiortc>=1.9.0", "av>=13.0.0", "faster-whisper>=1.1.0", "webrtcvad-wheels>=2.0.14")
foreach ($optPkg in $optionalPythonPkgs) {
    $ErrorActionPreference = "Continue"
    & $venvPip install --prefer-binary $optPkg
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Paquet optionnel '$optPkg' ignore (necessite parfois Visual C++ Build Tools). Copernic reste 100% fonctionnel."
    }
    $ErrorActionPreference = "Stop"
}

if (-not (Test-Path "backend\.env") -and (Test-Path "backend\.env.example")) {
    Copy-Item "backend\.env.example" "backend\.env"
}

# 5. Installation et compilation du Desktop HUD Electron 64 bits (/desktop-hud)
Write-Host "`n[3/6] Installation et build Desktop HUD Electron x64 (/desktop-hud)..." -ForegroundColor White
$desktopDir = Join-Path $ProjectRoot "desktop-hud"
Invoke-NpmInstallClean -WorkingDir $desktopDir
Push-Location $desktopDir
if ($BuildExe) {
    npm run dist:win
} else {
    npm run build
}
Pop-Location

# 6. Configuration Pare-feu Windows (HUD 3000 + Backend/WebRTC/APK 8765-8767)
Write-Host "`n[4/6] Ouverture des ports locaux dans le Pare-feu Windows (3000, 8765-8767)..." -ForegroundColor White
$ErrorActionPreference = "Continue"
foreach ($port in @(3000, 8765, 8766, 8767)) {
    $ruleName = "CopernicAI_Port_$port"
    netsh advfirewall firewall delete rule name="$ruleName" 2>&1 | Out-Null
    netsh advfirewall firewall add rule name="$ruleName" dir=in action=allow protocol=TCP localport=$port | Out-Null
}
$ErrorActionPreference = "Stop"

# 7. Compilation optionnelle de l'APK Android compagnon
if ($BuildApk) {
    Write-Host "`n[5/6] Compilation locale de l'application compagnon Android..." -ForegroundColor White
    Push-Location (Join-Path $ProjectRoot "android-app")
    .\build-apk.ps1
    Pop-Location
} else {
    Write-Host "`n[5/6] Compilation APK ignoree (passez -BuildApk pour generer le .apk)." -ForegroundColor DarkGray
}

# 8. Demarrage automatique Windows (Registre HKCU)
if ($EnableStartup) {
    Write-Host "`n[6/6] Activation du lancement automatique au demarrage de Windows..." -ForegroundColor White
    $batPath = (Resolve-Path (Join-Path $ProjectRoot "start-copernic.bat")).Path
    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "CopernicAI" -Value "`"$batPath`""
} else {
    Write-Host "`n[6/6] Demarrage automatique Windows desactive (configurable dans les parametres HUD)." -ForegroundColor DarkGray
}

Write-Host "`nInstallation reussie ! Double-cliquez sur start-copernic.bat pour demarrer Copernic." -ForegroundColor Green
