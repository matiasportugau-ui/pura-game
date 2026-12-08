import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const MAX_GZIP_BYTES = 10 * 1024 * 1024; // 10 MB

const BUNDLE_LEAK_PATTERNS = [
  'private-audit',
  'ANTIGRAVITY_PREFLIGHT_SOURCE',
  '/Users/',
  'C:\\Users\\'
];

const PRODUCT_TERM_PATTERNS = ['vitalidad', 'carolina', 'campeón', 'campeona'];

const TEXT_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.webmanifest',
  '.txt'
]);

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function main() {
  const errors = [];
  const requiredPaths = [
    'index.html',
    'manifest.webmanifest',
    'sw.js',
    'assets/manifest.json',
    'content/i18n/ui/es-UY.json',
    'content/i18n/dialogue/es-UY.json'
  ];

  for (const rel of requiredPaths) {
    const full = path.join(distDir, rel);
    if (!fs.existsSync(full)) {
      errors.push(`Missing dist artifact: dist/${rel}`);
    }
  }

  const swPath = path.join(distDir, 'sw.js');
  if (fs.existsSync(swPath)) {
    const swText = fs.readFileSync(swPath, 'utf8');
    if (swText.includes('__PRECACHE_URLS__')) {
      errors.push('dist/sw.js still contains unreplaced __PRECACHE_URLS__ placeholder');
    } else {
      const match = swText.match(/const\s+PRECACHE_URLS\s*=\s*(\[[\s\S]*?\]);/);
      if (!match || !match[1]) {
        errors.push('dist/sw.js missing PRECACHE_URLS array literal');
      } else {
        try {
          const urls = JSON.parse(match[1]);
          if (!Array.isArray(urls) || urls.length < 5) {
            errors.push('dist/sw.js PRECACHE_URLS array is unexpectedly small');
          }
          for (const url of urls) {
            if (url === './') continue;
            const rel = String(url).replace(/^\.\//, '');
            if (!fs.existsSync(path.join(distDir, rel))) {
              errors.push(`dist/sw.js precache entry missing on disk: ${url}`);
            }
          }
        } catch (err) {
          errors.push(`dist/sw.js PRECACHE_URLS is not valid JSON: ${String(err)}`);
        }
      }
    }
  }

  const allFiles = walkFiles(distDir);
  let totalRawBytes = 0;
  let totalGzipBytes = 0;

  for (const filePath of allFiles) {
    const buf = fs.readFileSync(filePath);
    totalRawBytes += buf.byteLength;
    totalGzipBytes += zlib.gzipSync(buf, { level: 9 }).byteLength;

    const ext = path.extname(filePath).toLowerCase();
    if (TEXT_EXTENSIONS.has(ext)) {
      const content = buf.toString('utf8');
      const lower = content.toLowerCase();
      for (const pattern of BUNDLE_LEAK_PATTERNS) {
        if (lower.includes(pattern.toLowerCase())) {
          errors.push(
            `Forbidden leak pattern "${pattern}" detected in ${path.relative(rootDir, filePath)}`
          );
        }
      }
      for (const term of PRODUCT_TERM_PATTERNS) {
        if (lower.includes(term.toLowerCase())) {
          errors.push(
            `Forbidden product term "${term}" detected in ${path.relative(rootDir, filePath)}`
          );
        }
      }
    }
  }

  if (totalGzipBytes > MAX_GZIP_BYTES) {
    errors.push(
      `Bundle gzipped size ${(totalGzipBytes / (1024 * 1024)).toFixed(2)} MB exceeds 10 MB budget`
    );
  }

  if (errors.length > 0) {
    console.error(`[verify-dist] FAILED (${errors.length} error(s)):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const rawMb = (totalRawBytes / (1024 * 1024)).toFixed(2);
  const gzipMb = (totalGzipBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `[verify-dist] OK — ${allFiles.length} files, raw=${rawMb} MB, gzip=${gzipMb} MB (<= 10.00 MB), 0 leaks.`
  );
}

main();
