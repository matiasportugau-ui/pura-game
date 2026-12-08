import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rootDir = process.cwd();
const dialoguePath = path.join(rootDir, 'content', 'i18n', 'dialogue', 'es-UY.json');
const outDir = path.join(rootDir, 'assets', 'voice', 'es-UY');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pura-isabela-'));
const voice = 'Isabela (Enhanced)';
const gates = [
  ['capture.error', 0],
  ['capture.correct', 1],
  ['martin.trip', 0]
];

const doc = JSON.parse(fs.readFileSync(dialoguePath, 'utf8'));
const groups = doc.groups;
if (!groups || typeof groups !== 'object') {
  throw new Error('es-UY dialogue is missing groups');
}

fs.mkdirSync(outDir, { recursive: true });

const files = [];
const measured = [];

for (const [group, lines] of Object.entries(groups)) {
  if (!/^[a-z0-9_]+(?:\.[a-z0-9_]+)*$/.test(group)) {
    throw new Error(`Unsafe dialogue group id: ${group}`);
  }
  if (!Array.isArray(lines)) {
    throw new Error(`Dialogue group ${group} is not an array`);
  }
  lines.forEach((text, variantIndex) => {
    if (typeof text !== 'string' || text.trim() === '') {
      throw new Error(`Empty line ${group}[${variantIndex}]`);
    }
    const base = `${group.replaceAll('.', '-')}-${String(variantIndex).padStart(2, '0')}`;
    const aiff = path.join(tmpDir, `${base}.aiff`);
    const m4a = path.join(outDir, `${base}.m4a`);
    execFileSync('say', ['-v', voice, '-o', aiff, text], { stdio: 'pipe' });
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        aiff,
        '-c:a',
        'aac_at',
        '-b:a',
        '64k',
        '-ac',
        '1',
        '-ar',
        '22050',
        m4a
      ],
      { stdio: 'pipe' }
    );
    fs.unlinkSync(aiff);
    const info = execFileSync('afinfo', [m4a], { encoding: 'utf8' });
    const duration = Number(info.match(/estimated duration:\s+([0-9.]+)/)?.[1]);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(`No duration for ${base}.m4a`);
    }
    files.push(`${base}.m4a`);
    measured.push({ file: `${base}.m4a`, group, variantIndex, duration, bytes: fs.statSync(m4a).size });
  });
}

files.sort();
const indexDoc = {
  locale: 'es-UY',
  voice,
  files
};
fs.writeFileSync(path.join(outDir, 'index.json'), `${JSON.stringify(indexDoc, null, 2)}\n`);
fs.rmSync(tmpDir, { recursive: true, force: true });
execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'normalize-voice-es-uy.mjs')], {
  stdio: 'inherit'
});

const over = measured.filter((row) => row.duration >= 2.5);
const gateRows = gates.map(([group, variantIndex]) => {
  const row = measured.find((item) => item.group === group && item.variantIndex === variantIndex);
  if (!row) throw new Error(`Missing gate ${group}[${variantIndex}]`);
  return row;
});
const max = measured.reduce((best, row) => (row.duration > best.duration ? row : best), measured[0]);
const bytes = measured.reduce((sum, row) => sum + row.bytes, 0);

console.log(
  JSON.stringify(
    {
      count: measured.length,
      bytes,
      max,
      gates: gateRows,
      over2_5: over
    },
    null,
    2
  )
);

if (gateRows.some((row) => row.duration >= 2.5)) {
  process.exitCode = 2;
}
