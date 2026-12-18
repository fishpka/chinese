import { reviewMetrics } from "../src/lib/analytics/review.js";
import assert from 'node:assert/strict';
import test from 'node:test';
import { getTaipeiDateKey } from '../src/lib/dailyWord.js';
import { createNewCard, previewIntervals, scheduleReview } from '../src/lib/flashcards/fsrs.js';
import { advanceReviewSession } from '../src/lib/flashcards/queue.js';
import {
  buildReviewIds,
  createEmptyFlashcardStore,
  getDailyReviewCounts,
  getFlashcardId,
  readFlashcardStore,
  toggleSavedFlashcard,
  writeFlashcardStore,
} from '../src/lib/flashcards/storage.js';

function installLocalStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  const previousWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  };
  return {
    values,
    restore() {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    },
  };
}

function entry(term) {
  return { term, editable: { term } };
}

test('flashcard ids are stable and saved FSRS data survives a localStorage reload', async () => {
  const storage = installLocalStorage();
  try {
    const id = getFlashcardId(entry('一箭双雕'));
    assert.equal(id, getFlashcardId(entry('一箭双雕')));
    assert.notEqual(id, getFlashcardId(entry('一举两得')));
    const now = new Date('2026-12-15T08:00:00.000Z');
    const card = await createNewCard(id, now);
    const store = createEmptyFlashcardStore();
    const firstReview = await scheduleReview(card, 'Good', now);
    store.cards[id] = {
      id,
      term: '一箭双雕',
      savedAt: now.toISOString(),
      lastReviewedAt: now.toISOString(),
      saved: true,
      fsrsCard: firstReview.card,
      reviews: [firstReview.revlog],
    };
    store.dailyStats['2026-12-15'] = { newIntroduced: 1, reviewCount: 1, completedCards: 1, ratings: { Again: 0, Hard: 0, Good: 1, Easy: 0 } };
    store.activeSession = { queue: [{ id, retries: 0 }], totalCards: 1, completedIds: [], ratingCounts: { Again: 0, Hard: 0, Good: 0, Easy: 0 } };
    assert.equal(writeFlashcardStore(store).ok, true);

    const restored = readFlashcardStore().data;
    assert.equal(restored.version, 1);
    assert.equal(restored.cards[id].saved, true);
    assert.equal(restored.cards[id].fsrsCard.cardId, id);
    assert.equal(new Date(restored.cards[id].fsrsCard.dueAt).toISOString(), firstReview.card.dueAt);
    assert.equal(restored.cards[id].reviews[0].reviewTime, now.toISOString());
    assert.equal(restored.dailyStats['2026-12-15'].completedCards, 1);
    assert.equal(restored.activeSession.queue[0].id, id);
  } finally {
    storage.restore();
  }
});

test('save, duplicate protection, remove and save again retain the original schedule', async () => {
  const now = new Date('2026-12-15T08:00:00.000Z');
  const word = entry('画龙点睛');
  const id = getFlashcardId(word);
  const fsrsCard = await createNewCard(id, now);
  const empty = createEmptyFlashcardStore();
  const saved = toggleSavedFlashcard(empty, word, fsrsCard, now);
  assert.equal(saved.saved, true);
  assert.equal(Object.keys(saved.store.cards).length, 1);
  const duplicateToggle = toggleSavedFlashcard(saved.store, word, fsrsCard, now);
  assert.equal(duplicateToggle.saved, false);
  assert.equal(Object.keys(duplicateToggle.store.cards).length, 1);
  const resaved = toggleSavedFlashcard(duplicateToggle.store, word, fsrsCard, new Date(now.getTime() + 10_000));
  assert.equal(resaved.saved, true);
  assert.equal(resaved.record.savedAt, now.toISOString());
  assert.equal(resaved.record.fsrsCard, fsrsCard);
});

test('corrupt saved data is backed up without deleting the original contents', () => {
  const raw = '{"version":broken';
  const storage = installLocalStorage({ chinese_adventure_flashcards: raw });
  try {
    const result = readFlashcardStore();
    assert.equal(result.warning, 'corrupt-backed-up');
    assert.equal(storage.values.get('chinese_adventure_flashcards'), raw);
    assert.equal(storage.values.get('chinese_adventure_flashcards_corrupt_backup'), raw);
  } finally {
    storage.restore();
  }
});

