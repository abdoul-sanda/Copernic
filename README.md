# Copernic AI — Assistant Personnel Local Windows (HUD 3D & Compagnon Android)

**Copernic AI** est un assistant personnel de bureau modulaire pour **Windows 10/11 (64 bits)**, doté d'une interface HUD minimaliste `#000000`, d'un **orbe vocal 3D à particules WebGL**, d'une capture vocale bidirectionnelle (VAD adaptative + transcription Gemini / `faster-whisper`), d'un cerveau Python bas niveau, d'un routeur Multi-API + **OpenCode CLI**, d'automations intelligentes et d'une application compagnon **Android** (**Wi-Fi WebRTC** + bascule **Bluetooth RFCOMM**).

---

## 🚀 1. Installation Directe Windows (Sans Ligne de Commande)

Vous pouvez installer Copernic AI comme n'importe quelle application Windows officielle :

### Option A — Télécharger l'Installateur Direct `.exe` (Recommandé)
1. Rendez-vous sur la page **Releases** du dépôt GitHub : `https://github.com/<VOTRE-COMPTE>/copernic-ai/releases`.
2. Téléchargez **`Copernic AI Setup 1.0.0.exe`**.
3. Double-cliquez sur le fichier téléchargé et suivez l'assistant d'installation Windows classique (*Suivant > Installer > Terminer*).
   - **Raccourci Bureau :** Un raccourci **Copernic AI** est automatiquement créé sur votre Bureau.
   - **Menu Démarrer :** L'application est ajoutée à votre liste des programmes Windows.
   - **Désinstallation facile en 1 clic :** L'application apparaît officiellement dans vos **Paramètres Windows → Applications → Applications installées** (ou *Panneau de configuration → Programmes et fonctionnalités*). Cliquez simplement sur *Désinstaller* quand vous le souhaitez.

> **Note :** Une version autonome portable sans installation (**`Copernic AI 1.0.0.exe`**) est également disponible dans les Releases si vous préférez exécuter l'application sans l'installer.

### Option B — Compiler l'Installateur `.exe` en 1 Clic Localement
Si vous avez cloné le dépôt sur votre PC :
- Double-cliquez simplement sur le fichier **`creer-installateur-exe.bat`** à la racine du projet.
- Le script compile automatiquement l'installateur dans le dossier `desktop-hud\release\Copernic AI Setup 1.0.0.exe` et vous ouvre directement le dossier dans l'Explorateur Windows.

---

## 2. Prérequis pour Développeurs (Windows 10 / 11 — 64 bits)

