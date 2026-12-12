import { allow, check, identifier, known, type Row, type StudioContext } from './studio-context';
// These amounts are test inputs, in whole CZK. No payment provider or live licence is connected.
export async function pilotLicence(ctx: StudioContext, r: Row) {
    const scope = known(r.scope, ['institution', 'employer'], 'Vyberte typ účtu.');
    let entity: string;
    if (scope === 'institution') {
        entity = identifier(r.school);
        const member = await ctx.get('institutions/' + entity + '/members/' + ctx.uid);
        allow(member?.role === 'admin');
    }
    else {
        const grant = await ctx.get('careerTestActors/' + ctx.uid);
        allow(grant?.role === 'employer' && grant.synthetic === true);
        entity = identifier(grant.companyId);
        const org = await ctx.get('careerCompanies/' + entity);
        allow(org?.verified === true && org.synthetic === true);
    }
    const ref = 'pilotLicenceScopes/' + scope + '_' + entity;
    const config = await ctx.get(ref);
    allow(config?.synthetic === true && config.currency === 'CZK', 'Testovací licence není pro tento účet zapnuta.');
    const plans: Row = scope === 'institution' ? { 'school': 'Školní licence', 'university': 'Univerzitní licence', 'provider': 'Vzdělávací agentura' } :
        { 'talent': 'Zaměstnavatelský účet', 'company': 'Firemní vzdělávání' };
    if (r.action === 'licence')
        return { scope, plans, active: config.active || null, version: config.version || 0,
            receipts: (await ctx.list(ref + '/receipts')).map(({ id, createdAt, plan, seats, total }) => ({ id, createdAt, plan, seats, total })).sort((a, b) => b.createdAt - a.createdAt) };
    const id = identifier(r.requestId), receiptPath = ref + '/receipts/' + id;
    const plan = known(r.plan, Object.keys(plans), 'Vyberte dostupný plán.');
    const quantity = (v: unknown, lo: number, hi: number) => { check(typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi, 'Zkontrolujte modelovou cenu a počet míst.'); return v; };
    const seats = quantity(r.seats, 1, 10000), seatPrice = quantity(r.seatPrice, 0, 100000), basePrice = quantity(r.basePrice, 0, 1000000);
    check(r.testConfirmation === true, 'Potvrďte vystavení modelového dokladu.');
    const prior = await ctx.get(receiptPath);
    if (prior) {
        check(prior.plan === plan && prior.seats === seats && prior.seatPrice === seatPrice && prior.basePrice === basePrice, 'Stejný požadavek již má jiné parametry.');
        return { receipt: prior };
    }
    check(Number.isSafeInteger(r.version) && r.version === (config.version || 0), 'Nastavení se mezitím změnilo. Obnovte přehled.');
    const receipt = { id, kind: 'test', currency: 'CZK', plan, seats, seatPrice, basePrice, total: basePrice + seats * seatPrice, createdAt: ctx.now };
    ctx.put(receiptPath, receipt);
    ctx.put(ref, { ...config, version: r.version + 1, active: { plan, seats, receiptId: id } });
    return { receipt };
}
