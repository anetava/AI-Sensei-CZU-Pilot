import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  mkdir,
  mkdtemp,
  copyFile,
  readFile,
  writeFile,
  rm,
  rename,
  readdir,
  cp,
  lstat,
} from 'node:fs/promises';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const stage = path.join(root, 'staging/original');
const modules = path.join(stage, 'node_modules');
const publicDir = path.join(root, 'public');
const sdk = path.join(stage, 'preview-sdk.mjs');
const imports = new Map([
  ['https://cdn.jsdelivr.net/gh/lit/dist@3/core/lit-core.min.js', 'lit'],
  ['https://cdn.jsdelivr.net/npm/lit-html@3.3.3/directives/repeat.js', 'lit/directives/repeat.js'],
  [
    'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.2/+esm',
    'canvas-confetti',
  ],
  ['https://cdn.jsdelivr.net/npm/chart.js/auto/+esm', 'chart.js/auto'],
  [
    'https://cdn.jsdelivr.net/npm/cytoscape@3.28.1/dist/cytoscape.esm.min.js',
    'cytoscape',
  ],
  [
    'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/+esm',
    'jspdf-autotable',
  ],
  ['https://cdn.jsdelivr.net/npm/jspdf@2.5.1/+esm', 'jspdf'],
]);
const markedUrl = 'https://cdn.jsdelivr.net/npm/marked/lib/marked.esm.js';

export async function bundleOriginal({
  outfile,
  mode = 'preview',
  adaptioDemoBase,
}) {
  if (!['preview', 'firebase'].includes(mode))
    throw new Error('Unsupported original application build mode.');
  return build({
    entryPoints: [
      mode === 'preview'
        ? path.join(stage, 'preview-entry.mjs')
        : path.join(publicDir, 'js/app.js'),
    ],
    outfile,
    minify: true,
    legalComments: 'eof',
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    define: {
      __ANTE_LOCAL_PREVIEW__: JSON.stringify(mode === 'preview'),
      ...(mode === 'preview' && adaptioDemoBase
        ? { __ANTE_ADAPTIO_DEMO_BASE__: JSON.stringify(adaptioDemoBase) }
        : {}),
    },
    plugins: [
      {
        name: 'original-local-dependencies',
        setup(builder) {
          if (mode === 'preview')
            builder.onResolve({ filter: /(?:^|\/)firebase-init\.js$/ }, () => ({
              path: sdk,
            }));
          builder.onResolve({ filter: /^https:/ }, (args) => {
            if (args.path === markedUrl)
              return {
                path: path.join(
                  publicDir,
                  'js/vendor/marked-18.4.1/marked.esm.mjs',
                ),
              };
            const fb =
              /^https:\/\/www\.gstatic\.com\/firebasejs\/10\.12\.2\/firebase-(app|auth|firestore|storage|functions|analytics)\.js$/.exec(
                args.path,
              );
            if (fb && mode === 'preview') return { path: sdk };
            const target = fb ? 'firebase/' + fb[1] : imports.get(args.path);
            if (!target)
              throw new Error('Unmapped application import ' + args.path);
            return builder.resolve(target, {
              resolveDir: stage,
              kind: args.kind,
            });
          });
        },
      },
    ],
  });
}

const globals = [
  [
    'https://cdnjs.cloudflare.com/ajax/libs/Sortable/1.15.0/Sortable.min.js',
    'sortablejs/Sortable.min.js',
  ],
  [
    'https://cdn.jsdelivr.net/npm/mermaid@10.9.0/dist/mermaid.min.js',
    'mermaid/dist/mermaid.min.js',
  ],
  [
    'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js',
    'fabric/dist/fabric.min.js',
  ],
  [
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    'pdfjs-dist/build/pdf.min.js',
  ],
  [
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
    'pdfjs-dist/build/pdf.worker.min.js',
  ],
  [
    'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js',
    'pptxgenjs/dist/pptxgen.bundle.js',
  ],
  [
    'https://cdn.jsdelivr.net/npm/driver.js@1.0.1/dist/driver.css',
    'driver.js/dist/driver.css',
  ],
  [
    'https://cdn.jsdelivr.net/npm/driver.js@1.0.1/dist/driver.js.iife.js',
    'driver.js/dist/driver.js.iife.js',
  ],
];
const frameOrigin =
  'https://adaptio-pruvodce-ucitele.aneta-vadovicova.chatgpt.site';
