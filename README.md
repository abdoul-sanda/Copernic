# Copernic AI — Assistant Personnel Local Windows (HUD 3D & Compagnon Android)

**Copernic AI** est un assistant personnel de bureau modulaire pour **Windows 10/11 (64 bits)**, doté d'une interface HUD minimaliste `#000000`, d'un **orbe vocal 3D à particules WebGL**, d'une capture vocale bidirectionnelle (VAD adaptative + transcription Gemini / `faster-whisper`), d'un cerveau Python bas niveau, d'un routeur Multi-API + **OpenCode CLI**, et d'une application compagnon **Android** (**Wi-Fi WebRTC** + bascule **Bluetooth RFCOMM**).

---

## 1. Prérequis Système (Windows 10 / 11 — 64 bits)

Avant d'installer Copernic, assurez-vous d'avoir :
1. **Git for Windows** (`git --version`)
2. **Node.js 20 LTS ou supérieur** (Node 20 / 22 / 24 + `npm`)
3. **Python 3.10 à 3.13 (64 bits)** installé depuis [python.org](https://www.python.org/downloads/) avec l'option **"Add python.exe to PATH"** cochée.
   *(Le simple raccourci Microsoft Store `WindowsApps\python.exe` est automatiquement ignoré par l'installateur.)*
4. *(Optionnel, pour compiler l'APK Android localement)* **Android Studio / SDK Platform Tools & JDK 17**

---

## 2. Architecture du Dépôt (`copernic-ai`)

```text
copernic-ai/
├── src/                        # Interface HUD 3D complète (React 19, TypeScript, Three.js, TailwindCSS)
├── server.ts                   # Serveur API unifié (Chat Multi-API, STT /api/stt, TTS /api/tts, Télémétrie, Agents, QR)
├── desktop-hud/                # Application Desktop Windows 64 bits (Electron + build autonome)
│   ├── build-desktop.mjs       # Build complet : HUD Vite + bundle server.cjs + Electron main/preload
│   ├── electron/main.ts        # Fenêtre HUD, permissions Micro/Caméra, serveur embarqué & raccourci Ctrl+Espace
│   └── electron-builder.json   # Génération installateur NSIS & portable .exe (x64, élévation UAC)
├── backend/                    # Cerveau Python Windows (FastAPI :8765, psutil/WMI/GPUtil, SAPI5, Whisper, WebRTC, RFCOMM)
│   ├── main.py                 # API REST, WebSocket /ws, STT/TTS local & serveur QR
│   ├── voice_engine.py         # Synthèse Windows SAPI5 + lexique phonétique + transcription faster-whisper
│   ├── llm_router.py           # Routeur OpenAI, Anthropic, Gemini, OpenRouter, OpenCode CLI
│   ├── os_control.py           # PowerShell, fichiers, processus, pyautogui, webcam OpenCV, écran MP4
│   ├── telemetry.py            # Télémétrie matérielle temps réel (CPU, RAM, GPU, batterie, disques)
│   ├── webrtc_stream.py        # Flux vidéo webcam/écran & appels vocaux WebRTC
│   ├── bluetooth_rfcomm.py     # Canal Bluetooth RFCOMM de secours hors Wi-Fi
│   └── agent_manager.py        # Surveillance à chaud du dossier /agents
├── android-app/                # Application compagnon Android (.apk) + script build-apk.ps1
├── agents/                     # Sous-agents modulaires (.md YAML frontmatter & .json)
├── setup.ps1                   # Script d'installation automatique Windows (venv, npm, pare-feu, build, startup)
└── start-copernic.bat          # Lancement rapide quotidien (Backend Python + Serveur HUD + Fenêtre Electron)
```

---

## 3. Installation sur Windows (En une commande)

### Étape 1 — Cloner le dépôt
Ouvrez **PowerShell en tant qu'Administrateur**, puis exécutez :

```powershell
git clone https://github.com/<VOTRE-COMPTE>/copernic-ai.git
cd copernic-ai
```

### Étape 2 — Lancer l'installation automatique
Exécutez le script d'installation adapté à votre usage :

- **Installation complète (HUD + Backend Python + Pare-feu + Desktop Electron prêt à lancer) :**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\setup.ps1
  ```

- **Installation + génération des exécutables Windows 64 bits (`.exe` installateur NSIS & portable) + démarrage automatique Windows :**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\setup.ps1 -BuildExe -EnableStartup
  ```

- **Options disponibles pour `setup.ps1` :**
  - `-EnableStartup` : Active le lancement automatique de Copernic à l'ouverture de session Windows (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
  - `-BuildExe` : Compile l'application Desktop Windows 64 bits autonome dans `desktop-hud\release\` (installateur `Copernic AI Setup x.x.x.exe` + version portable `.exe`).
  - `-BuildApk` : Compile l'application compagnon Android `copernic-companion.apk` via `android-app\build-apk.ps1`.

> **Ce que configure `setup.ps1` automatiquement :**
> 1. Élévation UAC (Administrateur) tout en conservant le dossier du projet.
> 2. Installation des dépendances Node.js racine (`npm install` avec bascule propre `--legacy-peer-deps` si besoin).
> 3. Création de l'environnement virtuel Python `backend\.venv` et installation des paquets cœur (`fastapi`, `psutil`, `WMI`, `pywin32`, `pyttsx3`, `opencv-python`, `google-genai`, etc.) puis des paquets optionnels natifs (`aiortc`, `faster-whisper`, `webrtcvad-wheels`).
> 4. Build complet de `desktop-hud` (HUD 3D + serveur embarqué `server.cjs` + Electron main/preload).
> 5. Ouverture des ports locaux **3000** et **8765–8767** dans le Pare-feu Windows.

---

## 4. Configuration des Clés API & Démarrage

### Configurer vos clés (`.env`)
Le script crée automatiquement `.env` à partir de `.env.example` (à la racine et dans `backend\.env`). Renseignez au minimum votre clé Gemini pour les réponses LLM, la synthèse vocale neurale et la transcription audio `/api/stt` :

```env
GEMINI_API_KEY="votre_cle_gemini"
```

Vous pouvez également renseigner **OpenAI**, **Anthropic**, **OpenRouter** ou **OpenCode** directement depuis l'interface : **Paramètres → API & Modèles**.

### Lancer Copernic au quotidien
- **Depuis le dépôt cloné :** double-cliquez sur **`start-copernic.bat`** (démarre le cerveau Python `:8765`, le serveur HUD `:3000` et ouvre la fenêtre Desktop Electron sans bordures).
- **Depuis l'exécutable 64 bits compilé (`-BuildExe`) :** lancez **Copernic AI** depuis le Bureau ou le Menu Démarrer (le serveur interne et les agents embarqués démarrent automatiquement, sans fenêtre console).
- **Raccourci global Windows :** appuyez sur **`Ctrl + Espace`** à tout moment pour ramener Copernic au premier plan et activer/couper le microphone.

---

## 5. Audio, Voix, Paramètres & Appairage Mobile

- **Écoute & Transcription vocale :** À l'activation du microphone, Copernic prononce sa phrase d'accueil (`Welcome Sir` par défaut, personnalisable dans les paramètres) tout en suspendant l'écoute pour éviter tout écho, puis capture vos phrases par détection vocale (VAD) et les transcrit via `/api/stt` (Gemini multimodal ou `faster-whisper` local) avant de vous répondre à l'oral.
- **Voix masculine posée & Dictionnaire de prononciation :** Voix `Charon` par défaut (cadence `0.90x`, hauteur `0.85`), importation d'échantillon vocal personnel (`.wav`, `.mp3`, `.ogg`, `.m4a`) et normalisation phonétique automatique des termes techniques (`OpenCode`, `GitHub`, `WebRTC`, `Bluetooth`, `PowerShell`, extensions de fichiers…) et des mots français/anglais à prononciation non littérale pour **toutes** les voix.
- **Paramètres épurés (6 onglets) :** *Personnalisation & Voix*, *API & Modèles*, *MCP, Plugins & Skills*, *Mémoire & Discussions IA*, *Agents (`.md` / `.json`)* et *Téléphone & QR*.
- **Télémétrie silencieuse :** Affichage en temps réel dans le HUD, avec alerte vocale uniquement si vous le demandez ou en cas de seuil critique (CPU ≥ 90 %, RAM ≥ 92 %, Température ≥ 85 °C, Batterie ≤ 15 % débranchée ou Disque ≥ 92 %).
- **Appairage Android :** Ouvrez **Paramètres → Téléphone & QR** et scannez le QR Code avec votre smartphone pour relier votre téléphone en **Wi-Fi WebRTC** (avec bascule automatique **Bluetooth RFCOMM** et appels vocaux PC ↔ Android).

---

## 6. Dépannage Rapide (Windows)

- **Erreur PowerShell « l'exécution de scripts est désactivée » :** utilisez bien `powershell -ExecutionPolicy Bypass -File .\setup.ps1`.
- **« Python 3.10+ introuvable » alors que Python est installé :** désactivez les alias d'exécution `python.exe` / `python3.exe` du Microsoft Store dans *Paramètres Windows → Applications → Alias d'exécution d'applications*, ou installez Python officiel depuis `python.org` en cochant *Add to PATH*.
- **Copernic ne transcrit pas la voix hors-ligne :** vérifiez qu'une clé `GEMINI_API_KEY` est configurée (ou que `backend\.venv` avec `faster-whisper` est lancé via `start-copernic.bat` et que le pont local `127.0.0.1:8765` est activé dans *Paramètres → Personnalisation & Voix*).
