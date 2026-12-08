import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

function copyDirRecursive(srcDir: string, destDir: string, excludeDirs: Set<string> = new Set()): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (excludeDirs.has(entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, excludeDirs);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function collectRelativeFiles(baseDir: string, currentDir: string = baseDir): string[] {
  const results: string[] = [];
  if (!fs.existsSync(currentDir)) return results;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRelativeFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      if (rel !== 'sw.js') {
        results.push('./' + rel);
      }
    }
  }
  return results.sort();
}

function mimeForPath(filePath: string): string {
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.webp')) return 'image/webp';
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.m4a')) return 'audio/mp4';
  if (filePath.endsWith('.aac')) return 'audio/aac';
  return 'application/octet-stream';
}

function puraAssetsAndPwaPlugin(): Plugin {
  const rootDir = process.cwd();
  return {
    name: 'pura-assets-and-pwa',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url ?? '/').split('?')[0] ?? '/';
        if (!rawUrl.startsWith('/assets/') && !rawUrl.startsWith('/content/')) {
          next();
          return;
        }
        const safeRel = path.normalize(rawUrl.slice(1)).replace(/^(\.\.(\/|\\|$))+/, '');
        const fullPath = path.join(rootDir, safeRel);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          res.setHeader('Content-Type', mimeForPath(fullPath));
          fs.createReadStream(fullPath).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle() {
      const distDir = path.join(rootDir, 'dist');
      copyDirRecursive(path.join(rootDir, 'assets'), path.join(distDir, 'assets'), new Set(['manifests']));
      copyDirRecursive(path.join(rootDir, 'content'), path.join(distDir, 'content'));

      const swPath = path.join(distDir, 'sw.js');
      if (fs.existsSync(swPath)) {
        const urls = ['./', './index.html', ...collectRelativeFiles(distDir)];
        const uniqueUrls = Array.from(new Set(urls)).sort();
        const swContent = fs.readFileSync(swPath, 'utf8');
        const replaced = swContent.replace('__PRECACHE_URLS__', JSON.stringify(uniqueUrls));
        fs.writeFileSync(swPath, replaced, 'utf8');
      }
    }
  };
}

export default defineConfig({
  base: './',
  publicDir: 'public',
  plugins: [puraAssetsAndPwaPlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'bundle',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1800
  },
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  preview: {
    host: '127.0.0.1',
    port: 4173
  }
});
