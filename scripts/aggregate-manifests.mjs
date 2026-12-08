import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const domainManifestPaths = [
  path.join(rootDir, 'assets', 'manifests', 'manifest-art.json'),
  path.join(rootDir, 'assets', 'manifests', 'manifest-food.json')
];
const outputPath = path.join(rootDir, 'assets', 'manifest.json');

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    bytes: buf.byteLength,
    sha256: crypto.createHash('sha256').update(buf).digest('hex')
  };
}

function main() {
  const combinedEntries = [];
  const seenIds = new Set();
  const errors = [];

  for (const manifestPath of domainManifestPaths) {
    if (!fs.existsSync(manifestPath)) {
      errors.push(`Missing domain manifest: ${path.relative(rootDir, manifestPath)}`);
      continue;
    }

    const raw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.entries)) {
      errors.push(`Invalid manifest format (missing entries[]): ${path.relative(rootDir, manifestPath)}`);
      continue;
    }

    for (const entry of parsed.entries) {
      if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string') {
        errors.push(`Malformed entry in ${path.relative(rootDir, manifestPath)}`);
        continue;
      }
      if (seenIds.has(entry.id)) {
        errors.push(`Duplicate asset id across manifests: ${entry.id}`);
        continue;
      }
      seenIds.add(entry.id);

      const relAssetPath = String(entry.path ?? '').replace(/^\.\//, '');
      const fullAssetPath = path.join(rootDir, relAssetPath);
      if (!relAssetPath || !fs.existsSync(fullAssetPath) || !fs.statSync(fullAssetPath).isFile()) {
        errors.push(`Asset file not found for ${entry.id}: ${entry.path}`);
        continue;
      }

      const actual = sha256File(fullAssetPath);
      if (entry.bytes !== actual.bytes) {
        errors.push(
          `Byte size mismatch for ${entry.id} (${relAssetPath}): manifest=${entry.bytes}, actual=${actual.bytes}`
        );
      }
      if (entry.sha256 !== actual.sha256) {
        errors.push(
          `SHA-256 mismatch for ${entry.id} (${relAssetPath}): manifest=${entry.sha256}, actual=${actual.sha256}`
        );
      }

      combinedEntries.push(entry);
    }
  }

  if (errors.length > 0) {
    console.error('[aggregate-manifests] Failed with errors:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  combinedEntries.sort((a, b) => a.id.localeCompare(b.id));
  const outputDoc = {
    version: '1.0.0',
    generatedAt: 'static-aggregate',
    entries: combinedEntries
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(outputDoc, null, 2) + '\n', 'utf8');
  console.log(`[aggregate-manifests] OK — ${combinedEntries.length} assets verified and written to assets/manifest.json`);
}

main();
