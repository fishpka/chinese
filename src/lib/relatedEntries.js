import { firstMeetingTerms } from '../data/wordComparisons.js';

export function getWordConnections(entry, entries) {
  const candidates = entries.filter((candidate) => candidate.id !== entry.id);
  const termCharacters = new Set([...entry.term]);
  const emotions = new Set(entry.editable.emotions);
  const related = candidates
    .map((candidate) => {
      const sharedEmotions = candidate.editable.emotions.filter((emotion) => emotions.has(emotion)).length;
      const sharedCharacters = [...candidate.term].filter((character) => termCharacters.has(character)).length;
      return { candidate, score: sharedEmotions * 4 + sharedCharacters };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 6)
    .map(({ candidate }) => candidate);
  const primaryEmotion = entry.editable.emotions[0];
  const relatedIds = new Set(related.map(({ id }) => id));
  const sameEmotion = primaryEmotion ? candidates
    .filter((candidate) => !relatedIds.has(candidate.id) && candidate.editable.emotions.includes(primaryEmotion))
    .slice(0, 6) : [];
  const compared = Object.hasOwn(firstMeetingTerms, entry.term)
    ? entries.filter(({ term }) => Object.hasOwn(firstMeetingTerms, term))
    : [];

  return { related, sameEmotion, compared };
}
