import { useCallback, useRef, useState } from 'react';
import { getTaipeiDateKey } from '../dailyWord.js';
import { CARD_STATES, createNewCard, scheduleReview } from './fsrs.js';
import { advanceReviewSession } from './queue.js';
import {
  buildReviewIds,
  getFlashcardId,
  readFlashcardStore,
  toggleSavedFlashcard,
  writeFlashcardStore,
} from './storage.js';

const EMPTY_RATINGS = { Again: 0, Hard: 0, Good: 0, Easy: 0 };

export function useFlashcardStore() {
  const [initial] = useState(readFlashcardStore);
  const [store, setStore] = useState(initial.data);
  const storeRef = useRef(store);
  const [storageWarning, setStorageWarning] = useState(initial.warning);

  const commit = useCallback((next) => {
    storeRef.current = next;
    setStore(next);
    const result = writeFlashcardStore(next);
    if (!result.ok) setStorageWarning(result.warning);
    else if (storageWarning) setStorageWarning('');
    return next;
  }, [storageWarning]);

  const toggleSaved = useCallback(async (entry) => {
    const id = getFlashcardId(entry);
    if (id === 'idiom:') return { changed: false, saved: false };
    const current = storeRef.current;
    const existing = current.cards[id];
    const now = new Date();
    const fsrsCard = existing?.fsrsCard || await createNewCard(id, now);
    const result = toggleSavedFlashcard(current, entry, fsrsCard, now);
    if (result.changed) commit(result.store);
    return result;
  }, [commit]);

  const startReview = useCallback(async (entries, now = new Date()) => {
    const current = storeRef.current;
    if (current.activeSession?.queue?.length) return { resumed: true, session: current.activeSession };

    const dateKey = getTaipeiDateKey(now);
    const daily = current.dailyStats[dateKey] || { newIntroduced: 0, reviewCount: 0, ratings: { ...EMPTY_RATINGS }, completedRounds: 0 };
    const ids = buildReviewIds(current, now, Math.max(0, 10 - daily.newIntroduced));
    if (!ids.length) return { resumed: false, session: null };

    const entryById = new Map(entries.map((entry) => [getFlashcardId(entry), entry]));
    let cards = { ...current.cards };
    const sessionIds = [];
    for (const id of ids) {
      const entry = entryById.get(id);
      const record = cards[id];
      if (!record || !entry) continue;
      const fsrsCard = record.fsrsCard || await createNewCard(id, now);
      cards[id] = { ...record, fsrsCard };
      sessionIds.push(id);
    }
    if (!sessionIds.length) return { resumed: false, session: null };

    const newIds = sessionIds.filter((id) => cards[id].fsrsCard.scheduleStatus === 'new');
    const session = {
      dayKey: dateKey,
      queue: sessionIds.map((id) => ({ id, retries: 0 })),
      totalCards: sessionIds.length,
      completedIds: [],
      ratingCounts: { ...EMPTY_RATINGS },
      reviewCount: 0,
      startedAt: now.toISOString(),
    };
    const next = {
      ...current,
      cards,
      dailyStats: {
        ...current.dailyStats,
        [dateKey]: { ...daily, newIntroduced: daily.newIntroduced + newIds.length },
      },
      activeSession: session,
    };
    commit(next);
    return { resumed: false, session };
  }, [commit]);

  const submitRating = useCallback(async (id, rating, now = new Date()) => {
    const current = storeRef.current;
    const session = current.activeSession;
    const queued = session?.queue?.[0];
    if (!session || !queued || queued.id !== id) return null;

    const record = current.cards[id];
    if (!record?.fsrsCard) return null;
    const result = await scheduleReview(record.fsrsCard, rating, now);
    const advancedSession = advanceReviewSession(session, rating, result.card.dueAt);
    const nextSession = advancedSession;
    const { retried: retry } = advancedSession;
    const dateKey = getTaipeiDateKey(now);
    const daily = current.dailyStats[dateKey] || { newIntroduced: 0, reviewCount: 0, ratings: { ...EMPTY_RATINGS }, completedRounds: 0 };
    const completed = advancedSession.completed;
    const completedCard = !retry && !session.completedIds.includes(id);
    const updatedRecord = {
      ...record,
      fsrsCard: result.card,
      reviews: [...(record.reviews || []), result.revlog],
      lastReviewedAt: now.toISOString(),
    };
    const next = {
      ...current,
      cards: { ...current.cards, [id]: updatedRecord },
      dailyStats: {
        ...current.dailyStats,
        [dateKey]: {
          ...daily,
          reviewCount: daily.reviewCount + 1,
          completedCards: (daily.completedCards || 0) + (completedCard ? 1 : 0),
          ratings: { ...daily.ratings, [rating]: (daily.ratings?.[rating] || 0) + 1 },
          completedRounds: daily.completedRounds + (completed ? 1 : 0),
        },
      },
      activeSession: completed ? null : nextSession,
    };
    commit(next);
    return {
      completed,
      retried: retry,
      session: nextSession,
      card: updatedRecord,
      state: CARD_STATES[result.state] || 'review',
      todayCompleted: next.dailyStats[dateKey].completedCards,
    };
  }, [commit]);

  const getSavedStatus = useCallback((entry) => Boolean(storeRef.current.cards[getFlashcardId(entry)]?.saved), []);

  const storeWarning = storageWarning === 'corrupt-backed-up'
    ? 'corrupt-backed-up'
    : storageWarning === 'corrupt-unavailable'
      ? 'corrupt-unavailable'
      : storageWarning === 'storage-unavailable'
        ? 'storage-unavailable'
        : '';

  return {
    store,
    storageWarning: storeWarning,
    getSavedStatus,
    toggleSaved,
    startReview,
    submitRating,
  };
}
