import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { voiceClipFile } from '../../apps/web/src/audio/voice-clip.ts';

const rootDir = process.cwd();
const gates: ReadonlyArray<readonly [string, number]> = [
  ['capture.error', 0],
  ['capture.correct', 1],
  ['martin.trip', 0]
];

function durationSeconds(filePath: string): number {
  const af = spawnSync('afinfo', [filePath], { encoding: 'utf8' });
  if (af.status === 0) {
    const duration = Number(`${af.stdout ?? ''}`.match(/estimated duration:\s+([0-9.]+)/)?.[1]);
    assert.ok(Number.isFinite(duration), `no duration for ${filePath}`);
    return duration;
  }
  const missing = (af.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
  if (!missing) assert.fail(`afinfo failed for ${filePath}`);
  const probe = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath],
    { encoding: 'utf8' }
  );
  assert.equal(probe.status, 0, `ffprobe failed for ${filePath}`);
  const duration = Number(`${probe.stdout ?? ''}`.trim());
  assert.ok(Number.isFinite(duration), `no duration for ${filePath}`);
  return duration;
}

function peakDb(filePath: string): number {
  const result = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  assert.equal(result.status, 0, filePath);
  const peak = Number(`${result.stderr ?? ''}`.match(/max_volume:\s*(-?[\d.]+)\s*dB/)?.[1]);
  assert.ok(Number.isFinite(peak), `no peak for ${filePath}`);
  return peak;
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

test('es-UY voice clips match dialogue lines and the three speech gates stay under 2.5s', () => {
  const dialogue = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'content/i18n/dialogue/es-UY.json'), 'utf8')
  ) as { groups: Record<string, string[]> };
  const index = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'assets/voice/es-UY/index.json'), 'utf8')
  ) as { locale: string; voice: string; files: string[] };

  assert.equal(index.locale, 'es-UY');
  assert.equal(index.voice, 'Isabela (Enhanced)');

  const expected: string[] = [];
  for (const [group, lines] of Object.entries(dialogue.groups)) {
    lines.forEach((_, variantIndex) => {
      expected.push(voiceClipFile(group, variantIndex));
    });
  }
  expected.sort();
  assert.deepEqual([...index.files].sort(), expected);

  for (const fileName of expected) {
    const filePath = path.join(rootDir, 'assets/voice/es-UY', fileName);
    assert.ok(fs.statSync(filePath).size > 1000, fileName);
    const duration = durationSeconds(filePath);
    assert.ok(duration > 0.15 && duration < 8, `${fileName} duration ${duration}`);
  }

  for (const [group, variantIndex] of gates) {
    const filePath = path.join(rootDir, 'assets/voice/es-UY', voiceClipFile(group, variantIndex));
    const duration = durationSeconds(filePath);
    assert.ok(duration < 2.5, `${group}[${variantIndex}] is ${duration}s`);
  }

  const sidecar = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'assets/voice/es-UY/sidecar.json'), 'utf8')
  ) as {
    locale: string;
    voice: string;
    hash: string;
    peakTargetDb: number;
    lines: { file: string; group: string; variantIndex: number; sha256: string; peakDb: number }[];
  };
  assert.equal(sidecar.locale, 'es-UY');
  assert.equal(sidecar.voice, 'Isabela (Enhanced)');
  assert.equal(sidecar.hash, 'sha256');
  assert.equal(sidecar.peakTargetDb, -1);
  const byFile = new Map(sidecar.lines.map((line) => [line.file, line]));
  assert.equal(byFile.size, expected.length);
  for (const [group, lines] of Object.entries(dialogue.groups)) {
    lines.forEach((text, variantIndex) => {
      const file = voiceClipFile(group, variantIndex);
      const row = byFile.get(file);
      assert.ok(row, file);
      assert.equal(row.group, group);
      assert.equal(row.variantIndex, variantIndex);
      assert.equal(row.sha256, sha256(text));
      assert.ok(Math.abs(row.peakDb - -1) <= 0.3, `${file} sidecar peak ${row.peakDb}`);
      const measured = peakDb(path.join(rootDir, 'assets/voice/es-UY', file));
      assert.ok(Math.abs(measured - -1) <= 0.3, `${file} measured peak ${measured}`);
    });
  }
});