test('unavailable localStorage falls back to in-memory state and reports the limitation', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } };
  try {
    assert.equal(readFlashcardStore().warning, 'storage-unavailable');
    assert.equal(writeFlashcardStore(createEmptyFlashcardStore()).warning, 'storage-unavailable');
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('due cards come first and daily new-card allowance is capped at ten', async () => {
  const now = new Date('2026-12-15T08:00:00.000Z');
  const store = createEmptyFlashcardStore();
  const dueId = getFlashcardId(entry('刻舟求剑'));
  const dueCard = await createNewCard(dueId, now);
  dueCard.scheduleStatus = 'review';
  dueCard.state = 2;
  dueCard.dueAt = new Date(now.getTime() - 60_000).toISOString();
  store.cards[dueId] = { id: dueId, term: '刻舟求剑', savedAt: now.toISOString(), saved: true, fsrsCard: dueCard, reviews: [] };
  for (let index = 0; index < 12; index += 1) {
    const term = `新成语${index}`;
    const id = getFlashcardId(entry(term));
    store.cards[id] = {
      id,
      term,
      savedAt: new Date(now.getTime() + index).toISOString(),
      saved: true,
      fsrsCard: await createNewCard(id, now),
      reviews: [],
    };
  }

  const ids = buildReviewIds(store, now, 10);
  assert.equal(ids.length, 11);
  assert.equal(ids[0], dueId);
  assert.equal(getDailyReviewCounts(store, now).due, 1);
  assert.equal(getDailyReviewCounts(store, now).newCards, 12);
});

test('all FSRS grades preview and store complete card and review-log dates', async () => {
  const now = new Date('2026-12-15T08:00:00.000Z');
  const id = getFlashcardId(entry('守株待兔'));
  const fresh = await createNewCard(id, now);
  const previews = await previewIntervals(fresh, now);
  assert.deepEqual(Object.keys(previews).sort(), ['1', '2', '3', '4']);
  for (const grade of ['Again', 'Hard', 'Good', 'Easy']) {
    const result = await scheduleReview(fresh, grade, now);
    assert.equal(result.card.cardId, id);
    assert.equal(typeof result.card.stability, 'number');
    assert.equal(typeof result.card.difficulty, 'number');
    assert.ok(Number.isFinite(new Date(result.card.dueAt).getTime()));
    assert.equal(result.revlog.rating, grade === 'Again' ? 1 : grade === 'Hard' ? 2 : grade === 'Good' ? 3 : 4);
    assert.equal(result.revlog.reviewTime, now.toISOString());
  }

  const reviewed = await scheduleReview(fresh, 'Good', now);
  reviewed.card.dueAt = now.toISOString();
  const relearning = await scheduleReview(reviewed.card, 'Again', now);
  assert.equal(relearning.state, 3);
  assert.equal(relearning.card.scheduleStatus, 'learning');
  assert.ok(new Date(relearning.card.dueAt).getTime() > now.getTime());
});

test('Again returns behind the other cards, then graduates on its next answer', () => {
  const session = {
    queue: [{ id: 'a', retries: 0 }, { id: 'b', retries: 0 }],
    completedIds: [],
    ratingCounts: { Again: 0, Hard: 0, Good: 0, Easy: 0 },
    reviewCount: 0,
  };
  const dueAt = '2026-12-15T08:01:00.000Z';
  const first = advanceReviewSession(session, 'Again', dueAt);
  assert.deepEqual(first.queue, [{ id: 'b', retries: 0 }, { id: 'a', retries: 1, dueAt }]);
  assert.deepEqual(first.completedIds, []);
  const second = advanceReviewSession(first, 'Good');
  assert.deepEqual(second.queue, [{ id: 'a', retries: 1, dueAt }]);
  const third = advanceReviewSession(second, 'Again');
  assert.deepEqual(third.queue, []);
  assert.deepEqual(third.completedIds, ['b', 'a']);
  assert.equal(third.completed, true);
  assert.equal(third.ratingCounts.Again, 2);
});

test('due checks use absolute instants across Taipei midnight', async () => {
  const beforeMidnight = new Date('2026-12-15T15:59:00.000Z');
  const afterMidnight = new Date('2026-12-15T16:01:00.000Z');
  assert.notEqual(getTaipeiDateKey(beforeMidnight), getTaipeiDateKey(afterMidnight));
  const id = getFlashcardId(entry('亡羊补牢'));
  const card = await createNewCard(id, beforeMidnight);
  card.scheduleStatus = 'review';
  card.state = 2;
  card.dueAt = new Date('2026-12-15T16:00:00.000Z').toISOString();
  const store = createEmptyFlashcardStore();
  store.cards[id] = { id, term: '亡羊补牢', savedAt: beforeMidnight.toISOString(), saved: true, fsrsCard: card, reviews: [] };
  assert.equal(getDailyReviewCounts(store, beforeMidnight).due, 0);
  assert.equal(getDailyReviewCounts(store, afterMidnight).due, 1);
});

test('pinyin output includes tone marks for review cards', async () => {
  const { pinyin } = await import('pinyin-pro');
  assert.equal(pinyin('画龙点睛'), 'huà lóng diǎn jīng');
});

test('review metrics distinguish retries from completed cards', () => {
  const start = {
    queue: [{ id: 'a', retries: 0 }], totalCards: 1, completedIds: [],
    ratingCounts: {}, reviewCount: 0,
  };
  assert.equal(reviewMetrics(start).self_recall_pct, undefined);
  const retry = advanceReviewSession(start, 'Again');
  assert.equal(reviewMetrics(retry).reviewed_count, 0);
  assert.equal(reviewMetrics(retry).self_recall_pct, 0);
  assert.deepEqual(reviewMetrics(advanceReviewSession(retry, 'Good')), {
    card_count: 1, reviewed_count: 1, answer_count: 2, remaining_count: 0,
    again_count: 1, self_recall_pct: 50,
  });
});