Pour exécuter le projet en mode développement ou modifier le code source :
1. **Git for Windows** (`git --version`)
2. **Node.js 20 LTS ou supérieur** (Node 20 / 22 / 24 + `npm`)
3. **Python 3.10 à 3.13 (64 bits)** installé depuis [python.org](https://www.python.org/downloads/) avec l'option **"Add python.exe to PATH"** cochée.
4. *(Optionnel, pour compiler l'APK Android)* **Android Studio / SDK Platform Tools & JDK 17**

---

## 3. Architecture du Dépôt (`copernic-ai`)

```text
copernic-ai/
├── src/                        # Interface HUD 3D complète (React 19, TypeScript, Three.js, TailwindCSS)
├── server.ts                   # Serveur API unifié (Chat Multi-API, STT /api/stt, TTS /api/tts, Télémétrie, Agents, QR)
├── desktop-hud/                # Application Desktop Windows 64 bits (Electron + build autonome + icône)
│   ├── assets/icon.ico         # Icône officielle Copernic AI (.ico multi-résolution & .png)
│   ├── generate-icons.mjs      # Générateur automatique des icônes desktop & favicon
│   ├── build-desktop.mjs       # Build complet : icônes + HUD Vite + server.cjs + Electron main/preload
│   ├── electron/main.ts        # Fenêtre HUD, permissions Micro/Caméra/Écran, AppUserModelId, Ctrl+Espace
│   └── electron-builder.json   # Configuration installateur NSIS (.exe) & portable x64
├── backend/                    # Cerveau Python Windows (FastAPI :8765, psutil/WMI/GPUtil, SAPI5, Whisper, WebRTC, RFCOMM)
│   ├── main.py                 # API REST, WebSocket /ws, STT/TTS local & serveur QR
│   ├── voice_engine.py         # Synthèse Windows SAPI5 + num2words + accent anglais en français + faster-whisper
│   ├── llm_router.py           # Routeur OpenAI, Anthropic, Gemini, OpenRouter, OpenCode CLI
│   ├── os_control.py           # PowerShell, fichiers, processus, pyautogui, webcam OpenCV, écran MP4
│   ├── telemetry.py            # Télémétrie matérielle temps réel (CPU, RAM, GPU, batterie, disques)
│   ├── webrtc_stream.py        # Flux vidéo webcam/écran & appels vocaux WebRTC
│   └── bluetooth_rfcomm.py     # Canal Bluetooth RFCOMM de secours hors Wi-Fi
├── android-app/                # Application compagnon Android (.apk) + script build-apk.ps1
├── agents/                     # Sous-agents modulaires (.md YAML frontmatter & .json)
├── AGENTS.md                   # Instructions structurées pour agents IA / bots (OpenCode, Claude Code, etc.)
├── copernic.manifest.json      # Manifeste machine + API Agent Bridge (/api/agent-bridge/*)
├── .github/workflows/          # Compilation CI/CD automatique de l'installateur Windows .exe
├── creer-installateur-exe.bat  # Compilation locale 1-clic de l'installateur Windows
├── start-copernic.bat          # Lancement rapide quotidien (Backend Python + Serveur HUD + Electron)
└── setup.ps1                   # Script d'installation automatique Windows (venv, npm, pare-feu)
```

---

## 4. Configuration des Clés API, Voix & Évolutivité Agents/Bots

### Configurer vos clés API
1. **Directement dans l'application :** Cliquez sur l'icône **⚙️ (Paramètres) → API & Modèles**, collez votre clé `GEMINI_API_KEY` (format `AIzaSy...`), `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` ou `OPENCODE_API_KEY`, puis cliquez sur **Enregistrer les clés API**.
   - Les clés sont nettoyées (espaces/guillemets retirés), sauvegardées immédiatement dans votre session, persistées dans `backend/data/api_keys.json` et synchronisées dans `.env`, avec **bascule automatique (failover)** entre fournisseurs.
2. **Ou via le fichier `.env` :** À la racine du projet ou dans votre dossier utilisateur :
   ```env
   GEMINI_API_KEY="AIzaSy..."
   OPENROUTER_API_KEY="sk-or-v1-..."
   ```

### Voix avec Accent Anglais, Diction & Actions Système
- **Accent Anglais en Français & Diction avancée :** Par défaut, Copernic parle français avec un **accent anglais britannique posé** (style *Charon* / gentleman) et utilise `src/utils/phoneticPronunciation.ts` ainsi que `num2words` côté Python pour prononcer clairement les chiffres, unités (`°C`, `%`, `Go`), sigles (`WebRTC`, `OpenCode`, `GitHub`) et mots irréguliers.
- **Écoute vocale bidirectionnelle :** Cliquez sur le microphone (ou faites `Ctrl + Espace`). Copernic prononce sa formule d'accueil sans entendre son propre écho, puis écoute votre voix en temps réel.
- **Actions réelles & Modifiable par d'autres Agents IA :**
  - **OpenCode CLI :** Tapez ou dites `/opencode <tâche>` pour analyser et exécuter des opérations sur vos dépôts.
  - **Pont Agent & Bots (`AGENTS.md` + `/api/agent-bridge/*`) :** Les bots et agents externes (OpenCode, Claude Code, Cursor) peuvent inspecter `copernic.manifest.json` et patcher les modules autorisés avec sauvegarde automatique `.bak`.
  - **Télémétrie strictement sur demande :** Copernic ne déclenche **aucune** alerte CPU/température spontanée et ne commente l'état matériel que si vous l'interrogez expressément.

---

## 5. Raccourcis Clavier & Utilisation Quotidienne

- **`Ctrl + Espace` (Partout sous Windows) :** Ramène instantanément la fenêtre Copernic au premier plan et active/coupe le microphone.
- **Double-clic sur l'Orbe 3D :** Ouvre le panneau de transcription et d'historique des dialogues.
- **Molette sur l'Orbe 3D :** Ajuste le niveau d'amplitude et de sensibilité vocale.
- **Bouton ⚙️ (Haut droite) :** Ouvre le Centre de Contrôle complet (Voix, API, Plugins, Automatisations, Mémoire, Agents, Android).
- **Bouton 📱 (Haut droite) :** Affiche le QR Code pour relier votre smartphone Android en Wi-Fi / Bluetooth.

---

## 6. Désinstallation Propre de l'Application

Si vous avez installé Copernic via l'installateur `.exe` :
1. Ouvrez le **Menu Démarrer** de Windows.
2. Tapez **Paramètres** → **Applications** → **Applications installées**.
3. Recherchez **Copernic AI**.
4. Cliquez sur les trois petits points `...` puis sur **Désinstaller**.
5. L'assistant officiel NSIS supprime tous les binaires, les raccourcis Bureau et Menu Démarrer de façon 100 % propre.
