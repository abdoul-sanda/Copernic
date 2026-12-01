# Leonardo AI — Assistant Personnel Local Windows (HUD 3D, Compagnon Flottant & Multi-Agents)

**Leonardo AI** est un assistant personnel de bureau modulaire pour **Windows 10/11 (64 bits)**, doté d'une interface HUD épurée `#000000`, d'un **orbe vocal 3D à particules et shaders spectraux WebGL**, d'un **mini compagnon de bureau flottant**, d'un **visualiseur 3D universel interactif** (moteurs d'avion décomposés avec annotations, Terre, ADN, etc.), d'un **gestionnaire de tâches actif**, d'une capture vocale bidirectionnelle sans avertissement intrusif, d'une synthèse vocale système / SAPI5 avec accent anglais en français et phonétique avancée, d'un cerveau Python bas niveau, d'un routeur Multi-API avec failover automatique et d'une application compagnon **Android** (**Wi-Fi WebRTC** + bascule **Bluetooth RFCOMM**).

---

## 🎨 1. Charte Graphique & Identité Visuelle
- **Couleurs Principales :**
  - Fond HUD : Noir absolu `#000000` / Conteneurs sombres `#07090E` et `#090C12`
  - Accent Primaire (Cyan Néon) : `#22D3EE` (cyan-400) / Bordures `#06B6D4`
  - Accent Secondaire (Violet Spectral) : `#A855F7` / `#8B5CF6`
  - Neutre & Typographie : Blanc pur `#FFFFFF`, Ardoise claire `#CBD5E1`, Ardoise sombre `#475569`
- **Typographie :**
  - Titres & HUD : *Outfit* et *Manrope*
  - Code & Télémétrie : *JetBrains Mono* (chiffres tabulaires)

---

## 🚀 2. Installation Directe Windows (Sans Ligne de Commande)

Vous pouvez installer Leonardo AI comme n'importe quelle application Windows officielle :

### Option A — Télécharger l'Installateur Direct `.exe` (Recommandé)
1. Rendez-vous sur la page **Releases** du dépôt GitHub : `https://github.com/<VOTRE-COMPTE>/leonardo-ai/releases`.
2. Téléchargez **`Leonardo AI Setup 1.0.0.exe`**.
3. Double-cliquez sur le fichier téléchargé et suivez l'assistant d'installation Windows classique (*Suivant > Installer > Terminer*).
   - **Raccourci Bureau :** Un raccourci **Leonardo AI** est automatiquement créé sur votre Bureau.
   - **Menu Démarrer :** L'application est ajoutée à votre liste des programmes Windows.
   - **Désinstallation propre en 1 clic :** L'application apparaît officiellement dans vos **Paramètres Windows → Applications → Applications installées**. Cliquez simplement sur *Désinstaller* quand vous le souhaitez.

> **Note :** Une version autonome portable sans installation (**`Leonardo AI 1.0.0.exe`**) est également disponible dans les Releases si vous préférez exécuter l'application sans l'installer.

### Option B — Compiler l'Installateur `.exe` en 1 Clic Localement
Si vous avez cloné le dépôt sur votre PC :
- Double-cliquez simplement sur le fichier **`creer-installateur-exe.bat`** à la racine du projet.
- Le script compile automatiquement l'installateur dans le dossier `desktop-hud\release\Leonardo AI Setup 1.0.0.exe` et vous ouvre directement le dossier dans l'Explorateur Windows.

---

## 💻 3. Prérequis pour Développeurs (Windows 10 / 11 — 64 bits)

Pour exécuter le projet en mode développement ou modifier le code source :
1. **Git for Windows** (`git --version`)
2. **Node.js 20 LTS ou supérieur** (Node 20 / 22 / 24 + `npm`)
3. **Python 3.10 à 3.13 (64 bits)** installé depuis [python.org](https://www.python.org/downloads/) avec l'option **"Add python.exe to PATH"** cochée.
4. *(Optionnel, pour compiler l'APK Android)* **Android Studio / SDK Platform Tools & JDK 17**

---

## 📐 4. Architecture Technique du Dépôt (`leonardo-ai`)

```text
leonardo-ai/
├── src/                        # Interface HUD 3D complète (React 19, TypeScript, Three.js, TailwindCSS)
│   ├── components/
│   │   ├── CopernicOrb.tsx          # Orbe 3D WebGL à particules et shaders dynamiques
│   │   ├── MiniCompanionWidget.tsx  # Mini compagnon flottant reproduisant l'orbe en miniature
│   │   ├── ThreeModelViewer.tsx     # Visualiseur 3D interactif universel (moteur décomposé, Terre, etc.)
│   │   ├── TaskManagerModal.tsx     # Gestionnaire des tâches exécutées et en cours
│   │   ├── ControlCenterModal.tsx   # Centre de contrôle unifié (Voix, API, MCP, Mémoire, Agents)
│   │   └── HudWidgets.tsx           # Dock épuré, notifications et télémétrie masquable
├── server.ts                   # Serveur API unifié (Chat Multi-API streaming, STT/TTS, Télémétrie, Bridge)
├── desktop-hud/                # Application Desktop Windows 64 bits (Electron + NSIS)
│   ├── assets/icon.ico         # Icône officielle Leonardo AI (.ico multi-résolution & .png)
│   ├── generate-icons.mjs      # Générateur automatique des icônes desktop & favicons
│   ├── build-desktop.mjs       # Script de build complet pour l'installateur Windows .exe
│   ├── electron/main.ts        # Fenêtre HUD, permissions micro/caméra/écran, raccourci Ctrl+Espace
│   └── electron-builder.json   # Configuration installateur NSIS (.exe) & portable x64
├── backend/                    # Cerveau Python Windows (FastAPI :8765, psutil/WMI, SAPI5, Whisper, WebRTC)
├── agents/                     # Sous-agents modulaires (.md YAML frontmatter & .json)
├── AGENTS.md                   # Guide d'ajustement pour agents IA autonomes (OpenCode, Claude Code, Cursor)
├── leonardo.manifest.json      # Manifeste machine officiel Leonardo AI
├── .github/workflows/          # Compilation CI/CD automatique de l'installateur Windows .exe
├── creer-installateur-exe.bat  # Compilation locale 1-clic de l'installateur Windows
├── start-leonardo.bat          # Lancement rapide quotidien (Backend Python + Serveur HUD + Electron)
└── setup.ps1                   # Script d'installation automatique Windows (venv, npm, pare-feu)
```

---

## ⚙️ 5. Configuration des Clés API, Voix & Évolutivité

### Prise en charge immédiate des Clés API
- Aucune invite bloquante ne vient entraver l'utilisation. Une clé locale par défaut est initialisée automatiquement.
- Pour renseigner vos clés personnelles : rendez-vous dans **⚙️ Paramètres → API & Modèles**, collez votre clé (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, etc.), puis enregistrez.

### Voix Naturelle avec Accent Anglais & Phonétique
- Leonardo parle français avec un **accent anglais britannique posé** et s'appuie sur la bibliothèque phonétique `src/utils/phoneticPronunciation.ts` pour une prononciation irréprochable des sigles, unités et termes informatiques.
- Vous pouvez basculer d'un clic entre le mode vocal et le mode silencieux/texte seul via l'icône de volume du HUD.

### Visualisation 3D Immédiate
- Dites ou écrivez simplement : *"montre-moi un moteur d'avion"*, *"montre-moi la Terre"*, *"modélise l'ADN"* ou tout autre sujet. Leonardo ouvre instantanément le visualiseur 3D avec vue éclatée décomposée, rotation orbitale et nomenclature des pièces.

---

## ⌨️ 6. Raccourcis Clavier & Utilisation Quotidienne

- **`Ctrl + Espace` (Partout sous Windows) :** Ramène instantanément Leonardo au premier plan et active/désactive l'écoute vocale.
- **Bouton d'activité (Haut / Bas) :** Ouvre le Gestionnaire de Tâches pour inspecter, annuler ou purger les tâches.
- **Bouton étincelle :** Ouvre ou masque le mini compagnon de bureau flottant.
- **Bouton ⚙️ :** Ouvre le Centre de Contrôle complet.

---

## 🗑️ 7. Désinstallation Propre de l'Application

Si vous avez installé Leonardo via l'installateur `.exe` :
1. Ouvrez le **Menu Démarrer** de Windows.
2. Tapez **Paramètres** → **Applications** → **Applications installées**.
3. Recherchez **Leonardo AI**.
4. Cliquez sur **Désinstaller**. L'assistant officiel NSIS supprime tous les binaires et raccourcis de façon 100 % propre.
