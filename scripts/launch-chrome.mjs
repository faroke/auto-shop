#!/usr/bin/env node
// Lance un navigateur Chromium-based avec --remote-debugging-port pour que le
// MCP puisse s'y attacher via CDP. Utilise un user-data-dir dédié pour ne pas
// polluer le profil principal de l'utilisateur.
//
// Marche sur Windows / macOS / Linux. La registry des chemins est éditable
// ci-dessous — ajouter une entrée pour ton OS/navigateur si pas listé.
// Override possible via env: BROWSER_BIN=/chemin/vers/binaire.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROFILE_DIR = resolve(__dirname, '..', 'data', 'profile');
const DEBUG_PORT = 9222;

// Registry des chemins de binaires Chromium-based, par plateforme et navigateur.
// L'ordre des navigateurs dans BROWSER_ORDER détermine la priorité de recherche.
const REGISTRY = {
  win32: {
    brave: [
      '$ProgramFiles\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      '$ProgramFiles(x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      '$LOCALAPPDATA\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    ],
    chrome: [
      '$ProgramFiles\\Google\\Chrome\\Application\\chrome.exe',
      '$ProgramFiles(x86)\\Google\\Chrome\\Application\\chrome.exe',
      '$LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe',
    ],
    edge: [
      '$ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe',
      '$ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ],
  },
  darwin: {
    brave: ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'],
    chrome: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    edge: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
    chromium: ['/Applications/Chromium.app/Contents/MacOS/Chromium'],
  },
  linux: {
    brave: [
      '/usr/bin/brave-browser',
      '/usr/bin/brave',
      '/snap/bin/brave',
      '/opt/brave.com/brave/brave-browser',
    ],
    chrome: [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/opt/google/chrome/chrome',
    ],
    chromium: [
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    ],
  },
};

const BROWSER_ORDER = ['brave', 'chrome', 'edge', 'chromium'];

function expandPath(p) {
  return p
    .replace(/\$ProgramFiles\(x86\)/gi, process.env['ProgramFiles(x86)'] ?? '')
    .replace(/\$ProgramFiles/gi, process.env.ProgramFiles ?? '')
    .replace(/\$LOCALAPPDATA/gi, process.env.LOCALAPPDATA ?? '')
    .replace(/\$HOME/gi, process.env.HOME ?? process.env.USERPROFILE ?? '');
}

function findBrowser() {
  const override = process.env.BROWSER_BIN;
  if (override) {
    if (!existsSync(override)) {
      console.error(`BROWSER_BIN défini mais introuvable: ${override}`);
      process.exit(1);
    }
    return { path: override, name: 'BROWSER_BIN' };
  }

  const reg = REGISTRY[process.platform];
  if (!reg) {
    console.error(`Plateforme "${process.platform}" non listée dans la registry.`);
    console.error('Définis BROWSER_BIN=/chemin/vers/binaire pour bypasser, ou édite scripts/launch-chrome.mjs.');
    process.exit(1);
  }

  for (const name of BROWSER_ORDER) {
    for (const raw of reg[name] ?? []) {
      const expanded = expandPath(raw);
      if (expanded && existsSync(expanded)) {
        return { path: expanded, name };
      }
    }
  }

  console.error(`Aucun navigateur Chromium-based trouvé pour ${process.platform}.`);
  console.error('Installe Brave/Chrome/Edge/Chromium, ou définis BROWSER_BIN=/chemin/vers/binaire.');
  process.exit(1);
}

function main() {
  if (!existsSync(PROFILE_DIR)) {
    mkdirSync(PROFILE_DIR, { recursive: true });
  }

  const { path: binary, name } = findBrowser();
  console.log(`Lancement de ${name} sur le port ${DEBUG_PORT}...`);
  console.log(`  Binaire: ${binary}`);
  console.log(`  Profil:  ${PROFILE_DIR}`);
  console.log(`  CDP:     http://localhost:${DEBUG_PORT}`);
  console.log('');
  console.log('Garde cette fenêtre ouverte tant que tu utilises le MCP.');

  const child = spawn(
    binary,
    [
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${PROFILE_DIR}`,
      '--no-first-run',
      '--no-default-browser-check',
    ],
    { stdio: 'inherit' }
  );

  child.on('error', (err) => {
    console.error('Échec du lancement du navigateur:', err.message);
    process.exit(1);
  });
  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

main();
