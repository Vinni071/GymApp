// Regenerates the offline file list and cache name in sw.js.
// The cache name is a hash of every cached file, so any change ships a fresh cache.
// Usage: node scripts/build-sw.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const CACHEABLE = /\.(html|css|js|webmanifest|png|jpe?g|gif|svg|webp)$/i;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'tests', 'scripts', '.claude']);

function walk(dir) {
  return readdirSync(dir).sort().flatMap(name => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return SKIP_DIRS.has(name) ? [] : walk(full);
    return CACHEABLE.test(name) && name !== 'sw.js' ? [full] : [];
  });
}

// Precache the app shell and the GIFs of the default plan (named literally in app.js).
// Library GIFs are cached by the service worker the first time they are shown.
const appSource = readFileSync(join(root, 'app.js'), 'utf8');
const planGifs = new Set(appSource.match(/assets\/animations\/[0-9]+\.gif/g) || []);
const files = walk(root).map(full => relative(root, full).split(sep).join('/'))
  .filter(file => !file.startsWith('assets/animations/') || planGifs.has(file));
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(root, file)));
const cacheName = `projeto85-app-${hash.digest('hex').slice(0, 10)}`;

const swPath = join(root, 'sw.js');
const sw = readFileSync(swPath, 'utf8');
const list = ['./', ...files.map(file => `./${file}`)].map(file => `  ${JSON.stringify(file)}`).join(',\n');
const next = sw
  .replace(/const CACHE_NAME = '[^']*';/, `const CACHE_NAME = '${cacheName}';`)
  .replace(/const OFFLINE_FILES = \[[\s\S]*?\];/, `const OFFLINE_FILES = [\n${list}\n];`);

if (next === sw) console.log(`sw.js already up to date (${cacheName}, ${files.length} files)`);
else { writeFileSync(swPath, next); console.log(`sw.js updated: ${cacheName}, ${files.length + 1} entries`); }
