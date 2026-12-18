export function reviewMetrics(session) {
  const attempts = session.reviewCount;
  const again = session.ratingCounts.Again || 0;
  return {
    card_count: session.totalCards,
    reviewed_count: session.completedIds.length,
    answer_count: attempts,
    remaining_count: session.queue.length,
    again_count: again,
    ...(attempts ? { self_recall_pct: Math.round(100 * (attempts - again) / attempts) } : {}),
  };
}
