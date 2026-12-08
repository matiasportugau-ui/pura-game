import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rootDir = process.cwd();
const dialoguePath = path.join(rootDir, 'content', 'i18n', 'dialogue', 'es-UY.json');
const voiceDir = path.join(rootDir, 'assets', 'voice', 'es-UY');
const targetDb = -1;
const toleranceDb = 0.3;
const gateFiles = new Set([
  'capture-error-00.m4a',
  'capture-correct-01.m4a',
  'martin-trip-00.m4a'
]);

function run(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${cmd} failed\n${result.stderr || result.stdout}`);
  }
  return `${result.stdout || ''}\n${result.stderr || ''}`;
}

function peakDb(filePath) {
  const text = run('ffmpeg', [
    '-hide_banner',
    '-i',
    filePath,
    '-af',
    'volumedetect',
    '-f',
    'null',
    '-'
  ]);
  const match = text.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
  if (!match) {
    throw new Error(`No sample peak for ${path.basename(filePath)}`);
  }
  return Number(match[1]);
}

function durationSeconds(filePath) {
  const text = run('afinfo', [filePath]);
  const duration = Number(text.match(/estimated duration:\s+([0-9.]+)/)?.[1]);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error(`No duration for ${path.basename(filePath)}`);
  }
  return duration;
}

function encode(sourcePath, destPath, gainDb) {
  run('ffmpeg', [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    sourcePath,
    '-af',
    `volume=${gainDb.toFixed(3)}dB`,
    '-c:a',
    'aac_at',
    '-b:a',
    '64k',
    '-ac',
    '1',
    '-ar',
    '22050',
    destPath
  ]);
}

const doc = JSON.parse(fs.readFileSync(dialoguePath, 'utf8'));
const groups = doc.groups;
if (!groups || typeof groups !== 'object') {
  throw new Error('es-UY dialogue is missing groups');
}

const clips = [];
for (const [group, lines] of Object.entries(groups)) {
  if (!Array.isArray(lines)) throw new Error(`Dialogue group ${group} is not an array`);
  lines.forEach((text, variantIndex) => {
    if (typeof text !== 'string' || text.length === 0) {
      throw new Error(`Empty line ${group}[${variantIndex}]`);
    }
    const file = `${group.replaceAll('.', '-')}-${String(variantIndex).padStart(2, '0')}.m4a`;
    clips.push({
      file,
      group,
      variantIndex,
      sha256: createHash('sha256').update(text, 'utf8').digest('hex'),
      source: path.join(voiceDir, file)
    });
  });
}

const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pura-voice-peak-'));
try {
  for (const clip of clips) {
    if (!fs.existsSync(clip.source)) throw new Error(`Missing ${clip.file}`);
    fs.copyFileSync(clip.source, path.join(backupDir, clip.file));
  }

  const lines = [];
  let rewritten = 0;
  for (const clip of clips) {
    const backup = path.join(backupDir, clip.file);
    const before = durationSeconds(backup);
    let peak = peakDb(backup);
    let gain = targetDb - peak;
    if (Math.abs(gain) > toleranceDb) {
      const tempPath = path.join(backupDir, `${clip.file}.norm.m4a`);
      const bestPath = path.join(backupDir, `${clip.file}.best.m4a`);
      let bestPeak = null;
      let lowGain = null;
      let highGain = null;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        encode(backup, tempPath, gain);
        peak = peakDb(tempPath);
        const duration = durationSeconds(tempPath);
        if (gateFiles.has(clip.file) && duration >= 2.5) {
          throw new Error(`${clip.file} grew to ${duration}s`);
        }
        if (Math.abs(duration - before) > 0.08) {
          throw new Error(`${clip.file} duration moved from ${before}s to ${duration}s`);
        }
        if (bestPeak === null || Math.abs(peak - targetDb) < Math.abs(bestPeak - targetDb)) {
          fs.copyFileSync(tempPath, bestPath);
          bestPeak = peak;
        }
        if (Math.abs(peak - targetDb) <= toleranceDb) break;
        if (peak < targetDb) lowGain = gain;
        else highGain = gain;
        if (lowGain !== null && highGain !== null) {
          gain = (lowGain + highGain) / 2;
        } else {
          gain += targetDb - peak;
        }
      }
      if (bestPeak === null || Math.abs(bestPeak - targetDb) > toleranceDb) {
        throw new Error(`${clip.file} peak stayed at ${bestPeak} dB`);
      }
      fs.copyFileSync(bestPath, clip.source);
      peak = bestPeak;
      rewritten += 1;
    }
    lines.push({
      file: clip.file,
      group: clip.group,
      variantIndex: clip.variantIndex,
      sha256: clip.sha256,
      peakDb: Number(peak.toFixed(2))
    });
  }

  lines.sort((a, b) => a.file.localeCompare(b.file));
  const sidecar = {
    locale: 'es-UY',
    voice: 'Isabela (Enhanced)',
    hash: 'sha256',
    peakTargetDb: targetDb,
    lines
  };
  fs.writeFileSync(path.join(voiceDir, 'sidecar.json'), `${JSON.stringify(sidecar, null, 2)}\n`);

  const peaks = lines.map((line) => line.peakDb);
  const gates = clips
    .filter((clip) => gateFiles.has(clip.file))
    .map((clip) => ({ file: clip.file, duration: durationSeconds(clip.source) }));
  console.log(
    JSON.stringify(
      {
        count: lines.length,
        rewritten,
        peakMin: Math.min(...peaks),
        peakMax: Math.max(...peaks),
        gates
      },
      null,
      2
    )
  );
} catch (error) {
  for (const clip of clips) {
    const backup = path.join(backupDir, clip.file);
    if (fs.existsSync(backup)) fs.copyFileSync(backup, clip.source);
  }
  throw error;
} finally {
  fs.rmSync(backupDir, { recursive: true, force: true });
}
