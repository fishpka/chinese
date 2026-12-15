export const FLASHCARD_STORAGE_KEY = 'chinese_adventure_flashcards';
export const FLASHCARD_DATA_VERSION = 1;
const BACKUP_KEY = `${FLASHCARD_STORAGE_KEY}_corrupt_backup`;

let memoryStore;
let pendingCorruptBackup = null;

export function createEmptyFlashcardStore() {
  return {
    version: FLASHCARD_DATA_VERSION,
    cards: {},
    dailyStats: {},
    activeSession: null,
  };
}

export function getFlashcardId(entry) {
  const term = String(entry?.editable?.term || entry?.term || '').normalize('NFKC').trim();
  return `idiom:${encodeURIComponent(term)}`;
}

export function toggleSavedFlashcard(store, entry, fsrsCard, now = new Date()) {
  const id = getFlashcardId(entry);
  if (id === 'idiom:') return { changed: false, saved: false, store };
  const existing = store.cards[id];
  const saved = !existing?.saved;
  const record = {
    ...existing,
    id,
    term: entry.editable?.term || entry.term,
    savedAt: existing?.savedAt || now.toISOString(),
    saved,
    fsrsCard: existing?.fsrsCard || fsrsCard,
    reviews: existing?.reviews || [],
  };
  return {
    changed: true,
    saved,
    id,
    record,
    store: { ...store, cards: { ...store.cards, [id]: record } },
  };
}

function isValidStore(value) {
  return value && value.version === FLASHCARD_DATA_VERSION
    && value.cards && typeof value.cards === 'object' && !Array.isArray(value.cards)
    && value.dailyStats && typeof value.dailyStats === 'object' && !Array.isArray(value.dailyStats);
}

export function readFlashcardStore() {
  if (typeof window === 'undefined') {
    return { data: memoryStore || createEmptyFlashcardStore(), warning: '' };
  }

  try {
    const raw = window.localStorage.getItem(FLASHCARD_STORAGE_KEY);
    if (!raw) return { data: memoryStore || createEmptyFlashcardStore(), warning: '' };
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      try {
        window.localStorage.setItem(BACKUP_KEY, raw);
        return { data: createEmptyFlashcardStore(), warning: 'corrupt-backed-up' };
      } catch {
        pendingCorruptBackup = raw;
        return { data: memoryStore || createEmptyFlashcardStore(), warning: 'corrupt-unavailable' };
      }
    }
    if (isValidStore(parsed)) {
      memoryStore = parsed;
      return { data: parsed, warning: '' };
    }
    try {
      window.localStorage.setItem(BACKUP_KEY, raw);
      return { data: createEmptyFlashcardStore(), warning: 'corrupt-backed-up' };
    } catch {
      pendingCorruptBackup = raw;
      return { data: memoryStore || createEmptyFlashcardStore(), warning: 'corrupt-unavailable' };
    }
  } catch {
    return { data: memoryStore || createEmptyFlashcardStore(), warning: 'storage-unavailable' };
  }
}

export function writeFlashcardStore(data) {
  memoryStore = data;
  if (typeof window === 'undefined') return { ok: false, warning: 'storage-unavailable' };
  try {
    if (pendingCorruptBackup !== null) {
      window.localStorage.setItem(BACKUP_KEY, pendingCorruptBackup);
      pendingCorruptBackup = null;
    }
    window.localStorage.setItem(FLASHCARD_STORAGE_KEY, JSON.stringify(data));
    return { ok: true, warning: '' };
  } catch {
    return { ok: false, warning: 'storage-unavailable' };
  }
}

export function getDailyReviewCounts(store, now = new Date()) {
  const saved = Object.values(store.cards).filter((card) => card.saved);
  const newCards = saved.filter((card) => !card.fsrsCard || card.fsrsCard.scheduleStatus === 'new');
  const due = saved.filter((card) => card.fsrsCard
    && card.fsrsCard.scheduleStatus !== 'new'
    && new Date(card.fsrsCard.dueAt).getTime() <= now.getTime());
  return { due: due.length, newCards: newCards.length, totalSaved: saved.length };
}

export function buildReviewIds(store, now = new Date(), newLimit = 10) {
  const saved = Object.values(store.cards).filter((card) => card.saved);
  const due = saved
    .filter((card) => card.fsrsCard && card.fsrsCard.scheduleStatus !== 'new'
      && new Date(card.fsrsCard.dueAt).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.fsrsCard.dueAt) - new Date(b.fsrsCard.dueAt)
      || new Date(a.savedAt) - new Date(b.savedAt));
  const unseen = saved
    .filter((card) => !card.fsrsCard || card.fsrsCard.scheduleStatus === 'new')
    .sort((a, b) => new Date(a.savedAt) - new Date(b.savedAt));
  return [
    ...due.map((card) => card.id),
    ...unseen.slice(0, Math.max(0, newLimit)).map((card) => card.id),
  ];
}

export function getReviewCardMap(store, entries) {
  const byId = new Map(entries.map((entry) => [getFlashcardId(entry), entry]));
  return Object.fromEntries(Object.values(store.cards)
    .filter((card) => card.saved && byId.has(card.id))
    .map((card) => [card.id, { ...card, entry: byId.get(card.id) }]));
}
