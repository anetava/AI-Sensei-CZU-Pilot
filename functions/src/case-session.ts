import { allow, bounded, check, identifier, known, object, revision, sizeLimit, type Row, type StudioContext } from './studio-context';
import { pilotLicence } from './pilot-licence';
import { caseAuthor, classScope } from './case-library';
export interface AuditTools {
    validateAuditDraft(draft: Row, set: Row, cases: Row[], frozen: Row): string[];
    validateAuditCheckpoint(kind: string, value: any): string[];
    needsInitial(set: Row, item: Row): boolean;
    activeStages(set: Row, item: Row): string[][];
    aiAllowedIn(set: Row, stage: string): boolean;
}
const authorOps = ['library', 'readSet', 'versions', 'writeSet', 'publish'];
const teacherOps = ['withdraw', 'reviews', 'readReview', 'assess', 'roster', 'extend', 'reviewHistory'];
const reviewLabels = ['evidence', 'argument', 'transfer', 'accuracy'];
function studentContent(set: Row, card: Row, locked: Row, tools: AuditTools) {
    const { cards: _, ...configuration } = set;
    return { configuration, card: { title: card.title, cases: card.cases.map((row: Row, i: number) => {
                const { change, samples, hint, ...publicFields } = row;
                const early = tools.needsInitial(set, row) && !locked.initial['c' + i];
                return { ...publicFields, hasChange: Boolean(change), change: early ? '' : change, samples: early ? [] : samples, hint: set.hints ? hint : '' };
            }) } };
}
function usable(row: Row | null) { check(row?.active, 'Zadání bylo staženo nebo ještě nebylo zveřejněno.'); }
function progressFrom(scores: Row) {
    if (scores.evidence <= 1)
        return 'U dalšího tvrzení najděte přesnou pasáž a vysvětlete, jak se vztahuje k rozhodnutí.';
    if (scores.argument <= 1)
        return 'Zkuste stručnou obhajobu. Uveďte dvě možnosti, jejich přínos a podklad pro svou volbu.';
    if (scores.transfer <= 1)
        return 'Vyzkoušejte změněnou podmínku a zapište, který krok musíte upravit.';
    return 'Vyzkoušejte stejnou dovednost v novém případu s jinými podklady.';
}
export async function caseCommand(ctx: StudioContext, r: Row, tools: AuditTools, careerSkills: string[] = []): Promise<any> {
    if (['licence', 'licenceIssue'].includes(r.action))
        return pilotLicence(ctx, r);
    if (authorOps.includes(r.action))
        return caseAuthor(ctx, r);
    const ownWallet = 'users/' + ctx.uid + '/caseWallet';
    if (r.action === 'wallet') {
        const actor = await ctx.get('careerTestActors/' + ctx.uid);
        return { records: await ctx.list(ownWallet), careerAvailable: actor?.synthetic === true && actor.role === 'candidate' && actor.adult === true };
    }
    if (r.action === 'removeWallet') {
        ctx.remove(ownWallet + '/' + identifier(r.walletId));
        return { removed: true };
    }
    const school = identifier(r.school);
    const member = await ctx.get('institutions/' + school + '/members/' + ctx.uid);
    const learner = ctx.role === 'student' && member?.role === 'student';
    const teacher = ctx.role === 'professor' && member?.role === 'teacher';
    if (r.action === 'schoolLiteracy') {
        allow(member?.role === 'admin');
        const summaries = await ctx.list('institutions/' + school + '/caseLiteracy');
        const current = await Promise.all(summaries.map(async (row) => {
            const learner = await ctx.get('institutions/' + school + '/members/' + identifier(row.id));
            return learner?.role === 'student' && learner.classIds?.includes(row.group) ? row : null;
        }));
        const rows = current.filter((x): x is Row => x !== null);
        if (rows.length < 5)
            return { students: null, needs: null };
        const needs = Object.fromEntries(reviewLabels.map(k => {
            const count = rows.filter(x => x.scores[k] <= 1).length;
            return [k, (count === 0 || count === rows.length || (count >= 5 && rows.length - count >= 5)) ? count : null];
        }));
        return { students: rows.length, needs };
    }
    allow(learner || teacher);
    if (r.action === 'approvedProjects') {
        allow(teacher);
        return { projects: (await ctx.list('institutions/' + school + '/partnerOffers', 'status', 'approved')).map(({ id, title, body, date }) => ({ id, title, body, date })) };
    }
    if (r.action === 'classes') {
        const rooms = teacher ? await ctx.list('institutions/' + school + '/classes', 'teacherId', ctx.uid) :
            await Promise.all((member?.classIds || []).slice(0, 100).map(async (id: string) => ({ id, ...await ctx.get('institutions/' + school + '/classes/' + identifier(id)) })));
        return { classes: rooms.filter(x => x.title || x.name).map(x => ({ id: x.id, title: x.title || x.name })) };
    }
    const group = identifier(r.group), { room, owner } = await classScope(ctx, school, group, learner);
    const releases = room + '/caseReleases';
    if (r.action === 'releases')
        return { releases: (await ctx.list(releases)).filter(row => row.owner === owner && (teacher || row.active)).map(({ id, title, subject, count, active, createdAt, version, setId, modelExample }) => ({ id, title, subject, count, active, createdAt, version, modelExample: modelExample === true, ...(teacher ? { setId } : {}) })) };
    const releaseId = identifier(r.releaseId), ref = releases + '/' + releaseId, release = await ctx.get(ref);
    check(release && release.owner === owner, 'Zadání není dostupné.');
    if (teacherOps.includes(r.action))
        allow(teacher);
    if (r.action === 'withdraw') {
        ctx.put(ref, { ...release, active: false });
        return { active: false };
    }
    const source = 'users/' + owner + '/caseBank/' + identifier(release.setId);
    const record = await ctx.get(source + '/versions/' + release.version);
    check(record, 'Vydaná verze chybí.');
    const set = record.set;
    if (r.action === 'roster' || r.action === 'extend' || r.action === 'reviews' || r.action === 'reviewHistory' || r.action === 'readReview' || r.action === 'assess') {
        const legacy = await ctx.get('groups/' + group);
        const ids: string[] = legacy?.studentIds || legacy?.students || [];
        if (r.action === 'roster')
            return { students: (await Promise.all(ids.map(async (uid) => {
                    const item = await ctx.get('institutions/' + school + '/members/' + identifier(uid));
                    return item?.role === 'student' && item.classIds?.includes(group) ? { id: uid, name: item.displayName || 'Student' } : null;
                }))).filter(Boolean) };
        if (r.action !== 'reviews')
            allow(ids.includes(identifier(r.student)));
        if (r.action === 'extend') {
            const id = identifier(r.student), minutes = Number(r.minutes);
            const current = await ctx.get('institutions/' + school + '/members/' + id), path = ref + '/work/' + id, w = await ctx.get(path);
            allow(current?.role === 'student' && current.classIds?.includes(group));
            check(release.active && w && ['draft', 'returned'].includes(w.state), 'Nový termín lze dát pouze u zahájené rozpracované práce.');
            check(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440, 'Interval musí být 1 až 1440 minut.');
            const request = identifier(r.requestId), receipt = path + '/extensions/' + request, previous = await ctx.get(receipt);
            if (previous)
                return { deadline: previous.deadline };
            const deadline = Math.max(w.deadline, ctx.now) + minutes * 60000;
            ctx.put(path, { ...w, deadline });
            ctx.put(receipt, { deadline, by: ctx.uid, minutes, at: ctx.now });
            return { deadline };
        }
        if (r.action === 'reviews') {
            const delivered = await ctx.list(ref + '/delivered');
            const docs = await Promise.all(delivered.filter(row => ids.includes(row.id)).map(async (row) => {
                const m = await ctx.get('institutions/' + school + '/members/' + row.id);
                return m?.role === 'student' && m.classIds?.includes(group) ? row : null;
            }));
            return { rows: docs.filter((x): x is Row => x !== null).map(({ id, state, version, handedAt, name, cardTitle, scores }) => ({ id, state, version, handedAt, name, cardTitle, scores: scores || null })) };
        }
    }
    if (r.action === 'reviewHistory') {
        const student = identifier(r.student), m = await ctx.get('institutions/' + school + '/members/' + student);
        allow(m?.role === 'student' && m.classIds?.includes(group));
        const rows = await ctx.list(ref + '/delivered/' + student + '/history');
        return { history: rows.map(x => ({ version: x.version, state: x.state, at: x.review?.at || x.handedAt, feedback: x.review?.feedback || '' })).sort((a, b) => a.version - b.version) };
    }
    if (r.action === 'readReview' || r.action === 'assess') {
        const student = identifier(r.student), submissionRef = ref + '/delivered/' + student, submitted = await ctx.get(submissionRef);
        check(submitted, 'Práce ještě nebyla odevzdána.');
        const currentMember = await ctx.get('institutions/' + school + '/members/' + student);
        allow(currentMember?.role === 'student' && currentMember.classIds?.includes(group));
        if (r.action === 'readReview')
            return { submission: submitted, card: set.cards[submitted.card], key: ctx.preview ? null : (await ctx.get(source + '/solutions/' + release.version))?.key?.cards?.[submitted.card] || null, configuration: studentContent(set, set.cards[submitted.card], submitted.frozen, tools).configuration };
        revision(submitted, r.version);
        if (submitted.state !== 'submitted')
            throw Error('Tuto verzi už učitel posoudil.');
        const decision = known(r.decision, ['accepted', 'returned'], 'Vyberte následující krok.');
        const feedback = bounded(r.feedback, 6000, true), scores = object(r.scores);
        for (const k of reviewLabels)
            check(Number.isInteger(scores[k]) && scores[k] >= 0 && scores[k] <= 3, 'Posuďte každé kritérium na stupnici 0 až 3.');
        const observed = Object.fromEntries(reviewLabels.map(k => [k, scores[k]]));
        const oralRecord = bounded(r.oralRecord, 3000, decision === 'accepted' && set.format === 'oral');
        const assessedSkills = r.skills || [];
        check(Array.isArray(assessedSkills) && assessedSkills.length <= 3 && assessedSkills.every(k => careerSkills.includes(k)), 'Vyberte nejvýše tři oborové dovednosti.');
        const review = { decision, feedback, oralRecord, skills: [...new Set(assessedSkills)], scores: observed, next: progressFrom(observed), at: ctx.now };
        const updated = { ...submitted, state: decision, review, scores: observed, version: submitted.version + 1 };
        const workPath = ref + '/work/' + student, work = await ctx.get(workPath);
        check(work, 'Pracovní kopie chybí.');
        ctx.put('institutions/' + school + '/caseLiteracy/' + student, { group, scores: observed, at: ctx.now });
        ctx.put(submissionRef, updated);
        ctx.put(submissionRef + '/history/' + updated.version, updated);
        ctx.put(workPath, { ...work, state: decision, review, version: work.version + 1, ...(decision === 'returned' ? { deadline: ctx.now + set.duration * 60000 } : {}) });
        return { review };
    }
    allow(learner);
    usable(release);
    const workPath = ref + '/work/' + ctx.uid, prior = await ctx.get(workPath);
    const work: Row = prior || { version: 0, state: 'draft', card: ctx.draw(set.cards.length), draft: { answers: {} }, frozen: { initial: {}, models: {} }, startedAt: ctx.now, deadline: ctx.now + set.duration * 60000, review: null, xr: null };
    const card = set.cards[work.card];
    check(card, 'Karta chybí.');
    const view = () => ({ work, approvedCourse: release.approvedCourse || {}, ...studentContent(set, card, work.frozen, tools) });
    if (r.action === 'open') {
        if (!prior)
            ctx.put(workPath, work);
        return view();
    }
    check(prior, 'Nejprve si otevřete kartu.');
    if (r.action === 'walletAdd') {
        const delivered = await ctx.get(ref + '/delivered/' + ctx.uid);
        check(delivered?.state === 'accepted', 'Zařadit lze učitelem přijatý výsledek.');
        const walletId = delivered.walletId || ctx.id();
        if (!delivered.walletId)
            ctx.put(ref + '/delivered/' + ctx.uid, { ...delivered, walletId });
        // Keep a portable, author-approved snapshot even when class membership ends.
        const dest = ownWallet + '/' + walletId;
        const simulated = card.cases.some((x: Row) => x.xr) || !!set.xr;
        const proofs = (delivered.review.skills || []).map((skillId: string) => ({ skillId, status: 'current', verifiedByIssuer: true,
            basis: simulated ? 'simulated' : 'course', performance: simulated ? 'simulated' : 'course', issuerId: school, evidenceId: walletId,
            criteriaId: set.frameworkId || releaseId, issuedAt: new Date(delivered.review.at).toISOString().slice(0, 10) }));
        const entry = { proofs, id: walletId, title: card.title, subject: set.subject, school, issuer: (await ctx.get('institutions/' + school))?.name || school,
            criteria: set.competencies || set.objectives, issuedAt: delivered.review.at, addedAt: ctx.now, source: 'Hodnocení odevzdané případové práce',
            group, releaseId, releaseVersion: release.version, approvedCourse: release.approvedCourse || {}, card: studentContent(set, card, delivered.frozen, tools).card, review: delivered.review, draft: delivered.draft, frozen: delivered.frozen, xr: delivered.xr || null };
        ctx.put(dest, entry);
        return { id: walletId };
    }
    revision(work, r.version);
    check(work.state === 'draft' || work.state === 'returned', 'Odevzdaná práce je uzamčena.');
    check(ctx.now <= work.deadline, 'Čas vypršel. Pro další práci je potřeba nový termín od učitele.');
    if (r.action === 'saveWork' || r.action === 'submit') {
        const draft = object(r.draft);
        sizeLimit(draft, 165000);
        const answers = object(draft.answers);
        check(Object.keys(answers).every(k => /^c[0-7]$/.test(k) && Number(k.slice(1)) < card.cases.length), 'Odpověď patří jiné kartě.');
        work.draft = { answers };
        if (r.action === 'submit') {
            const problems = tools.validateAuditDraft(work.draft, set, card.cases, { ...work.frozen, xr: work.xr || {} });
            check(!problems.length, problems.slice(0, 3).join(' '));
            for (const [index, item] of card.cases.entries())
                if (item.xr || set.xr)
                    check(work.xr?.['c' + index], 'Dokončete prostorový nácvik u každého přiřazeného případu.');
            const deliveredPath = ref + '/delivered/' + ctx.uid, before = await ctx.get(deliveredPath);
            const handin = { state: 'submitted', name: member?.displayName || 'Student', card: work.card, cardTitle: card.title, draft: work.draft, frozen: work.frozen, xr: work.xr || null, handedAt: ctx.now, version: (before?.version || 0) + 1 };
            ctx.put(deliveredPath, handin);
            ctx.put(deliveredPath + '/history/' + handin.version, handin);
            work.state = 'submitted';
        }
    }
    else if (r.action === 'freeze') {
        const kind = known(r.kind, ['initial', 'models'], 'Neznámý krok.'), key = bounded(r.caseKey, 3, true);
        check(/^c[0-7]$/.test(key) && Number(key.slice(1)) < card.cases.length, 'Zvolte existující případ.');
        check(!work.frozen[kind][key], 'Tato původní odpověď už byla potvrzena.');
        if (kind === 'models') {
            const stage = known(r.stage ?? 'B', ['A', 'B', 'C', 'D', 'E', 'F'], 'Neplatná etapa.');
            const item = card.cases[Number(key.slice(1))];
            check(tools.activeStages(set, item).some(([id]) => id === stage) && tools.aiAllowedIn(set, stage), 'Spolupráce s AI je v této etapě vypnuta.');
            if (tools.needsInitial(set, card.cases[Number(key.slice(1))]))
                check(work.frozen.initial[key], 'Nejprve potvrďte vlastní návrh.');
        }
        const issues = tools.validateAuditCheckpoint(kind, r.value);
        check(!issues.length, issues.join(' '));
        sizeLimit(r.value, 75000);
        work.frozen[kind][key] = r.value;
    }
    else if (r.action === 'saveXR') {
        const key = bounded(r.caseKey, 3, true), item = /^c[0-7]$/.test(key) ? card.cases[Number(key.slice(1))] : null;
        check(item && (item.xr || set.xr), 'K tomuto případu prostorová úloha nepatří.');
        const value = object(r.result);
        const point = Object.fromEntries(['scene', 'configuration', 'checks', 'reflection', 'nextStep'].map(k => [k, bounded(value[k], 6000, true)]));
        work.xr = { ...(work.xr || {}), [key]: { ...point, basis: 'Simulace · vlastní záznam studenta', at: ctx.now } };
    }
    else
        throw Error('Neznámá operace.');
    work.version++;
    ctx.put(workPath, work);
    return view();
}
