import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'submission');
const STAGING = path.join(OUT_DIR, 'telegram-smart-photo-search');
const ZIP_PATH = path.join(OUT_DIR, 'telegram-smart-photo-search.zip');

const INCLUDE_FILES = [
  'README.md',
  'package.json',
  '.gitignore',
  '.github/workflows/verify.yml',
  'docs/BRIEF.md',
  'docs/DECISIONS.md',
  'docs/SUBMISSION.md',
  'shared/search-test-cases.json',
  'ios/COMMIT.txt',
  'ios/README.md',
  'ios/changes.patch',
  'video/demo.mp4',
  'video/package.json',
  'video/record.mjs',
  'web/index.html',
  'web/package.json',
  'web/tsconfig.json',
  'web/vite.config.ts',
];

const INCLUDE_DIRS = [
  'web/src',
  'web/public',
  'ios/MediaPickerSmartSearch/Sources',
  'ios/MediaPickerSmartSearch/Tests',
];

const EXTRA_SINGLE = ['ios/MediaPickerSmartSearch/Package.swift'];

function copyFileRel(rel) {
  const src = path.join(ROOT, rel);
  const dst = path.join(STAGING, rel);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required file for submission bundle: ${rel}`);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDirRel(rel) {
  const src = path.join(ROOT, rel);
  const dst = path.join(STAGING, rel);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required directory for submission bundle: ${rel}`);
  }
  fs.cpSync(src, dst, { recursive: true });
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(STAGING, { recursive: true });

for (const f of [...INCLUDE_FILES, ...EXTRA_SINGLE]) {
  copyFileRel(f);
}
for (const d of INCLUDE_DIRS) {
  copyDirRel(d);
}

if (process.platform === 'win32') {
  execFileSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `$ProgressPreference = 'SilentlyContinue'; Compress-Archive -Path '${STAGING}' -DestinationPath '${ZIP_PATH}' -Force`,
  ]);
} else {
  execFileSync('zip', ['-r', ZIP_PATH, 'telegram-smart-photo-search'], { cwd: OUT_DIR });
}

fs.rmSync(STAGING, { recursive: true, force: true });
const stat = fs.statSync(ZIP_PATH);
console.log(`Created ${ZIP_PATH} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