const policy = (localAdaptio) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "media-src 'self' blob: data:",
    "connect-src 'self'",
    localAdaptio ? "frame-src 'self'" : 'frame-src ' + frameOrigin,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
const banner =
  '<aside id="preview-bar" aria-label="Testovací prostředí"><span><strong>Testovací ANTE Studio</strong><span id="preview-identity"></span> · <span id="preview-note">Ukázková data v tomto prohlížeči. Cloudová AI je vypnutá.</span></span><span id="preview-accounts" hidden><button type="button" data-role="professor">Vstoupit jako ukázkový učitel</button><button type="button" data-role="student">Vstoupit jako ukázkový student</button></span><span id="preview-links"><a id="preview-institution" href="/institution/?role=admin" target="_blank" rel="noopener noreferrer" hidden>Správa ukázkové školy</a> <a id="preview-second-role" target="_blank" rel="noopener noreferrer" hidden></a></span></aside>';

// Include only a separately prepared static demonstration. Never copy a checkout
// or provider source into a preview, including its configuration and credentials.
async function copyAdaptioDemo(source, target) {
  const allowedAssets = /\.(?:html|css|js|mjs|png|svg|ico|webp|woff2|txt)$/i;
  async function check(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (
        entry.name.startsWith('.') ||
        (!entry.isFile() && !entry.isDirectory())
      )
        throw new Error('Unsupported companion asset.');
      if (entry.isDirectory()) await check(path.join(dir, entry.name));
      else if (!allowedAssets.test(entry.name))
        throw new Error('Unexpected companion asset type: ' + entry.name);
    }
  }
  if (
    !(await lstat(source)).isDirectory() ||
    !(await lstat(path.join(source, 'index.html'))).isFile()
  )
    throw new Error('Missing Adaptio demo entry point.');
  await check(source);
  await cp(source, target, {
    recursive: true,
    errorOnExist: true,
    force: false,
  });
  const entry = path.join(target, 'index.html');
  const html = await readFile(entry, 'utf8');
  const stylesheet = '<link rel="stylesheet" href="../institution/writing.css">';
  const branded = html.replace(/ · (?:ANTE Academy|Antevia)<\/title>/, ' · ANTE Studio</title>');
  await writeFile(entry, branded.includes(stylesheet) ? branded : branded.replace('</head>', stylesheet + '</head>'));
}

