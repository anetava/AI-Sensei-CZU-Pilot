import { allow, bounded, check, identifier, known, object, revision, sizeLimit, type Row, type StudioContext } from './studio-context';
function sourceUrl(value: unknown): string {
    const raw = bounded(value, 700);
    if (!raw)
        return '';
    let url: URL;
    try {
        url = new URL(raw);
    }
    catch {
        check(false, 'Doplňte platnou úplnou adresu zdroje.');
    }
    check(url.protocol === 'https:' && !url.username && !url.password, 'Odkaz na zdroj musí být HTTPS bez údajů pro přihlášení.');
    return url.href;
}
function content(input: unknown, complete: boolean) {
    const row = object(input);
    const audience = known(row.audience, ['learner', 'educator'], 'Vyberte, zda rámec platí pro studující, nebo pro profesní rozvoj vysokoškolských vyučujících.');
    check(Array.isArray(row.criteria) && row.criteria.length <= 32, 'Jeden rámec může obsahovat nejvýše 32 kritérií.');
    if (complete)
        check(row.criteria.length > 0, 'Před schválením doplňte alespoň jednu kompetenci.');
    const ids = new Set<string>();
    const criteria = row.criteria.map((value: unknown) => {
        const item = object(value);
        const id = identifier(item.id);
        check(!ids.has(id), 'Každá položka rámce potřebuje samostatný identifikátor.');
        ids.add(id);
        return { id, title: bounded(item.title, 180, complete), criterion: bounded(item.criterion, 1400, complete), evidence: bounded(item.evidence, 1400, complete) };
    });
    return {
        title: bounded(row.title, 180, true), audience, programme: bounded(row.programme, 200, complete), source: bounded(row.source, 500, complete),
        sourceUrl: sourceUrl(row.sourceUrl), criteria,
    };
}
/** Revisions are retained so previously published assessments can reference the approved wording. */
export async function universityFrameworkCommand(ctx: StudioContext, request: Row) {
    sizeLimit(request, 120000);
    const org = 'institutions/' + identifier(request.institutionId);
    const member = await ctx.get(org + '/members/' + ctx.uid);
    allow(member && ['admin', 'teacher'].includes(member.role), 'Tato část je dostupná pedagogům a vedení vaší instituce.');
    const approved = org + '/academicFrameworks';
    const drafts = org + '/academicFrameworkDrafts';
    if (request.action === 'listApproved') {
        if (request.audience === undefined)
            return { frameworks: await ctx.list(approved) };
        const audience = known(request.audience, ['learner', 'educator'], 'Zvolte příjemce rámce.');
        return { frameworks: await ctx.list(approved, 'audience', audience) };
    }
    allow(member.role === 'admin', 'Koncepty a schvalování spravuje vedení této instituce.');
    if (request.action === 'listDrafts')
        return { frameworks: await ctx.list(drafts) };
    check(request.action === 'saveDraft' || request.action === 'approve', 'Neznámá změna rámce.');
    const id = identifier(request.id);
    const draftPath = drafts + '/' + id;
    const existing = await ctx.get(draftPath);
    if (request.action === 'saveDraft') {
        revision(existing, request.version);
        const data = content(request.framework, false);
        const framework = { ...data, id, version: request.version + 1, status: 'draft', approvedVersion: existing?.approvedVersion || 0, updatedAt: ctx.now };
        ctx.put(draftPath, framework);
        return { framework };
    }
    check(existing, 'Nejprve uložte koncept rámce.');
    // A retry after a lost response must return the same approved version.
    if (existing.status === 'approved' && existing.version === request.version + 1)
        return { framework: existing };
    revision(existing, request.version);
    check(existing.status === 'draft', 'Tato verze již byla schválena.');
    const version = existing.version + 1;
    const snapshot = { ...content(existing, true), id, version, approvedAt: ctx.now };
    const approvedPath = approved + '/' + id;
    const framework = { ...snapshot, status: 'approved', approvedVersion: version, updatedAt: ctx.now, approvedBy: ctx.uid };
    ctx.put(approvedPath, snapshot);
    ctx.put(approvedPath + '/revisions/' + version, snapshot);
    ctx.put(draftPath, framework);
    return { framework };
}
