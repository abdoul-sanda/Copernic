# Copernic AI — Assistant Personnel Local Windows, HUD 3D & Compagnon Android

**Copernic AI** est un assistant personnel de bureau entièrement local, modulaire et extensible pour **Windows 11**, conçu autour d'un HUD futuriste minimaliste `#000000` doté d'un **orbe vocal 3D à particules WebGL**, d'un cerveau Python multi-agents, d'un routeur Multi-API + **OpenCode CLI**, et d'une application compagnon **Android** à double protocole (**Wi-Fi WebRTC** + **Bluetooth RFCOMM**).

---

## 1. Vision UX & Identité Visuelle

L'interface de Copernic supprime tout bruit visuel superflu :
- **Focus central absolu :** L'orbe 3D à particules (nuage sphérique dense aux pôles et ondulant en temps réel selon la voix SAPI5 / microphone VAD) occupe le centre d'un canevas noir absolu (`#000000`).
- **Périphérie HUD non-intrusive :** Date, horloge en secondes, état Multi-API/Mobile, télémétrie matérielle (`psutil`/WMI/GPUtil), notifications et appairage QR Code sont répartis aux quatre angles.
- **Tiroir rétractable :** La console de transcription et les logs `opencode` restent masqués au repos et s'ouvrent à la demande.

### Charte Graphique (Design System)

| Rôle | Couleur | Code HEX | Usage |
| :--- | :--- | :--- | :--- |
| **Canvas Dominant** | Noir Absolu (Obsidian HUD) | `#000000` | Fond plein écran HUD Desktop & Mobile |
| **Surface Structurelle** | Gris Nuit Profond | `#07090E` | Panneaux télémétrie, tiroir console, modales |
| **Primary** | Spectral Ice | `#38BDF8` | Crêtes lumineuses de l'orbe, focus, états actifs |
| **Secondary** | Deep Violet | `#8B5CF6` | Ondes profondes de l'orbe, liaison Bluetooth |
| **Tertiary** | Pure Signal White | `#F8FAFC` | Actions primaires, typographie haute lisibilité |

**Typographie (Règle 2+1) :**
- **Headline :** `Outfit` (600–700)
- **Body :** `Manrope` (400–600)
- **Télémétrie & Logs :** `JetBrains Mono` (`tabular-nums`)

---

## 2. Architecture Technique & Schéma UML (Mermaid.js)

```mermaid
flowchart TB
  subgraph WIN["Windows 11 Desktop (Electron + Python)"]
    HUD["Desktop HUD Electron\n(React + Three.js Orb #000000)"]
    API["FastAPI Brain (:8765)\nWebSocket / REST / QR Server"]
    VOICE["Voice Engine\nSAPI5 TTS + faster-whisper VAD"]
    OS["OS & Hardware Control\nPowerShell, psutil, mss, OpenCV, ffmpeg"]
    AGENTS["Agent Manager\nWatchdog /agents/*.md & *.json"]
    ROUTER["Multi-API Router\nOpenAI · Anthropic · Gemini · OpenRouter · OpenCode CLI"]
  end

  subgraph MOBILE["Android Companion (.apk)"]
    APP["Copernic Mobile HUD\nMini-Orb + Voice Call + Remote Screen"]
    WIFI["Wi-Fi Link\nWebSocket + aiortc WebRTC"]
    BT["Bluetooth Fallback\nRFCOMM Socket (Ch 4)"]
  end

  HUD <-->|WebSocket + REST| API
  API --> VOICE
  API --> OS
  API --> AGENTS
  AGENTS --> ROUTER
  APP <-->|Primary High-Speed| WIFI
  WIFI <-->|Video/Audio/Telemetry| API
  APP <-.->|Failover Offline| BT
  BT <-.->|Commands/Alerts| API
```

---

## 3. Structure du Dépôt Monorepo (`copernic-ai`)

