import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const desktopDir = path.dirname(__filename);
const repoRoot = path.resolve(desktopDir, '..');
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const nodeCmd = process.execPath;

function run(cmd, args, cwd) {
  console.log(`[desktop-hud] > ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32' && cmd !== nodeCmd,
  });
}

// 0. Generate official Copernic icon assets (assets/icon.png, assets/icon.ico, public/copernic-icon.png)
run(nodeCmd, [path.join(desktopDir, 'generate-icons.mjs')], desktopDir);

// 1. Build the FULL Copernic HUD frontend from the monorepo root into desktop-hud/dist
const outDirRel = path.relative(repoRoot, path.join(desktopDir, 'dist'));
run(npxCmd, ['vite', 'build', '--outDir', outDirRel, '--emptyOutDir'], repoRoot);

// 2. Bundle server.ts (Express + Gemini AI + STT/TTS + Telemetry + Agent Bridge) into dist-electron/server.cjs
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

// 3. Copy official icons into dist-electron/assets/ for packaged runtime access
const srcAssets = path.join(desktopDir, 'assets');
const dstAssets = path.join(distElectronDir, 'assets');
fs.mkdirSync(dstAssets, { recursive: true });
for (const file of ['icon.png', 'icon.ico']) {
  const srcFile = path.join(srcAssets, file);
  if (fs.existsSync(srcFile)) {
    fs.copyFileSync(srcFile, path.join(dstAssets, file));
  }
}

// 4. Compile Electron main.ts & preload.ts
const hasElectronTypes = fs.existsSync(path.join(desktopDir, 'node_modules', 'electron'));
if (hasElectronTypes) {
  run(npxCmd, ['tsc', '-p', 'electron/tsconfig.json'], desktopDir);
} else {
  for (const entry of ['main.ts', 'preload.ts']) {
    run(
      npxCmd,
      [
        'esbuild',
        path.join('desktop-hud/electron', entry),
        '--bundle',
        '--platform=node',
        '--target=node20',
        '--format=cjs',
        '--external:electron',
        `--outfile=${path.relative(repoRoot, path.join(distElectronDir, entry.replace(/\.ts$/, '.js')))}`,
      ],
      repoRoot,
    );
  }
}
console.log('[desktop-hud] Build Windows x64 complet : dist/ + dist-electron/server.cjs + dist-electron/assets/ + dist-electron/main.js');
