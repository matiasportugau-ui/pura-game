import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const indexPath = path.join(rootDir, 'docs/INDEX.json');
const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
const failures = [];

function rel(abs) {
  return path.relative(rootDir, abs).split(path.sep).join('/');
}

const indexed = new Set();
for (const entry of index.entries) {
  const abs = path.join(rootDir, entry.path);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    failures.push(`MISSING ${entry.path}`);
  }
  indexed.add(entry.path);
}

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      walk(abs);
      continue;
    }
    if (!name.endsWith('.md') && !name.endsWith('.json')) continue;
    const id = rel(abs);
    if (!indexed.has(id)) failures.push(`ORPHAN ${id}`);
  }
}

walk(path.join(rootDir, 'docs'));

const linkRe = /\[[^\]]*\]\(([^)\s]+)\)/g;

function walkMd(dir) {
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      walkMd(abs);
      continue;
    }
    if (!name.endsWith('.md')) continue;
    const text = fs.readFileSync(abs, 'utf8');
    for (const match of text.matchAll(linkRe)) {
      let target = match[1];
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const noHash = target.split('#')[0].split('?')[0];
      if (noHash.length === 0) continue;
      let decoded = noHash;
      try {
        decoded = decodeURIComponent(noHash);
      } catch {
        failures.push(`BAD_LINK ${rel(abs)} -> ${target}`);
        continue;
      }
      const resolved = path.resolve(path.dirname(abs), decoded);
      if (!fs.existsSync(resolved)) {
        failures.push(`BROKEN ${rel(abs)} -> ${target}`);
      }
    }
  }
}

walkMd(path.join(rootDir, 'docs'));

if (failures.length > 0) {
  for (const line of failures) console.error(line);
  console.error(`DOCS_CHECK: fail ${failures.length}`);
  process.exit(1);
}

console.log(`DOCS_CHECK: ok entries=${index.entries.length} planned=${(index.planned || []).join(',')}`);
