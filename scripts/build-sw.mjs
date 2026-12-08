// Writes the service worker for an exported web build (see sw-template.js).
// Runs as the last step of:
//
//   npm run build:web
//
// Output:
//   dist/sw.js   lists every file in dist/, versioned by their contents
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = dirname(fileURLToPath(import.meta.url));
const dist = join(scripts, '..', 'dist');
/** Not part of the running game. */
const SKIP = new Set(['/sw.js', '/metadata.json']);

const template = await readFile(join(scripts, 'sw-template.js'), 'utf8');
const hash = createHash('sha256').update(template);
const files = [];

const entries = await readdir(dist, { recursive: true, withFileTypes: true });
const paths = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
for (const path of paths.sort()) {
  const url = '/' + relative(dist, path).split(sep).join('/');
  if (SKIP.has(url)) continue;
  hash.update(url).update(await readFile(path));
  files.push(url === '/index.html' ? '/' : encodeURI(url));
}
if (!files.includes('/')) throw new Error('dist/index.html is missing: run `npm run build:web`.');

const version = hash.digest('hex').slice(0, 12);
const worker = template
  .replace("'__VERSION__'", () => JSON.stringify(version))
  .replace('__FILES__', () => JSON.stringify(files, null, 2));
await writeFile(join(dist, 'sw.js'), worker);
console.log(`Service worker: ${files.length} files, version ${version}`);
