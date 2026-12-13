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
} from 'node:fs/promises';
import { build } from 'esbuild';
import { CABINET_EMULATOR_PROJECT } from '../public/js/firebase-project.mjs';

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
  academy = false,
}) {
  if (!['preview', 'firebase'].includes(mode))
    throw new Error('Unsupported original application build mode.');
  return build({
    entryPoints: [
      academy
        ? (mode === 'preview' ? path.join(stage, 'academy-entry.mjs') : path.join(publicDir, 'academy/app.js'))
        : (mode === 'preview' ? path.join(stage, 'preview-entry.mjs') : path.join(publicDir, 'js/app.js')),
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
const policy = emulator =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "media-src 'self' blob: data:",
    emulator ? "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:8080 http://127.0.0.1:9199 http://127.0.0.1:5001" : "connect-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
const banner =
  '<aside id="preview-bar" aria-label="Testovací prostředí"><span><strong>Testovací ANTE Studio</strong><span id="preview-identity"></span> · <span id="preview-note">Ukázková data v tomto prohlížeči. Cloudová AI je vypnutá.</span></span><span id="preview-accounts" hidden><button type="button" data-role="professor">Vstoupit jako ukázkový učitel</button><button type="button" data-role="student">Vstoupit jako ukázkový student</button></span><span id="preview-links"><label id="school-roles-label">Ukázková role <select id="school-roles" aria-label="Otevřít školní roli"><option value="">Vybrat…</option><option value="professor">Začínající učitel</option><option value="experienced">Zkušený učitel</option><option value="mentor">Uvádějící učitel</option><option value="director">Ředitelka školy</option><option value="instructor">Instruktor firmy</option><option value="student">Žák · první účet</option><option value="learner2">Žák · druhý účet</option><option value="learner3">Student · dospělý modelový účet</option><option value="candidate">Dospělý uchazeč · mimo školu</option><option value="employer">Zaměstnavatel</option></select></label> <a id="preview-institution" href="/institution/#admin" target="_blank" rel="noopener noreferrer" hidden>Správa ukázkové školy</a> <a id="preview-second-role" target="_blank" rel="noopener noreferrer" hidden></a></span></aside>';

export async function buildOriginalPreview(destination, {emulator = false, academy = false} = {}) {
  const output = path.resolve(destination);
  await mkdir(path.dirname(output), { recursive: true });
  const temp = await mkdtemp(
    path.join(path.dirname(output), '.original-preview-'),
  );
  try {
    await Promise.all(
      ['js', 'vendor', 'locales'].map((dir) => mkdir(path.join(temp, dir))),
    );
    const institution = path.join(temp, 'institution');
    await mkdir(institution);
    if (emulator) {
      // The SDK validates the host too. A copied build cannot address a live project.
      const configuration = path.join(temp,'__','firebase');
      await mkdir(configuration,{recursive:true});
      const projectId = CABINET_EMULATOR_PROJECT;
      await writeFile(path.join(configuration,'init.json'),JSON.stringify({
        projectId, apiKey:'local-emulator', appId:'local-emulator',
        storageBucket:projectId+'.appspot.com', authDomain:projectId+'.firebaseapp.com',
      }));
      await copyFile(path.join(publicDir,'institution','writing.css'),path.join(institution,'writing.css'));
    } else {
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
    }
    await bundleOriginal({
      outfile: path.join(temp, 'js/app.js'), mode: emulator ? 'firebase' : 'preview',
    });
    if (academy) {
      const workspace = path.join(temp, 'academy');
      await mkdir(workspace);
      const academyAssets = ['academy.css', 'atrium.webp', 'font-license.txt',
        'plus-jakarta-sans-latin-wght-normal.woff2', 'plus-jakarta-sans-latin-ext-wght-normal.woff2'];
      await Promise.all(academyAssets.map(file =>
        copyFile(path.join(publicDir,'academy',file),path.join(workspace,file))));
      const entrance = await readFile(path.join(publicDir,'academy/index.html'),'utf8');
      await writeFile(path.join(workspace,'index.html'),entrance.replace('<head>',
        '<head>\n<meta http-equiv="Content-Security-Policy" content="' +
        policy(emulator) + '">\n<meta name="robots" content="noindex,nofollow"><link rel="icon" href="data:,">'));
      await bundleOriginal({outfile:path.join(workspace,'app.js'),mode:emulator?'firebase':'preview',academy:true});
    }
    let html = await readFile(path.join(publicDir, 'index.html'), 'utf8');
    html = html.replace(
      /<link href="https:\/\/fonts\.googleapis\.com[^"]*" rel="stylesheet">/,
      '<link rel="stylesheet" href="/vendor/preview.css">',
    );
    html = html.replace(
      '<head>',
      '<head>\n<meta http-equiv="Content-Security-Policy" content="' +
        policy(emulator) +
        '">\n<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><link rel="icon" href="data:,">',
    );
    if (!emulator) html = html.replace(/(<body[^>]*>)/, '$1' + banner);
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
    for (const file of ['styles.css', 'studio.css', 'growth.css', 'academy.css', 'theme.mjs', 'workshop-joint.jpg', 'ante-classroom.webp', 'case-kitchen-portions.webp']) {
      await copyFile(path.join(publicDir, file), path.join(temp, file));
    }
    const examples = path.join(temp,'ukazky');
    await mkdir(examples);
    for (const file of ['fotografie-vysledek.png','portfolio-z-praxe.pdf']) {
      await copyFile(path.join(publicDir,'ukazky',file),path.join(examples,file));
    }
    for (const name of (await readdir(path.join(publicDir, 'locales'))).filter(
      (name) => name.endsWith('.json'),
    )) {
      await copyFile(
        path.join(publicDir, 'locales', name),
        path.join(temp, 'locales', name),
      );
    }
    const caseAssets=path.join(temp,'js','case-studio','assets');
    await mkdir(caseAssets,{recursive:true});
    await copyFile(path.join(publicDir,'js/case-studio/assets/legislativa.students.json'),path.join(caseAssets,'legislativa.students.json'));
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
    await buildOriginalPreview(process.argv[2],{emulator:process.argv[3] === '--emulator'}),
  );
}
