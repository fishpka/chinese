const RATINGS = ['Again', 'Hard', 'Good', 'Easy'];

export function advanceReviewSession(session, rating, dueAt = null) {
  if (!session?.queue?.length || !RATINGS.includes(rating)) return null;
  const [current, ...remaining] = session.queue;
  const retry = rating === 'Again' && current.retries < 1;
  const queue = retry ? [...remaining, { ...current, retries: current.retries + 1, dueAt }] : remaining;
  const completedIds = retry || session.completedIds.includes(current.id)
    ? session.completedIds
    : [...session.completedIds, current.id];

  return {
    ...session,
    queue,
    completedIds,
    ratingCounts: { ...session.ratingCounts, [rating]: (session.ratingCounts[rating] || 0) + 1 },
    reviewCount: session.reviewCount + 1,
    retried: retry,
    completed: queue.length === 0,
  };
}
