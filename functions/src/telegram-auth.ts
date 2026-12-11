import { timingSafeEqual } from "node:crypto";

// Telegram supplies its setWebhook secret_token verbatim in the request header.
// An unconfigured webhook must also reject empty or missing headers.
export function isTrustedTelegramRequest(header: unknown, configured: string | undefined): boolean {
    if (!configured || !/^[A-Za-z0-9_-]{1,256}$/.test(configured)) return false;
    if (typeof header !== "string" || header.length !== configured.length) return false;
    const supplied = Buffer.from(header);
    const expected = Buffer.from(configured);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
