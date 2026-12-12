import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Only the offline Linhart institution belongs in this artifact. The rest of public/
// also contains the live Firebase application and historical entry points.
const sourceDirectory = fileURLToPath(new URL('../public/institution/', import.meta.url));
const shared = ['growth.css', 'theme.mjs'];
const assets = [...shared, 'index.html', 'workspace.css', 'writing.css', 'workspace.mjs', 'data.mjs', 'lesson.css', 'lesson.mjs', 'podily.webm'];
const policy = [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
    "media-src 'self'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"
].join('; ');

function protectDocument(html) {
    html = html.replaceAll('../growth.css', './growth.css').replaceAll('../theme.mjs', './theme.mjs');
    if (!/<head\s*>/i.test(html)) throw new Error('Missing document head in the preview entry point.');
    return html.replace(/<head\s*>/i, head => `${head}\n` +
        `    <meta http-equiv="Content-Security-Policy" content="${policy}">\n` +
        '    <meta name="robots" content="noindex, nofollow, noarchive">');
}

async function sameArtifact(output, staged) {
    const entries = await readdir(output, { withFileTypes: true });
    if (entries.length !== assets.length || !entries.every(entry => entry.isFile() && assets.includes(entry.name))) {
        return false;
    }
    for (const asset of assets) {
        const existing = await readFile(path.join(output, asset));
        if (!existing.equals(await readFile(path.join(staged, asset)))) return false;
    }
    return true;
}

export async function buildInstitutionPreview(destination) {
    if (!destination) throw new Error('Specify an output directory for the standalone preview.');
    const output = path.resolve(destination);
    await mkdir(path.dirname(output), { recursive: true });
    const staged = await mkdtemp(path.join(path.dirname(output), '.ante-preview-'));
    try {
        for (const asset of assets) {
            const source = path.join(sourceDirectory, shared.includes(asset) ? '..' : '.', asset);
            if (!(await lstat(source)).isFile()) throw new Error(`Expected a regular file for ${asset}.`);
            let contents = await readFile(source);
            if (asset === 'index.html') contents = protectDocument(contents.toString('utf8'));
            await writeFile(path.join(staged, asset), contents, { flag: 'wx' });
        }
        // Publish the whole directory at once. A retry of the same version succeeds.
        try {
            await rename(staged, output);
        } catch (error) {
            if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST') throw error;
            if (!(await sameArtifact(output, staged))) {
                throw new Error('The output directory contains different files. Choose a fresh directory for this build.');
            }
        }
        return output;
    } finally {
        await rm(staged, { recursive: true, force: true });
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    console.log(await buildInstitutionPreview(process.argv[2]));
}
