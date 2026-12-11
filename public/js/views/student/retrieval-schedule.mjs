const DAY = 24 * 60 * 60 * 1000;
const CORRECT_DAYS = [1, 3, 7, 14, 30];
export const AGAIN_MS = 10 * 60 * 1000;

export function readCards(raw) {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  const input = Array.isArray(raw) ? raw : raw?.cards;
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => ({
      front: item?.front ?? item?.question ?? item?.term,
      back: item?.back ?? item?.answer ?? item?.definition,
    }))
    .filter(
      (item) =>
        typeof item.front === 'string' &&
        item.front.trim() &&
        typeof item.back === 'string' &&
        item.back.trim(),
    );
}

// A substantive edit to either side creates a new review item while reordering keeps the same ID.
export async function makeDeck(raw, cryptoApi = globalThis.crypto) {
  return Promise.all(
    readCards(raw).map(async ({ front, back }) => {
      const bytes = new TextEncoder().encode(
        JSON.stringify([front.trim().normalize('NFC'), back.trim().normalize('NFC')]),
      );
      const digest = await cryptoApi.subtle.digest('SHA-256', bytes);
      const id = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
      return { id, front, back };
    }),
  );
}

export function reviewQueue(deck, records, now) {
  const unique = Array.from(new Map(deck.map((item) => [item.id, item])).values());
  return unique
    .filter((card) => !(records[card.id]?.dueAt > now))
    .sort((a, b) => (records[a.id]?.dueAt ?? Infinity) - (records[b.id]?.dueAt ?? Infinity));
}

export function rateCard(previous, recalled, now) {
  if (previous?.dueAt > now) return previous;
  const previousLevel = Number.isInteger(previous?.level) ? previous.level : 0;
  const level = recalled ? Math.min(CORRECT_DAYS.length, Math.max(0, previousLevel) + 1) : 0;
  const delay = recalled ? CORRECT_DAYS[level - 1] * DAY : AGAIN_MS;
  return { version: 1, level, reviewedAt: now, dueAt: now + delay };
}
