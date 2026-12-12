import { allow, bounded, check, identifier, known, object, revision, sizeLimit, type Row, type StudioContext } from './studio-context';
const policies = ['allowed', 'stages', 'assistant', 'audit', 'after-own', 'none'];
const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
const stringList = (v: any, max: number, length: number) => {
    check(Array.isArray(v) && v.length <= max, 'Zkontrolujte počet položek.');
    return v.map(t => bounded(t, length));
};
function choice(v: any, options: string[], fallback: string) { return v == null ? fallback : known(v, options, 'Neplatná volba v zadání.'); }
function xrConfig(v: any) {
    if (!v)
        return null;
    const r = object(v);
    return { environment: choice(r.environment, ['restaurant', 'hotel', 'kitchen'], 'restaurant'), first: known(r.first ?? 0, [0, 1, 2], 'Neplatná poloha.'), second: known(r.second ?? 0, [0, 1, 2], 'Neplatná poloha.'),
        hotspot: choice(r.hotspot, ['first', 'second', 'station'], 'station'), brief: bounded(r.brief, 600), hotspotNote: bounded(r.hotspotNote, 600) };
}
function studentCase(v: any): Row {
    const x = object(v), media = bounded(x.media || x.image?.url, 500);
    // Only original same-site assets are embedded. Teachers can cite other material as text.
    check(!media || /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:webp|png|jpe?g)$/.test(media), 'Obrázek musí být schválenou přílohou kabinetu.');
    const samples = x.samples ?? [];
    check(Array.isArray(samples) && samples.length <= 5, 'Příliš mnoho podkladových výroků.');
    const changed = bounded(x.change || x.transfer, 5000);
    return { title: bounded(x.title, 220), story: bounded(x.story, 16000), questions: stringList(x.questions ?? [], 8, 2200), hint: bounded(x.hint, 5000), sources: stringList(x.sources ?? [], 12, 2000),
        change: changed, reviewed: x.reviewed === true, expertReviewed: x.expertReviewed === true, samples: samples.map((r: any) => ({ kind: choice(r.kind, ['training', 'source'], 'training'), text: bounded(r.text, 6400) })),
        ...(media ? { media, mediaAlt: bounded(x.mediaAlt || x.image?.alt, 500), mediaCaption: bounded(x.mediaCaption, 1000) } : {}), ...(x.xr ? { xr: xrConfig(x.xr) } : {}) };
}
export function normalizeSet(value: any): Row {
    sizeLimit(value, 540000);
    const x = object(value);
    check(Array.isArray(x.cards) && x.cards.length >= 1 && x.cards.length <= 20, 'Sada musí mít 1 až 20 karet.');
    const data: Row = {};
    for (const [k, length] of Object.entries({ title: 220, subject: 220, topic: 600, audience: 400, objectives: 3200, competencies: 2800, difficulty: 120, allowedSources: 5200, year: 100, source: 3000, kind: 120, faculty: 220, department: 220, programme: 320, courseCode: 100, syllabus: 9000, outcomes: 3500, academicFramework: 2200, industryProject: 700 }))
        data[k] = bounded(x[k], length);
    check(Number.isFinite(Number(x.duration ?? 45)) && Number(x.duration ?? 45) >= 1 && Number(x.duration ?? 45) <= 1440, 'Čas musí být v rozsahu 1 až 1 440 minut.');
    if (x.partnerId)
        data.partnerId = identifier(x.partnerId);
    if (x.frameworkId) {
        data.frameworkId = identifier(x.frameworkId);
        check(Number.isInteger(x.frameworkVersion) && x.frameworkVersion > 0, 'Vyberte schválenou verzi rámce.');
        data.frameworkVersion = x.frameworkVersion;
        data.criterionIds = stringList(x.criterionIds || [], 40, 140).map(identifier);
    }
    if (x.partnerId || x.frameworkId)
        data.institutionId = identifier(x.institutionId);
    data.duration = Number(x.duration ?? 45);
    data.policy = choice(x.aiPolicy || x.policy, policies, 'allowed');
    data.format = choice(x.format, ['written', 'oral'], 'written');
    data.stages = stringList(x.stages ?? letters, 6, 1).map(s => known(s, letters, 'Neplatná etapa.'));
    data.aiStages = stringList(x.aiStages ?? ['B'], 6, 1).map(s => known(s, letters, 'Neplatná etapa AI.'));
    data.hints = x.hints !== false;
    data.blind = x.blind === true;
    data.requireInitial = x.requireInitial === true;
    if (x.xr)
        data.xr = xrConfig(x.xr);
    data.cards = x.cards.map((c: any) => { object(c); check(Array.isArray(c.cases) && c.cases.length > 0 && c.cases.length <= 8, 'Karta musí obsahovat 1 až 8 případů.'); return { title: bounded(c.title, 220), cases: c.cases.map(studentCase) }; });
    return data;
}
export function normalizeKey(value: any, set: Row, preview: boolean): Row | null {
    if (value == null)
        return null;
    allow(!preview, 'Soukromý klíč patří do autentizované sestavy s databází.');
    sizeLimit(value, 480000);
    const x = object(value);
    check(Array.isArray(x.cards) && x.cards.length === set.cards.length, 'Klíč neodpovídá počtu karet.');
    return { cards: x.cards.map((c: any, i: number) => {
            check(Array.isArray(c?.cases) && c.cases.length === set.cards[i].cases.length, 'Počet řešení nesouhlasí s kartou.');
            return { cases: c.cases.map((k: any) => Object.fromEntries(['solution', 'rationale', 'alternatives', 'errors', 'rubric', 'defense', 'sourceNote'].map(name => [name, bounded(k?.[name], 15000)]))) };
        }) };
}
export async function classScope(ctx: StudioContext, school: string, group: string, learner: boolean) {
    const root = 'institutions/' + identifier(school);
    const room = root + '/classes/' + identifier(group);
    const [member, clazz, legacy] = await Promise.all([ctx.get(root + '/members/' + ctx.uid), ctx.get(room), ctx.get('groups/' + group)]);
    allow(clazz && legacy && clazz.teacherId === legacy.ownerId);
    if (learner) {
        allow(ctx.role === 'student' && member?.role === 'student' && member.classIds?.includes(group) && (legacy.studentIds || legacy.students || []).includes(ctx.uid));
        const owner = await ctx.get(root + '/members/' + clazz.teacherId);
        allow(owner?.role === 'teacher');
    }
    else
        allow(ctx.role === 'professor' && member?.role === 'teacher' && clazz.teacherId === ctx.uid);
    return { room, owner: clazz.teacherId };
}
export function requireReady(set: Row) {
    check(set.title && set.subject, 'Před vydáním vyplňte název a předmět.');
    check(set.cards.every((c: Row) => c.cases.every((x: Row) => x.reviewed === true)), 'Vyučující musí ověřit obsah vydávané verze.');
    check(set.cards.every((c: Row) => c.cases.every((x: Row) => !(set.xr || x.xr) || x.expertReviewed === true)), 'Pro vydání prostorové úlohy potvrďte odbornou kontrolu.');
    check(set.stages.length > 0 && (set.policy !== 'stages' || set.aiStages.some((id: string) => set.stages.includes(id))), 'Zvolte přípustné etapy zadání.');
    for (const card of set.cards)
        for (const item of card.cases) {
            check(!item.media || item.mediaAlt, 'Doplňte slovní popis fotografie.');
            check(item.samples.every((v: Row) => v.text), 'Doplňte text všech připojených výroků.');
        }
    for (const card of set.cards)
        for (const row of card.cases)
            check(card.title && row.title && row.story && row.questions.length && row.questions.every(Boolean), 'Před vydáním dokončete názvy, situace a otázky všech karet.');
}
export async function caseAuthor(ctx: StudioContext, r: Row) {
    allow(ctx.role === 'professor');
    const bank = 'users/' + ctx.uid + '/caseBank';
    if (r.action === 'library')
        return { sets: (await ctx.list(bank)).map(({ id, title, version, updatedAt, subject }) => ({ id, title, subject, version, updatedAt })), privateKeys: !ctx.preview };
    const id = identifier(r.setId), ref = bank + '/' + id;
    const bankRow = await ctx.get(ref);
    if (r.action === 'writeSet') {
        revision(bankRow, r.version);
        const set = normalizeSet(r.set), key = normalizeKey(r.key, set, ctx.preview);
        const version = r.version + 1;
        const row = { title: set.title, subject: set.subject, version, updatedAt: ctx.now };
        ctx.put(ref, row);
        ctx.put(ref + '/versions/' + version, { set, version, createdAt: ctx.now });
        if (key)
            ctx.put(ref + '/solutions/' + version, { key });
        return { id, version, updatedAt: ctx.now };
    }
    check(bankRow, 'Sada již není dostupná.');
    if (r.action === 'versions')
        return { versions: (await ctx.list(ref + '/versions')).map(({ version, createdAt }) => ({ version, createdAt })) };
    const version = r.sourceVersion ?? bankRow.version;
    check(Number.isInteger(version) && version >= 1 && version <= bankRow.version, 'Neplatná verze.');
    const doc = await ctx.get(ref + '/versions/' + version);
    check(doc, 'Verze sady chybí.');
    if (r.action === 'readSet')
        return { set: doc.set, key: ctx.preview ? null : (await ctx.get(ref + '/solutions/' + version))?.key || null, version, currentVersion: bankRow.version };
    const school = identifier(r.school), group = identifier(r.group);
    const { room } = await classScope(ctx, school, group, false);
    const releaseId = identifier(r.releaseId), release = room + '/caseReleases/' + releaseId;
    if (r.action === 'publish') {
        revision(bankRow, r.version);
        check(r.approved === true && version === r.version, 'Vydání vyžaduje kontrolu aktuální verze učitelem.');
        requireReady(doc.set);
        const set = doc.set;
        const approvedCourse: Row = {};
        if (set.kind === 'exam' && !ctx.preview) {
            const grading = (await ctx.get(ref + '/solutions/' + version))?.key;
            check(grading?.cards.every((c: Row) => c.cases.every((x: Row) => (x.solution || x.alternatives) && x.rubric)), 'Zkouška vyžaduje soukromé řešení a kritéria hodnocení.');
        }
        if (set.partnerId || set.frameworkId)
            allow(set.institutionId === school, 'Připojené podklady patří jiné škole.');
        if (set.partnerId) {
            const project = await ctx.get('institutions/' + school + '/partnerOffers/' + identifier(set.partnerId));
            allow(project?.status === 'approved', 'Partnerský projekt musí být schválen školou.');
            approvedCourse.partner = { id: project.id, title: project.title, brief: project.body || '' };
        }
        if (set.frameworkId) {
            const framework = await ctx.get('institutions/' + school + '/academicFrameworks/' + identifier(set.frameworkId) + '/revisions/' + set.frameworkVersion);
            allow(framework?.audience === 'learner' && set.criterionIds?.length && set.criterionIds.every((id: string) => framework.criteria?.some((item: Row) => item.id === id)), 'Vyberte kritéria schválené verze rámce vlastní instituce.');
            approvedCourse.framework = { id: set.frameworkId, version: set.frameworkVersion, title: framework.title || '', criteria: framework.criteria.filter((v: Row) => set.criterionIds.includes(v.id)).map((v: Row) => ({ id: v.id, title: v.title || v.id, criterion: v.criterion || '', evidence: v.evidence || '' })) };
        }
        const old = await ctx.get(release);
        if (old) {
            check(old.setId === id && old.version === version && old.owner === ctx.uid && old.active, 'Tento identifikátor už byl použit.');
            return { releaseId };
        }
        ctx.put(release, { approvedCourse, setId: id, owner: ctx.uid, version, title: doc.set.title, subject: doc.set.subject, count: doc.set.cards.length, active: true, createdAt: ctx.now });
        return { releaseId };
    }
    throw Error('Neznámá operace sady.');
}
