# AGENTS.md — Guide de Modification pour Agents IA & Bots (OpenCode, Claude Code, Codex, Cursor)

Ce dépôt est conçu pour être **modifié, ajusté et étendu proprement** par des agents IA autonomes ou des bots locaux sans casser l'architecture existante.

## 1. Règles Fondamentales de Comportement Leonardo
1. **Silence matériel proactif** : Leonardo ne doit **jamais** déclencher d'alerte ou parler de lui-même en cas de hausse CPU, RAM, température GPU ou batterie. Il ne répond sur le matériel que sur demande explicite.
2. **Voix & Diction** : Par défaut (`accentMode: 'english'`), Leonardo parle français avec un **accent anglais britannique posé** et s'appuie sur `src/utils/phoneticPronunciation.ts` (web/Node) et `backend/voice_engine.py` (`num2words`, Windows SAPI5).
3. **Sécurité des secrets** : Ne jamais commiter ni exposer `.env` ou `backend/data/api_keys.json`.

## 2. Cartographie Modulaire du Code
- **Frontend HUD & Composants React** :
  - `src/App.tsx` — État global HUD, appels API (`/api/chat`, `/api/tts`, `/api/stt`), capture micro VAD, gestionnaire de tâches et visualiseur 3D.
  - `src/components/CopernicOrb.tsx` — Orbe 3D Three.js/WebGL réactif à la souris et à l'amplitude vocale.
  - `src/components/MiniCompanionWidget.tsx` — Mini compagnon de bureau flottant avec shaders spectraux Three.js.
  - `src/components/ThreeModelViewer.tsx` — Visualiseur 3D universel (moteur d'avion décomposé, Terre, etc.).
  - `src/components/TaskManagerModal.tsx` — Panneau du gestionnaire de tâches interactif.
  - `src/components/ControlCenterModal.tsx` — Centre de contrôle (Personnalisation & Voix, API & Modèles, MCP/Plugins/Skills, Automations, Mémoire, Agents, Téléphone & QR).
  - `src/components/HudWidgets.tsx` — Widgets périphériques, notifications et drawer de transcription.
  - `src/components/OnboardingWizard.tsx` — Assistant permissions Windows (5 étapes + Electron IPC).
  - `src/utils/phoneticPronunciation.ts` — Bibliothèque de prononciation, diction, unités et accent anglais.
  - `src/utils/copernicEngine.ts` — Routage agents, parseur `.md`/`.json`, prompts, dynamique d'orbe.
- **Serveur API & Pont Agent (Node / Express)** :
  - `server.ts` — API REST (`:3000`), routage Multi-API avec failover (`google` → `openrouter` → `openai` → `anthropic` → `opencode`), TTS/STT, persistance `.env`/`backend/data/`, et **Agent Bridge API**.
- **Backend Windows Bas Niveau (Python FastAPI `:8765`)** :
  - `backend/main.py` — API locale Windows, WMI, contrôle système, capture webcam/écran.
  - `backend/voice_engine.py` — Synthèse vocale SAPI5 + diction `num2words` + sélection voix anglaise/française.
  - `backend/windows_system.py` — Commandes PowerShell, UAC, volume, luminosité, processus.
- **Application Desktop Windows `.exe` (Electron + NSIS)** :
  - `desktop-hud/generate-icons.mjs` — Génère l'icône officielle (`assets/icon.ico`, `assets/icon.png`, `public/leonardo-icon.png`).
  - `desktop-hud/electron/main.ts` & `preload.ts` — Fenêtre HUD, `AppUserModelId`, raccourci `Ctrl+Space`, permissions OS (`media`, `display-capture`, `notifications`, `desktopCapturer`).
  - `desktop-hud/electron-builder.json` — Configuration installateur `.exe` NSIS (raccourci Bureau + Menu Démarrer + Désinstallateur Windows) & Portable.
- **Agents Modulaires** :
  - `agents/*.md` ou `agents/*.json` — Ajoutés à chaud via fichier ou `/api/agents/import`.

## 3. Pont de Modification Automatisée (Agent Bridge HTTP)
Lorsque le serveur local Leonardo tourne (`http://127.0.0.1:3000`) :
- `GET /api/agent-bridge/manifest` — Retourne le manifeste d'architecture, la liste des agents actifs et les racines éditables.
- `GET /api/agent-bridge/file?path=src/utils/phoneticPronunciation.ts` — Lit n'importe quel fichier autorisé du dépôt.
- `POST /api/agent-bridge/patch` — Écrit un fichier avec sauvegarde automatique `.bak` dans `backend/data/backups/`.
  - Corps JSON : `{ "path": "agents/mon-agent.md", "content": "...", "backup": true }`
  - Accès restreint à `localhost` (`127.0.0.1` / `::1`) ou en-tête `x-copernic-bridge-token` si `COPERNIC_BRIDGE_TOKEN` est défini.
  - Fichiers protégés en lecture/écriture : `.env`, `api_keys.json`, `node_modules`, `.git`, `dist/`, `release/`.

## 4. Commandes de Vérification Obligatoires après Modification
```bash
npx --yes tsx --test src/utils/copernicEngine.test.ts
npm run lint
npm run build
```
Pour régénérer le package desktop Windows `.exe` :
```bash
cd desktop-hud && npm run dist:win
```
