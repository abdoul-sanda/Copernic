$ErrorActionPreference = "Stop"
Write-Host "=== Compilation locale de Copernic Companion APK ===" -ForegroundColor Cyan

if (-not (Test-Path "node_modules")) {
    npm install
}

if (-not (Test-Path "android")) {
    npx expo prebuild --platform android --non-interactive
}

Push-Location android
.\gradlew.bat assembleRelease
Pop-Location

$apkSource = "android\app\build\outputs\apk\release\app-release.apk"
$backendDist = "..\backend\dist"
if (-not (Test-Path $backendDist)) {
    New-Item -ItemType Directory -Path $backendDist -Force | Out-Null
}

if (Test-Path $apkSource) {
    Copy-Item $apkSource "$backendDist\copernic-companion.apk" -Force
    Write-Host "APK genere et copie vers backend/dist/copernic-companion.apk" -ForegroundColor Green
} else {
    Write-Warning "APK release introuvable. Verifiez le SDK Android / Gradle."
}
