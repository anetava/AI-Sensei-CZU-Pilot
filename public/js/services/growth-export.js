import { jsPDF } from 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/+esm';
import { addCzechFont } from '../utils/pdf-font-utils.js';
import { competencyGroups, competencyLevels } from '../shared/teacher-competencies.mjs';
import { learningPaths } from '../shared/teacher-learning.mjs';

const competencies = new Map(competencyGroups.flatMap(group => group.items.map(item => [
    item.id, { framework: group.framework, title: item.title }
])));
const paths = new Map(learningPaths.map(path => [path.id, path.title]));
const performanceLabels = new Map([
    ['real', 'Realizace ve skutečné výuce'],
    ['simulated', 'Simulovaný výkon při nácviku'],
    ['observed', 'Záznam z pozorování výuky'],
    ['development', 'Doklad profesního rozvoje']
]);
const categoryLabels = new Map([
    ['lesson', 'Příprava výuky'], ['material', 'Metodický materiál'], ['project', 'Výukový projekt'],
    ['innovation', 'Inovace ve výuce'], ['reflection', 'Vlastní reflexe'], ['observation', 'Hospitace nebo náslech'],
    ['rehearsal', 'Microteaching'], ['goal', 'Profesní cíl'], ['training', 'Absolvované vzdělávání'],
    ['placement', 'Odborná stáž'], ['certificate', 'Certifikát'], ['publication', 'Publikace'],
    ['method', 'Metodický výstup'], ['evidence', 'Doklad profesního růstu']
]);
const dateFormat = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'long', timeZone: 'Europe/Prague' });

function dateLabel(value) {
    if (value == null || value === '') return '';
    let date;
    if (typeof value.toDate === 'function') date = value.toDate();
    else if (Number.isFinite(value.seconds)) date = new Date(value.seconds * 1000);
    else date = new Date(value);
    return Number.isFinite(date.valueOf()) ? dateFormat.format(date) : '';
}

function cleanText(value) {
    return typeof value === 'string'
        ? value.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g, '').trim()
        : '';
}

export function downloadGrowthPortfolio(records, displayName) {
    // Only accepted evidence belongs in a portfolio export. Never traverse the user's other records.
    const selected = records.filter(record => record?.type === 'evidence');
    if (selected.length === 0) throw new Error('Vyberte alespoň jeden doklad z portfolia.');

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
    addCzechFont(pdf);
    pdf.setProperties({ title: 'Profesní portfolio', creator: 'ANTE Studio' });
    const margin = 20;
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const textWidth = width - 2 * margin;
    const ink = '#251D34';
    const muted = '#514C5D';
    const violet = '#522B9F';
    let y;

    function pageHeader() {
        pdf.setFontSize(10);
        pdf.setTextColor(violet);
        pdf.text('ANTE Studio  /  ADAPTIO', margin, 16);
        pdf.setDrawColor('#D6CFDF');
        pdf.line(margin, 20, width - margin, 20);
        y = 31;
    }

    function ensureRoom(space) {
        if (y + space <= height - 23) return;
        pdf.addPage();
        pageHeader();
    }

    function write(value, size, color, lineHeight) {
        pdf.setFontSize(size);
        for (const paragraph of cleanText(value).split('\n')) {
            if (!paragraph.trim()) { y += lineHeight; continue; }
            const lines = pdf.splitTextToSize(paragraph, textWidth);
            for (const line of lines) {
                ensureRoom(lineHeight);
                pdf.setFontSize(size);
                pdf.setTextColor(color);
                pdf.text(line, margin, y);
                y += lineHeight;
            }
        }
    }

    function field(label, value) {
        if (!cleanText(value)) return;
        ensureRoom(13);
        write(label, 9.5, violet, 5);
        write(value, 11, ink, 5.6);
        y += 2.7;
    }

    pageHeader();
    write('Profesní portfolio', 25, ink, 11);
    if (cleanText(displayName)) write(displayName, 13, ink, 6);
    write('Výběr učitele · ' + dateFormat.format(new Date()), 10, muted, 5);
    y += 6;

    for (const record of selected) {
        const fields = record.fields || {};
        ensureRoom(24);
        pdf.setDrawColor('#D6CFDF');
        pdf.line(margin, y - 2, width - margin, y - 2);
        y += 5;
        write(record.title || 'Doklad portfolia', 17, ink, 7.5);
        write(performanceLabels.get(fields.performance) || 'Původ dokladu neuveden', 11, violet, 5.5);
        const updated = dateLabel(record.updatedAt);
        if (updated) write('Poslední úprava · ' + updated, 9.5, muted, 5);
        y += 3;

        const competency = competencies.get(fields.competency);
        if (fields.academicCriterionId) {
            field('Institucionální rámec', fields.academicFrameworkTitle + ' · verze ' + fields.academicFrameworkVersion);
            field('Kompetence rámce', fields.academicCriterionTitle);
            field('Schválené kritérium', fields.academicCriterionText);
            field('Doklad podle rámce', fields.academicEvidenceDescription);
            field('Zdroj rámce', fields.academicSource);
            field('Odkaz na zdroj', fields.academicSourceUrl);
        }
        field('Kompetence', competency && competency.framework + ' · ' + competency.title);
        if (competency?.framework === 'KRAAU') {
            const level = competencyLevels.includes(fields.level) ? fields.level : competencyLevels[Number(fields.level) - 1];
            field('Vlastní posouzení úrovně', level);
        }
        field('Vzdělávací cesta', paths.get(fields.pathId));
        field('Druh dokladu', categoryLabels.get(fields.category));
        field('Název podkladu', fields.sourceTitle);
        field('Popis', fields.summary);
        field('Situace k nácviku', fields.prompt);
        field('Vlastní reakce', fields.response);
        field('Pozorované situace', fields.observations);
        field('Důkaz', fields.evidence);
        field('Reflexe učitele', fields.reflection);
        field('Další krok', fields.nextStep);
        field('Dohodnutý termín', dateLabel(fields.due));
        y += 3;
    }

    const total = pdf.getNumberOfPages();
    for (let page = 1; page <= total; page++) {
        pdf.setPage(page);
        pdf.setFontSize(9);
        pdf.setTextColor(muted);
        pdf.text('Profesní portfolio', margin, height - 12);
        pdf.text(page + ' / ' + total, width - margin, height - 12, { align: 'right' });
    }
    return pdf.save('ANTE-Studio-profesni-portfolio.pdf', { returnPromise: true });
}
