import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const desktopDir = path.dirname(__filename);
const repoRoot = path.resolve(desktopDir, '..');
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(cmd, args, cwd) {
  console.log(`[desktop-hud] > ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

// 1. Build the FULL Copernic HUD frontend from the monorepo root into desktop-hud/dist
const outDirRel = path.relative(repoRoot, path.join(desktopDir, 'dist'));
run(npxCmd, ['vite', 'build', '--outDir', outDirRel, '--emptyOutDir'], repoRoot);

// 2. Bundle server.ts (Express + Gemini AI + STT/TTS + Telemetry) into dist-electron/server.cjs
const distElectronDir = path.join(desktopDir, 'dist-electron');
fs.mkdirSync(distElectronDir, { recursive: true });
const serverOutRel = path.relative(repoRoot, path.join(distElectronDir, 'server.cjs'));
run(
  npxCmd,
  [
    'esbuild',
    'server.ts',
    '--bundle',
    '--platform=node',
    '--target=node20',
    '--format=cjs',
    '--external:vite',
    `--outfile=${serverOutRel}`,
  ],
  repoRoot,
);

// 3. Compile Electron main.ts & preload.ts
run(npxCmd, ['tsc', '-p', 'electron/tsconfig.json'], desktopDir);
console.log('[desktop-hud] Build Windows x64 complet : dist/ + dist-electron/server.cjs + dist-electron/main.js');
