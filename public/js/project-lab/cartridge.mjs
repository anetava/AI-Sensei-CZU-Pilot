import { validLab } from './catalog.mjs';
import { projectText } from './text.mjs';

const namespace = 'http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1';
const lomNamespace = 'http://ltsc.ieee.org/xsd/imsccv1p1/LOM/manifest';
const schema = 'https://www.imsglobal.org/profile/cc/ccv1p1/ccv1p1_imscp_v1p2_v1p0.xsd';

// Both formats use XML-compatible character data. Teacher text remains literal in the LMS.
function escapeText(value) {
    return String(value ?? '')
        .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}
const paragraph = (value) => '<p>' + escapeText(value) + '</p>';
const heading = (value) => '<h2>' + escapeText(value) + '</h2>';
const list = (values) => '<ul>' + values.map((value) => '<li>' + escapeText(value) + '</li>').join('') + '</ul>';

function htmlPage(lang, title, body) {
    return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeText(title)}</title>
<style>body{max-width:48rem;margin:auto;padding:2rem;color:#1e293b;font:1rem/1.6 system-ui,sans-serif}h1,h2,h3{line-height:1.25}h2{margin-top:2rem}p,li{white-space:pre-line}.answer{border-bottom:1px solid #64748b;min-height:4rem}@media print{body{padding:0}section{break-inside:avoid}}</style>
</head><body><main><h1>${escapeText(title)}</h1>${body}</main></body></html>`;
}

function manifest(title, language, pages) {
    const id = () => 'I_' + crypto.randomUUID();
    const resources = pages.map((page) => ({ ...page, id: id() }));
    return `<?xml version="1.0" encoding="UTF-8"?>
<manifest xmlns="${namespace}" xmlns:lom="${lomNamespace}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${namespace} ${schema}" identifier="${id()}">
  <metadata><schema>IMS Common Cartridge</schema><schemaversion>1.1.0</schemaversion>
    <lom:lom><lom:general><lom:title><lom:string language="${language}">${escapeText(title)}</lom:string></lom:title><lom:language>${language}</lom:language></lom:general></lom:lom>
  </metadata>
  <organizations><organization identifier="${id()}" structure="rooted-hierarchy"><item identifier="${id()}">
    ${resources.map((page) => `<item identifier="${id()}" identifierref="${page.id}"><title>${escapeText(page.label)}</title></item>`).join('\n    ')}
  </item></organization></organizations>
  <resources>
    ${resources.map((page) => `<resource identifier="${page.id}" type="webcontent" href="${page.file}"><file href="${page.file}"/></resource>`).join('\n    ')}
  </resources>
</manifest>`;
}

/** The data boundary is the teacher-authored project definition; no identity or progress records enter the archive. */
export function projectCartridgeFiles(title, project, language = 'cs') {
    if (!title?.trim() || !validLab(project?.lab)) throw new Error('Incomplete project brief.');
    const lang = language === 'en' ? 'en' : language === 'pt-br' ? 'pt-BR' : 'cs';
    const l = projectText(lang),
        lab = project.lab,
        roles = project.roles || [];
    const roleList = roles
        .map(
            (role) =>
                '<section><h3>' +
                escapeText(role.title) +
                '</h3>' +
                paragraph(role.description) +
                (Array.isArray(role.skills) && role.skills.length ? list(role.skills) : '') +
                '</section>',
        )
        .join('');
    const stages = (project.milestones || [])
        .map(
            (stage, index) =>
                '<section><h3>' +
                escapeText(index + 1 + '. ' + stage.title) +
                '</h3>' +
                paragraph(stage.description) +
                roles
                    .map((role) => {
                        const tasks = project.role_tasks?.[stage.id]?.[role.id] || [];
                        return tasks.length ? '<h4>' + escapeText(role.title) + '</h4>' + list(tasks) : '';
                    })
                    .join('') +
                '</section>',
        )
        .join('');
    const brief =
        paragraph(lab.brief) +
        heading(l.source) +
        paragraph(lab.source) +
        heading(l.roles) +
        roleList +
        heading(l.stages) +
        stages;
    const worksheet =
        paragraph(title) +
        heading(l.question) +
        paragraph(lab.question) +
        list(lab.options.map((o) => o.label + ' — ' + o.consequence)) +
        ['choice', 'evidence', 'reason', 'defence']
            .map((key) => '<section>' + heading(l[key]) + '<div class="answer"></div></section>')
            .join('') +
        heading(l.criteria) +
        list(l.rubric.map((criterion, i) => criterion + ' — ' + l.standards[i]));
    const pages = [
        { label: l.brief, file: 'web_resources/project.html', html: htmlPage(lang, title, brief) },
        { label: l.worksheet, file: 'web_resources/worksheet.html', html: htmlPage(lang, l.worksheet, worksheet) },
    ];
    return {
        'imsmanifest.xml': manifest(title, lang, pages),
        ...Object.fromEntries(pages.map((page) => [page.file, page.html])),
    };
}

export async function downloadProjectCartridge(title, project, language) {
    // The pinned PptxGenJS browser bundle already loads JSZip in the original cabinet.
    const zip = new globalThis.JSZip();
    for (const [path, content] of Object.entries(projectCartridgeFiles(title, project, language))) {
        zip.file(path, content, { createFolders: false });
    }
    const archive = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/zip' });
    const url = URL.createObjectURL(archive);
    const anchor = document.createElement('a');
    anchor.download =
        (title
            .normalize('NFKC')
            .replace(/[^\p{L}\p{N}-]+/gu, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 80) || 'ANTE-project') + '.imscc';
    anchor.href = url;
    document.body.append(anchor);
    try {
        anchor.click();
    } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
}