export async function buildOriginalPreview(destination, { adaptioDist } = {}) {
  const output = path.resolve(destination);
  await mkdir(path.dirname(output), { recursive: true });
  const temp = await mkdtemp(
    path.join(path.dirname(output), '.original-preview-'),
  );
  try {
    await Promise.all(
      ['js', 'vendor', 'locales'].map((dir) => mkdir(path.join(temp, dir))),
    );
    if (adaptioDist)
      await copyAdaptioDemo(
        path.resolve(adaptioDist),
        path.join(temp, 'adaptio'),
      );
    const institution = path.join(temp, 'institution');
    await mkdir(institution);
    // Only the browser-local demonstration. The authenticated Firebase entry point has its own build.
    const demoFiles = ['index.html','workspace.mjs','workspace.css','writing.css','data.mjs','lesson.mjs','lesson.css','podily.webm'];
    for (const file of demoFiles)
      await copyFile(path.join(publicDir, 'institution', file), path.join(institution, file));
    const demoIndex = path.join(institution, 'index.html');
    const demoHtml = (await readFile(demoIndex, 'utf8'))
      .replace('<div data-demo-root>', '<div data-demo-root="cabinet">')
      .replace(/<title>[^<]*<\/title>/, '<title>Akademie Horizont · ANTE Studio</title>')
      .replace('<head>',
      '<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; media-src \'self\'; base-uri \'none\'; form-action \'none\'"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">');
    await writeFile(demoIndex, demoHtml);
    await bundleOriginal({
      outfile: path.join(temp, 'js/app.js'),
      adaptioDemoBase: adaptioDist ? '/adaptio/' : undefined,
    });
    let html = await readFile(path.join(publicDir, 'index.html'), 'utf8');
    html = html.replace(
      /<link href="https:\/\/fonts\.googleapis\.com[^"]*" rel="stylesheet">/,
      '<link rel="stylesheet" href="/vendor/preview.css">',
    );
    html = html.replace(
      '<head>',
      '<head>\n<meta http-equiv="Content-Security-Policy" content="' +
        policy(Boolean(adaptioDist)) +
        '">\n<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><link rel="icon" href="data:,">',
    );
    html = html.replace(/(<body[^>]*>)/, '$1' + banner);
    for (const [url, source] of globals) {
      if (!html.includes(url))
        throw new Error('Expected upstream asset is absent: ' + source);
      const file = path.basename(source);
      await copyFile(
        path.join(modules, source),
        path.join(temp, 'vendor', file),
      );
      html = html.replaceAll(url, '/vendor/' + file);
    }
    const pdf =
      /<script>\s*\/\/ Set worker source for PDF\.js\s*(pdfjsLib\.GlobalWorkerOptions\.workerSrc\s*=\s*'\/vendor\/pdf\.worker\.min\.js';)\s*<\/script>/;
    const match = html.match(pdf);
    if (!match) throw new Error('Expected original PDF worker configuration.');
    await writeFile(path.join(temp, 'vendor/pdf-worker-config.js'), match[1]);
    html = html.replace(
      pdf,
      '<script src="/vendor/pdf-worker-config.js"></script>',
    );
    if (/<(?:script|link)\b[^>]*(src|href)="https?:/i.test(html))
      throw new Error('Unexpected remote startup asset.');
    await writeFile(path.join(temp, 'index.html'), html);
    await copyFile(
      path.join(stage, 'preview.css'),
      path.join(temp, 'vendor/preview.css'),
    );
    for (const subset of ['latin', 'latin-ext']) {
      const file = 'plus-jakarta-sans-' + subset + '-wght-normal.woff2';
      await copyFile(
        path.join(
          modules,
          '@fontsource-variable/plus-jakarta-sans/files',
          file,
        ),
        path.join(temp, 'vendor', file),
      );
    }
    const licensePaths = [
      '@fontsource-variable/plus-jakarta-sans/LICENSE',
      'sortablejs/LICENSE',
      'mermaid/LICENSE',
      'fabric/LICENSE',
      'pdfjs-dist/LICENSE',
      'pptxgenjs/LICENSE',
      'driver.js/license',
      'lit/LICENSE',
      'canvas-confetti/LICENSE',
      'chart.js/LICENSE.md',
      'cytoscape/LICENSE',
      'jspdf/LICENSE',
      'jspdf-autotable/LICENSE.txt',
    ];
    const licenses = [];
    for (const name of licensePaths)
      licenses.push(
        name + '\n' + (await readFile(path.join(modules, name), 'utf8')),
      );
    for (const name of [
      'dompurify-3.5.1/LICENSE',
      'dompurify-3.5.1/LICENSE-MPL',
      'marked-18.4.1/LICENSE',
    ]) {
      licenses.push(
        name +
          '\n' +
          (await readFile(path.join(publicDir, 'js/vendor', name), 'utf8')),
      );
    }
    await writeFile(
      path.join(temp, 'vendor/licenses.txt'),
      licenses.join('\n\n'),
    );
    for (const file of ['styles.css', 'studio.css', 'workshop-joint.jpg', 'ante-classroom.webp']) {
      await copyFile(path.join(publicDir, file), path.join(temp, file));
    }
    for (const name of (await readdir(path.join(publicDir, 'locales'))).filter(
      (name) => name.endsWith('.json'),
    )) {
      await copyFile(
        path.join(publicDir, 'locales', name),
        path.join(temp, 'locales', name),
      );
    }
    await rename(temp, output);
    return output;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  if (!process.argv[2]) throw new Error('Expected a new output directory.');
  console.log(
    await buildOriginalPreview(process.argv[2], {
      adaptioDist: process.argv[3],
    }),
  );
}
