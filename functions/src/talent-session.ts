import { allow, bounded, check, identifier, known, object, revision, type Row, type StudioContext } from './studio-context';
export interface CareerTools {
    normalizePreferences(r: Row): Row;
    normalizeOffer(r: Row): Row;
    compareOpportunity(prefs: Row, offer: Row, proofs?: Row[]): Row;
    employerPreview(r: Row, skills: string[]): Row;
    reviewOfferWording(text: string): string[];
    careerCatalog: Row;
}
const day = 86400000;
function publicOffer(row: Row) { return { ...row.offer, id: row.id, companyId: row.companyId, company: row.company, version: row.version, active: row.active === true }; }
function uniqueChoice(value: any, allowed: string[], max: number) {
    check(Array.isArray(value) && value.length <= max && value.every(v => allowed.includes(v)), 'Vyberte položky z nabídky.');
    return [...new Set<string>(value)];
}
function syntheticContact(value: any) {
    const x = object(value);
    const name = bounded(x.name, 100), email = bounded(x.email, 140);
    check(!email || /^[\w.%+-]+@(?:[\w-]+\.)*(?:example\.invalid|ante\.test)$/i.test(email), 'V pilotu použijte pouze modelovou adresu example.invalid nebo ante.test.');
    return { name, email };
}
function active(s: Row | null, company: string) { return s?.active === true && !(s.blocked || []).includes(company); }
function listedIntro(row: Row) { return { id: row.id, offerId: row.offerId, alias: row.alias, offerTitle: row.offerTitle, status: row.status, scopeVersion: row.scopeVersion || null, skills: row.preview.skills }; }
function approvedWallet(row: Row) { return { title: row.title, subject: row.subject, criteria: row.criteria, issuer: row.issuer, issuedAt: row.issuedAt, source: row.source }; }
export async function talentCommand(ctx: StudioContext, r: Row, t: CareerTools): Promise<any> {
    const grantPath = 'careerTestActors/' + ctx.uid, grant = await ctx.get(grantPath);
    if (r.action === 'enroll') {
        allow((ctx.role === '' || ctx.role === 'guest') && r.adult === true && r.synthetic === true, 'Vstup je určen pro nový modelový účet dospělého.');
        if (grant) {
            allow(grant.synthetic === true && grant.role === 'candidate' && grant.adult === true);
            return { enrolled: true };
        }
        const invitePath = 'careerPilotInvites/' + identifier(r.invite), invite = await ctx.get(invitePath);
        const profile = await ctx.get('users/' + ctx.uid);
        allow(!profile?.institutionId && invite?.synthetic === true && Number.isInteger(invite.remaining) && invite.remaining > 0, 'Pozvánka pro samostatný testovací účet není dostupná.');
        ctx.put(grantPath, { synthetic: true, adult: true, role: 'candidate' });
        ctx.put(invitePath, { ...invite, remaining: invite.remaining - 1 });
        return { enrolled: true };
    }
    allow(grant?.synthetic === true && (grant.role === 'employer' || (grant.role === 'candidate' && grant.adult === true)), 'Tato zkouška je pouze pro povolené fiktivní dospělé účty a firmu.');
    const employer = grant.role === 'employer', companyId = employer ? identifier(grant.companyId) : '';
    const account = 'careerPrivate/' + ctx.uid, prefsPath = account + '/settings/preferences', identityPath = account + '/identity/contact';
    const market = 'careerOpportunities';
    const ownIntros = account + '/introductions';
    const companyInbox = (id: string) => 'careerCompanies/' + identifier(id) + '/introductions';
    const company = employer ? await ctx.get('careerCompanies/' + companyId) : null;
    if (employer)
        allow(company?.verified === true && company.synthetic === true);
    async function publishedOffers(blocked: string[] = []) {
        const offers = (await ctx.list(market, 'active', true)).filter(x => !blocked.includes(x.companyId));
        const orgs = [...new Set(offers.map(x => identifier(x.companyId)))];
        const verified = new Set(await Promise.all(orgs.map(async (id) => {
            const org = await ctx.get('careerCompanies/' + id);
            return org?.verified === true && org.synthetic === true ? id : null;
        })));
        return offers.filter(row => verified.has(row.companyId));
    }
    async function selectedProofs(settings: Row | null) {
        if (!settings?.active || !settings.evidenceIds?.length)
            return [];
        const items = await Promise.all(settings.evidenceIds.map((id: string) => ctx.get('users/' + ctx.uid + '/caseWallet/' + identifier(id))));
        return items.flatMap((item: Row | null) => item?.proofs || []);
    }
    async function endIntroductions(rows: Row[], event: string) {
        for (const row of rows.filter(x => x.status !== 'revoked')) {
            const id = identifier(row.id), org = identifier(row.companyId);
            ctx.remove(companyInbox(org) + '/' + id);
            ctx.remove('careerShares/' + id);
            ctx.put(ownIntros + '/' + id, { ...row, status: 'revoked', scopeVersion: null });
            ctx.put(account + '/history/' + ctx.id(), { companyId: org, offerId: row.offerId, event, at: ctx.now });
        }
    }
    if (r.action === 'dashboard' && employer) {
        const entries = await ctx.list(companyInbox(companyId));
        const eligible = await Promise.all(entries.map(async (row) => {
            const pair = await ctx.get('careerPairSecrets/' + identifier(row.id));
            if (!pair || pair.companyId !== companyId)
                return null;
            const [prefs, actor, offer] = await Promise.all([ctx.get('careerPrivate/' + identifier(pair.candidate) + '/settings/preferences'),
                ctx.get('careerTestActors/' + pair.candidate), ctx.get(market + '/' + identifier(pair.offerId))]);
            return actor?.synthetic === true && actor.adult === true && active(prefs, companyId) && offer?.active ? listedIntro(row) : null;
        }));
        return { role: 'employer', company: company!.name, offers: (await ctx.list(market, 'companyId', companyId)).map(publicOffer), introductions: eligible.filter(Boolean) };
    }
    if (r.action === 'dashboard' || r.action === 'scheduled') {
        allow(!employer);
        let prefs = await ctx.get(prefsPath);
        const due = prefs?.active === true && prefs.frequency !== 'manual' && Number.isFinite(prefs.nextCheck) && prefs.nextCheck <= ctx.now;
        if (r.action === 'scheduled' && !due)
            return { checked: false };
        const offers = await publishedOffers(prefs?.blocked || []);
        const proofs = await selectedProofs(prefs);
        const rows = offers.map(row => ({ offer: publicOffer(row), comparison: prefs?.active ? t.compareOpportunity(prefs.prefs, row.offer, proofs) : null }));
        if (due && prefs) {
            const slot = String(prefs.nextCheck), interval = prefs.frequency === 'weekly' ? 7 : 30;
            ctx.put(account + '/recommendations/' + slot, { at: ctx.now, opportunities: rows.map(x => ({ offerId: x.offer.id, comparison: x.comparison })) });
            prefs = { ...prefs, lastChecked: ctx.now, nextCheck: ctx.now + interval * day, version: prefs.version + 1 };
            ctx.put(prefsPath, prefs);
        }
        if (r.action === 'scheduled')
            return { checked: due };
        const wallet = (await ctx.list('users/' + ctx.uid + '/caseWallet')).map(row => ({ id: row.id, ...approvedWallet(row) }));
        return { role: 'candidate', settings: prefs || { active: false, version: 0, prefs: {}, blocked: [], frequency: 'manual' }, identity: await ctx.get(identityPath) || { name: '', email: '' },
            offers: rows, wallet, introductions: await ctx.list(ownIntros) };
    }
    if (r.action === 'offer') {
        allow(employer);
        const id = identifier(r.offerId), path = market + '/' + id, old = await ctx.get(path);
        allow(!old || old.companyId === companyId);
        revision(old, r.version);
        const offer = t.normalizeOffer(object(r.offer));
        check(offer.title && offer.type && offer.sector && offer.region && offer.mode, 'Doplňte název, obor, typ, lokalitu a pracovní režim.');
        check(!t.reviewOfferWording(offer.title).length, 'Upravte omezující formulaci pracovních požadavků.');
        ctx.put(path, { id, companyId, company: company!.name, offer, active: r.active === true, version: r.version + 1 });
        return { id };
    }
    if (r.action === 'preferences') {
        allow(!employer);
        const current = await ctx.get(prefsPath);
        revision(current, r.version);
        const prefs = t.normalizePreferences(object(r.prefs));
        const frequency = known(r.frequency, ['manual', 'weekly', 'monthly'], 'Vyberte interval doporučení.');
        if (r.active)
            check(r.activateConsent === true, 'Aktivace vyžaduje výslovný souhlas.');
        const identity = syntheticContact(r.identity);
        const blocked = current?.blocked || [];
        const requested = r.evidenceIds ?? current?.evidenceIds ?? [];
        check(Array.isArray(requested) && requested.length <= 12, 'Vyberte nejvýše 12 dokladů.');
        const evidenceIds = [...new Set<string>(requested.map(identifier))];
        for (const id of evidenceIds) {
            check(await ctx.get('users/' + ctx.uid + '/caseWallet/' + id), 'Vybraný doklad v portfoliu chybí.');
        }
        if (current?.active && r.active !== true)
            await endIntroductions(await ctx.list(ownIntros), 'paused');
        ctx.put(identityPath, identity);
        ctx.put(prefsPath, { prefs, frequency, blocked, evidenceIds, active: r.active === true, version: r.version + 1, updatedAt: ctx.now,
            lastChecked: current?.lastChecked || null, nextCheck: frequency === 'manual' || !r.active ? null : (current?.active && frequency === current.frequency && current.nextCheck ? current.nextCheck : ctx.now + (frequency === 'weekly' ? 7 : 30) * day) });
        return { saved: true };
    }
    if (r.action === 'block' || r.action === 'unblock') {
        allow(!employer);
        const org = identifier(r.companyId), prefs = await ctx.get(prefsPath);
        check(prefs, 'Nejprve uložte preference.');
        revision(prefs, r.version);
        const blocked = new Set<string>(prefs.blocked || []);
        if (r.action === 'block')
            blocked.add(org);
        else
            blocked.delete(org);
        if (r.action === 'block') {
            const previous = await ctx.list(ownIntros, 'companyId', org);
            await endIntroductions(previous, 'blocked');
        }
        ctx.put(prefsPath, { ...prefs, blocked: [...blocked], version: r.version + 1 });
        return { saved: true };
    }
    if (r.action === 'interest') {
        allow(!employer);
        const prefs = await ctx.get(prefsPath), offer = await ctx.get(market + '/' + identifier(r.offerId));
        allow(offer?.active && active(prefs, offer.companyId));
        const target = await ctx.get('careerCompanies/' + identifier(offer.companyId));
        allow(target?.verified === true && target.synthetic === true);
        check(r.consent === true, 'Zpřístupnění vybraných požadavků vyžaduje potvrzení.');
        const existing = await ctx.list(ownIntros, 'offerId', r.offerId);
        if (existing.some(x => x.status !== 'revoked'))
            return { id: existing.find(x => x.status !== 'revoked')!.id };
        const skills = uniqueChoice(r.skills || [], [...offer.offer.requiredSkills, ...offer.offer.preferredSkills], 3);
        const comparison = t.compareOpportunity(prefs!.prefs, offer.offer, await selectedProofs(prefs)), preview = t.employerPreview(comparison, skills);
        const id = ctx.id(), alias = 'Zájemce ' + ctx.id().slice(0, 8), status = 'interested';
        const meta = { id, alias, offerId: r.offerId, offerTitle: offer.offer.title, companyId: offer.companyId, company: offer.company, status, preview };
        ctx.put(ownIntros + '/' + id, meta);
        ctx.put(companyInbox(offer.companyId) + '/' + id, meta);
        ctx.put('careerPairSecrets/' + id, { candidate: ctx.uid, companyId: offer.companyId, offerId: r.offerId });
        ctx.put(account + '/history/' + ctx.id(), { event: 'interest', companyId: offer.companyId, offerId: r.offerId, at: ctx.now });
        return { id };
    }
    if (r.action === 'history') {
        allow(!employer);
        return { events: await ctx.list(account + '/history') };
    }
    const id = identifier(r.id), pair = await ctx.get('careerPairSecrets/' + id);
    allow(pair);
    allow(employer ? pair.companyId === companyId : pair.candidate === ctx.uid);
    const cpath = 'careerPrivate/' + identifier(pair.candidate);
    const self = cpath + '/introductions/' + id, inbox = companyInbox(pair.companyId) + '/' + id;
    const [cand, intro, offer] = await Promise.all([ctx.get(cpath + '/settings/preferences'), ctx.get(self), ctx.get(market + '/' + identifier(pair.offerId))]);
    allow(intro);
    const sharePath = 'careerShares/' + id;
    const log = (event: string) => ctx.put(cpath + '/history/' + ctx.id(), { event, companyId: pair.companyId, offerId: pair.offerId, at: ctx.now });
    if (r.action === 'revoke') {
        allow(!employer);
        ctx.remove(inbox);
        ctx.put(self, { ...intro, status: 'revoked' });
        ctx.remove(sharePath);
        log('revoked');
        return { revoked: true };
    }
    const consentActor = await ctx.get('careerTestActors/' + identifier(pair.candidate)), recipient = await ctx.get('careerCompanies/' + identifier(pair.companyId));
    allow(consentActor?.synthetic && consentActor.adult === true && recipient?.synthetic === true && recipient.verified === true && active(cand, pair.companyId) && offer?.active && intro.status !== 'revoked');
    if (r.action === 'mutual') {
        allow(employer);
        if (intro.status !== 'interested')
            return { accepted: true };
        ctx.put(self, { ...intro, status: 'mutual' });
        ctx.put(inbox, { ...intro, status: 'mutual' });
        log('mutual');
        return { accepted: true };
    }
    if (r.action === 'consent') {
        allow(!employer);
        check(['mutual', 'shared'].includes(intro.status) && r.consent === true && r.companyId === pair.companyId, 'Nejprve musí souhlasit obě strany a musíte potvrdit příjemce.');
        const fields = uniqueChoice(r.fields || [], ['name', 'email'], 2), docs = r.walletIds || [];
        check(Array.isArray(docs) && docs.length <= 3 && (fields.length || docs.length), 'Vyberte konkrétní údaje.');
        const days = known(r.days, [1, 3, 7], 'Zvolte omezenou dobu.');
        const identity = await ctx.get(cpath + '/identity/contact');
        const contact: Row = {};
        for (const k of fields) {
            check(identity?.[k], 'Vybraný kontaktní údaj chybí.');
            contact[k] = identity[k];
        }
        const selected = [];
        for (const walletId of [...new Set(docs)]) {
            const row = await ctx.get('users/' + pair.candidate + '/caseWallet/' + identifier(walletId));
            check(row, 'Vybraný doklad už chybí.');
            selected.push(approvedWallet(row));
        }
        const expires = ctx.now + days * day, scopeVersion = ctx.id();
        ctx.put(sharePath, { contact, selected, expires, scopeVersion, companyId: pair.companyId });
        ctx.put(self, { ...intro, status: 'shared', expires, scopeVersion, fields, selectedCount: selected.length });
        ctx.put(inbox, { ...intro, status: 'shared', scopeVersion });
        log('consent');
        return { shared: true };
    }
    if (r.action === 'contact') {
        allow(employer);
        const s = await ctx.get(sharePath);
        allow(intro.status === 'shared' && s?.companyId === companyId && s.scopeVersion === intro.scopeVersion && s.expires > ctx.now, 'Souhlas chybí, byl odvolán nebo vypršel.');
        log('opened');
        return { contact: s.contact, selected: s.selected, expires: s.expires, scopeVersion: s.scopeVersion };
    }
    throw Error('Neznámá kariérní operace.');
}
