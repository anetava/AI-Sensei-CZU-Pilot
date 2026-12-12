export type Row = Record<string, any>;
export interface StudioContext {
    uid: string;
    role: string;
    preview: boolean;
    now: number;
    id(): string;
    draw(count: number): number;
    get(path: string): Promise<Row | null>;
    list(path: string, field?: string, value?: unknown): Promise<Row[]>;
    put(path: string, data: Row): void;
    remove(path: string): void;
}
export class StudioFault extends Error {
    constructor(public code: 'permission-denied' | 'invalid-argument' | 'failed-precondition' | 'not-found' | 'aborted' | 'resource-exhausted', message: string) { super(message); }
}
export function allow(ok: unknown, message = 'K této části nemáte oprávnění.'): asserts ok {
    if (!ok)
        throw new StudioFault('permission-denied', message);
}
export function check(ok: unknown, message: string): asserts ok {
    if (!ok)
        throw new StudioFault('invalid-argument', message);
}
export function identifier(v: unknown): string {
    check(typeof v === 'string' && /^[\w-]{1,140}$/.test(v), 'Neplatný identifikátor.');
    return v;
}
export function bounded(value: unknown, size: number, required = false): string {
    const result = value == null ? '' : value;
    check(typeof result === 'string' && result.length <= size && (!required || result.trim()), 'Zkontrolujte délku a vyplnění textu.');
    return result.trim();
}
export function object(value: unknown): Row {
    check(!!value && typeof value === 'object' && !Array.isArray(value), 'Neplatný formát záznamu.');
    return value as Row;
}
export function revision(row: Row | null, expected: any) {
    if (!Number.isInteger(expected) || (row?.version || 0) !== expected)
        throw new StudioFault('aborted', 'Záznam byl mezitím změněn. Obnovte ho a porovnejte obě verze.');
}
export function sizeLimit(value: unknown, limit: number) {
    check(new TextEncoder().encode(JSON.stringify(value)).length <= limit, 'Záznam překročil maximální velikost.');
}
export function known<T>(value: T, allowed: T[], message: string): T { check(allowed.includes(value), message); return value; }
export function compact(row: Row, keys: string[]) { return Object.fromEntries(keys.filter(k => Object.prototype.hasOwnProperty.call(row, k)).map(k => [k, row[k]])); }
export async function membership(ctx: StudioContext, school: unknown, role: string) {
    const path = 'institutions/' + identifier(school);
    const member = await ctx.get(path + '/members/' + ctx.uid);
    allow(member?.role === role);
    return { path, member };
}
