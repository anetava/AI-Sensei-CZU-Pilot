import { mkdir, copyFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = new URL('../', import.meta.url);
const out = new URL('dist/institution-stage/', root);
await mkdir(out, { recursive: true });
const files = [
  ['institution-stage/index.html','index.html'], ['institution-stage/access.css','access.css'],
  ['public/institution/workspace.css','workspace.css'], ['public/institution/lesson.css','lesson.css'],
  ['public/institution/writing.css','writing.css'], ['public/growth.css','growth.css'], ['public/theme.mjs','theme.mjs'],
  ['public/institution/podily.webm','podily.webm']
];
const allowed = new Set(['login.js', ...files.map(([, name]) => name)]);
for (const entry of await readdir(out, { withFileTypes: true })) {
  if (!entry.isFile() || !allowed.has(entry.name)) throw new Error('Unexpected item in staging build directory: ' + entry.name);
}
for (const [source, name] of files) await copyFile(new URL(source, root), new URL(name, out));
await build({
  entryPoints: [fileURLToPath(new URL('institution-stage/login.mjs', root))],
  outfile: fileURLToPath(new URL('login.js', out)), bundle: true, minify: true,
  format: 'esm', platform: 'browser', target: 'es2022', legalComments: 'eof'
});
