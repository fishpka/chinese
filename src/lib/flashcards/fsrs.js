import { DefaultScheduler, Rating, State } from 'ts-fsrs';

export const FSRS_VERSION = 'FSRS-7';
export const DAILY_NEW_LIMIT = 10;

let schedulerPromise;

export function getScheduler() {
  schedulerPromise ??= DefaultScheduler({
    version: FSRS_VERSION,
    desiredRetention: 0.9,
    enableShortTerm: true,
    learningSteps: ['1m', '10m'],
    relearningSteps: ['10m'],
    enableFuzz: false,
  });
  return schedulerPromise;
}

export function toSerializable(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toSerializable);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toSerializable(item)]));
}

export function fromSerializable(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(fromSerializable);
  const output = { ...value };
  for (const key of ['dueAt', 'lastReviewAt', 'reviewTime']) {
    if (typeof output[key] === 'string') output[key] = new Date(output[key]);
  }
  return output;
}

export async function createNewCard(id, now = new Date()) {
  const scheduler = await getScheduler();
  return toSerializable(scheduler.newCard({ cardId: id, now }));
}

export async function previewIntervals(card, now = new Date()) {
  const scheduler = await getScheduler();
  const preview = scheduler.preview({ card: fromSerializable(card), now });
  return Object.fromEntries(preview.map(({ grade, card: nextCard }) => [
    grade,
    nextCard.dueAt.getTime() - now.getTime(),
  ]));
}

export async function scheduleReview(card, rating, now = new Date()) {
  const scheduler = await getScheduler();
  const result = scheduler.review({
    card: fromSerializable(card),
    grade: Rating[rating],
    now,
  });
  return {
    card: toSerializable(result.card),
    revlog: toSerializable(result.revlog),
    state: result.card.state,
  };
}

export const CARD_STATES = Object.freeze({
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
});

export const RATINGS = Object.freeze(['Again', 'Hard', 'Good', 'Easy']);