```text
copernic-ai/
├── backend/                  # Cerveau Python 3.11+ (FastAPI, aiortc, Whisper, SAPI5, RFCOMM)
│   ├── main.py               # API REST, WebSocket /ws, serveur QR & hébergement APK
│   ├── llm_router.py         # Routeur OpenAI, Anthropic, Gemini, OpenRouter, OpenCode Zen + CLI
│   ├── voice_engine.py       # Synthèse vocale Windows SAPI5 + STT local faster-whisper VAD
│   ├── os_control.py         # PowerShell, fichiers, processus, pyautogui, webcam, écran MP4
│   ├── telemetry.py          # Télémétrie temps réel psutil / WMI / GPUtil
│   ├── webrtc_stream.py      # Flux vidéo WebRTC webcam & Desktop + appel vocal mobile
│   ├── bluetooth_rfcomm.py   # Serveur Bluetooth RFCOMM Windows (bascule hors-Wi-Fi)
│   ├── agent_manager.py      # Watchdog sur /agents (.md YAML frontmatter & .json)
│   └── windows_system.py     # UAC, pare-feu netsh, registre démarrage, coffre Fernet
├── desktop-hud/              # Application Windows Electron + React + Three.js (.exe)
│   ├── electron/main.ts      # Fenêtre frameless #000000, raccourci Ctrl+Espace, LoginItem
│   └── electron-builder.json # Packaging NSIS / Portable x64 avec élévation UAC
├── android-app/              # Application compagnon Android Expo / React Native (.apk)
│   ├── App.tsx               # Interface noire, mini-orbe, appels vocaux, webcam & écran PC
│   ├── src/services/BluetoothBridge.ts
│   └── build-apk.ps1         # Script local de compilation APK vers backend/dist/
├── agents/                   # Sous-agents modulaires surveillés à chaud
│   ├── orchestrator-core.md
│   ├── system-admin.md
│   ├── opencode-architect.md
│   ├── vision-inspector.md
│   └── media-controller.json
├── setup.ps1                 # Installation automatisée Windows (venv, npm, pare-feu, startup)
└── start-copernic.bat        # Lancement en un clic (Backend + Desktop HUD)
```

---

## 4. Installation, Configuration & Déploiement Windows

### Installation en une commande (PowerShell Administrateur)
```powershell
git clone https://github.com/votre-compte/copernic-ai.git
cd copernic-ai
powershell -ExecutionPolicy Bypass -File .\setup.ps1 -EnableStartup
```

Options disponibles de `setup.ps1` :
- `-EnableStartup` : Inscrit Copernic au démarrage automatique de Windows (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
- `-BuildExe` : Compile l'installateur Windows `.exe` via `electron-builder`.
- `-BuildApk` : Compile l'application compagnon Android `.apk` dans `backend/dist/copernic-companion.apk`.

### Lancement quotidien
Double-cliquez sur **`start-copernic.bat`** (ou utilisez le raccourci global **`Ctrl + Espace`** une fois lancé).

### Appairage Android par QR Code
1. Ouvrez **Paramètres → Téléphone & QR** dans l'interface HUD.
2. Scannez le QR Code depuis votre smartphone Android pour ouvrir la page de téléchargement locale de `copernic-companion.apk` et injecter automatiquement l'IP locale, l'adresse MAC Bluetooth et le jeton sécurisé.
3. En cas de perte de réseau Wi-Fi, l'application mobile bascule automatiquement sur le canal **Bluetooth RFCOMM**, et permet les appels vocaux bidirectionnels PC ↔ Android.

### Synthèse vocale posée, lexique phonétique & Télémétrie intelligente
- **Voix masculine posée par défaut :** Copernic utilise `Charon` (Gemini Neural TTS) ou une voix masculine SAPI5 ralentie (`0.90x`, hauteur `0.85`), avec importation optionnelle de votre propre échantillon vocal dans **Paramètres → Général & Voix**.
- **Lexique phonétique intégré :** Les termes techniques anglais (`OpenCode`, `GitHub`, `Bluetooth`, `WebRTC`, `FastAPI`, `PowerShell`, etc.) sont automatiquement normalisés pour une prononciation naturelle en français.
- **Télémétrie silencieuse :** Copernic ne lit jamais vos métriques matérielles à voix haute sauf si vous les demandez ou si un seuil critique est atteint (CPU ≥ 90 %, RAM ≥ 92 %, Température ≥ 85 °C, Batterie ≤ 15 % débranchée ou Disque ≥ 92 %).
- **Compatibilité Windows 11 :** `setup.ps1` gère automatiquement l'élévation UAC dans le dossier du projet, Node.js 24 / npm 11, Python 3.11–3.13 (avec installation graduelle des paquets natifs optionnels) et l'ouverture des ports `3000` et `8765–8767`.

