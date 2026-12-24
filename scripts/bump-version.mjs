#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const mode = (process.argv[2] || 'patch').toLowerCase();
if (!['patch', 'minor', 'major'].includes(mode)) {
  console.error('Usage: node scripts/bump-version.mjs [patch|minor|major]');
  process.exit(1);
}

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const current = String(pkg.version || '1.0.0').replace(/^v/i, '');
const parts = current.split('.').map((n) => parseInt(n, 10) || 0);
while (parts.length < 3) parts.push(0);

if (mode === 'major') {
  parts[0] += 1;
  parts[1] = 0;
  parts[2] = 0;
} else if (mode === 'minor') {
  parts[1] += 1;
  parts[2] = 0;
} else {
  parts[2] += 1;
}

const next = `${parts[0]}.${parts[1]}.${parts[2]}`;
pkg.version = next;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

const replaceInFile = (rel, replacer) => {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) return;
  const before = fs.readFileSync(full, 'utf8');
  const after = replacer(before);
  if (after !== before) fs.writeFileSync(full, after, 'utf8');
};

replaceInFile('src/version.ts', (s) =>
  s.replace(/export const APP_VERSION = '[^']+';/, `export const APP_VERSION = '${next}';`)
);
replaceInFile('vite.config.ts', (s) =>
  s.replace(/'\d+\.\d+\.\d+'/g, `'${next}'`)
);
replaceInFile('install.sh', (s) =>
  s
    .replace(/^# (?:NEXORA|BasePanel).*v\d+\.\d+\.\d+/m, `# NEXORA Interactive Enterprise Installer v${next}`)
    .replace(/^PANEL_VERSION="\d+\.\d+\.\d+"/m, `PANEL_VERSION="${next}"`)
);
replaceInFile('README.md', (s) =>
  s.replace(/^# (?:NEXORA|BasePanel) \(v\d+\.\d+\.\d+\)/m, `# NEXORA (v${next})`)
);
replaceInFile('backend/schema.sql', (s) =>
  s.replace(/^-- (?:NEXORA|BasePanel) v\d+\.\d+\.\d+/m, `-- NEXORA v${next}`)
);
replaceInFile('.env.example', (s) =>
  s.replace(/^# (?:NEXORA|BasePanel) v\d+\.\d+\.\d+/m, `# NEXORA v${next}`)
);

console.log(`Bumped NEXORA version: v${current} -> v${next} (${mode})`);
