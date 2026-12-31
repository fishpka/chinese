import IdiomArt from './IdiomArt.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Clock3, Heart, RotateCcw } from 'lucide-react';
import { Rating } from 'ts-fsrs';
import { getTaipeiDateKey } from '../lib/dailyWord.js';
import { reviewMetrics } from '../lib/analytics/review.js';
import { trackEvent } from '../lib/analytics/umami.js';
import { getDailyReviewCounts, getFlashcardId } from '../lib/flashcards/storage.js';
import { previewIntervals } from '../lib/flashcards/fsrs.js';
import PronunciationButton from './PronunciationButton.jsx';
import { useArchiveLinks } from '../lib/archiveNavigation.js';

const ratingOptions = [
  { id: 'Again', label: 'againShort', description: 'again', tone: 'again' },
  { id: 'Hard', label: 'hardShort', description: 'hard', tone: 'hard' },
  { id: 'Good', label: 'goodShort', description: 'good', tone: 'good' },
  { id: 'Easy', label: 'easyShort', description: 'easy', tone: 'easy' },
];

function formatInterval(milliseconds, locale) {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60_000));
  if (minutes < 60) return locale === 'zh' ? `${minutes} 分钟` : locale === 'fr' ? `${minutes} min` : `${minutes} min`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return locale === 'zh' ? `${hours} 小时` : locale === 'fr' ? `${hours} h` : `${hours} hr`;
  const days = Math.ceil(hours / 24);
  return locale === 'zh' ? `${days} 天` : locale === 'fr' ? `${days} j` : `${days} day${days === 1 ? '' : 's'}`;
}

function formatCountdown(milliseconds, locale) {
  if (milliseconds < 60_000) {
    const seconds = Math.max(1, Math.ceil(milliseconds / 1000));
    if (locale === 'zh') return `${seconds} 秒`;
    if (locale === 'fr') return `${seconds} s`;
    return `${seconds} sec`;
  }
  return formatInterval(milliseconds, locale);
}

function formatDate(value, locale) {
  if (!value) return '';
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function StorageNotice({ warning, messages }) {
  if (!warning) return null;
  const copyKey = warning === 'corrupt-backed-up'
    ? 'storageCorruptBackedUp'
    : warning === 'corrupt-unavailable'
      ? 'storageCorruptUnavailable'
      : 'storageUnavailable';
  return (
    <p className="flashcard-notice" role="status">{messages[copyKey]}</p>
  );
}

export default function DailyReviewPage({
  entries,
  locale,
  messages,
  store,
  storageWarning,
  toggleSaved,
  startReview,
  submitRating,
}) {
  const { homeLink } = useArchiveLinks();
  const [reviewing, setReviewing] = useState(Boolean(store.activeSession?.queue?.length));
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [complete, setComplete] = useState(null);
  const [hasReviewError, setHasReviewError] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const entryById = useMemo(() => new Map(entries.map((entry) => [getFlashcardId(entry), entry])), [entries]);
  const savedCards = useMemo(() => Object.values(store.cards)
    .filter((card) => card.saved && entryById.has(card.id))
    .sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt)), [entryById, store.cards]);
  const counts = getDailyReviewCounts(store);
  const dateKey = getTaipeiDateKey();
  const todayStats = store.dailyStats[dateKey] || { newIntroduced: 0, reviewCount: 0, ratings: {} };
  const dailyNewRemaining = Math.max(0, 10 - (todayStats.newIntroduced || 0));
  const session = store.activeSession;
  const currentQueueItem = session?.queue?.[0];
  const currentRecord = currentQueueItem ? store.cards[currentQueueItem.id] : null;
  const currentEntry = currentQueueItem ? entryById.get(currentQueueItem.id) : null;
  const currentCardId = currentQueueItem?.id || '';
  const waitMilliseconds = currentQueueItem?.dueAt
    ? Math.max(0, new Date(currentQueueItem.dueAt).getTime() - clockNow)
    : 0;

  const revealed = useRef(false);
  useEffect(() => {
    if (!reviewing || !currentQueueItem) return;
    function onHide() {
      const waiting = Date.parse(currentQueueItem.dueAt) > Date.now();
      trackEvent('review_interrupt', {
        ...reviewMetrics(session), reason: 'pagehide',
        stage: waiting ? 'waiting' : revealed.current ? 'revealed' : 'question',
      });
    }
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [reviewing, session, currentQueueItem]);

  function handlePause() {
    trackEvent('review_interrupt', {
      ...reviewMetrics(session), reason: 'pause',
      stage: waitMilliseconds > 0 ? 'waiting' : revealed.current ? 'revealed' : 'question',
    });
    revealed.current = false;
    setReviewing(false);
  }

  async function handleStartReview() {
    setIsStarting(true);
    setHasReviewError(false);
    try {
      const result = await startReview(entries);
      if (!result.session) return;
      setComplete(null);
      setReviewing(true);
      trackEvent(result.resumed ? 'review_resume' : 'review_start', reviewMetrics(result.session));
    } catch {
      setHasReviewError(true);
    } finally {
      setIsStarting(false);
    }
  }

  async function handleToggleSaved(entry) {
    const result = await toggleSaved(entry);
    if (!result.changed) return;
    trackEvent(result.saved ? 'add_flashcard' : 'remove_flashcard', { idiom_id: result.id });
  }

  async function handleRating(rating) {
    if (!currentQueueItem || isSubmitting) return;
    setIsSubmitting(true);
    setHasReviewError(false);
    try {
      const result = await submitRating(currentQueueItem.id, rating);
      if (!result) return;
      revealed.current = false;
      trackEvent('review_answer', {
        ...reviewMetrics(result.session),
        is_retry: currentQueueItem.retries > 0,
        rating: rating.toLowerCase(),
        card_state: result.state,
        idiom_id: currentQueueItem.id,
      });
      if (result.completed) {
        const now = Date.now();
        const dueAt = [result.card.fsrsCard.dueAt, ...Object.values(store.cards)
          .filter((card) => card.saved && card.id !== currentQueueItem.id)
          .map((card) => card.fsrsCard?.dueAt)]
          .filter(Boolean)
          .filter((value) => new Date(value).getTime() > now)
          .sort((a, b) => new Date(a) - new Date(b))[0] || null;
        setComplete({
          ...result.session,
          nextDueAt: dueAt,
          nextInterval: dueAt ? formatInterval(new Date(dueAt).getTime() - now, locale) : '',
          todayCompleted: result.todayCompleted,
        });
        setReviewing(false);
        trackEvent('review_complete', reviewMetrics(result.session));
      }
    } catch {
      setHasReviewError(true);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleReveal() {
    revealed.current = true;
    trackEvent('reveal_answer', { idiom_id: currentCardId });
  }

  const savedTerms = savedCards.map((card) => card.term).join(', ');

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-8 sm:pt-14 lg:px-12">
      <StorageNotice warning={storageWarning} messages={messages} />
      {hasReviewError && <p className="flashcard-notice" role="alert">{messages.reviewError}</p>}

      {reviewing && session?.queue?.length && currentRecord && currentEntry ? (
        waitMilliseconds > 0 ? (
          <ReviewWait
            milliseconds={waitMilliseconds}
            locale={locale}
            messages={messages}
            onPause={handlePause}
          />
        ) : <ReviewSession
          key={`${currentCardId}:${session.reviewCount}`}
          session={session}
          queueItem={currentQueueItem}
          entry={currentEntry}
          record={currentRecord}
          locale={locale}
          messages={messages}
          submitting={isSubmitting}
          onReveal={handleReveal}
          onRating={handleRating}
          onPause={handlePause}
        />
      ) : complete ? (
        <CompletionView
          summary={complete}
          messages={messages}
          onReturn={homeLink('#results-heading')}
        />
      ) : (
        <>
          <div className="review-heading">
            <p className="label">{messages.reviewEyebrow}</p>
            <h1>{messages.reviewTitle}</h1>
            <p>{messages.reviewDescription}</p>
          </div>

          <div className="review-stats" aria-label={messages.reviewTitle}>
            <Stat label={messages.dueToday} value={counts.due} />
            <Stat label={messages.newCards} value={counts.newCards} />
            <Stat label={messages.totalSaved} value={counts.totalSaved} />
          </div>

          {session?.queue?.length ? (
            <div className="review-callout">
              <p>{messages.remainingCards(session.queue.length)}</p>
              <button type="button" className="review-primary-button" onClick={handleStartReview} disabled={isStarting}>
                <RotateCcw size={17} aria-hidden="true" />
                {isStarting ? messages.reviewLoading : messages.continueReview}
              </button>
            </div>
          ) : counts.due > 0 || (counts.newCards > 0 && dailyNewRemaining > 0) ? (
            <div className="review-callout">
              <p>{messages.dailyNewRemaining(dailyNewRemaining)}</p>
              <button type="button" className="review-primary-button" onClick={handleStartReview} disabled={isStarting}>
                <Clock3 size={17} aria-hidden="true" />
                {isStarting ? messages.reviewLoading : messages.startReview}
              </button>
            </div>
          ) : (
            <div className="review-callout review-callout--quiet" role="status">
              <Check size={21} aria-hidden="true" />
              <p>{counts.newCards > 0 ? messages.dailyLimitReached : messages.allCaughtUp}</p>
            </div>
          )}

          <section id="my-flashcards" className="flashcard-list-section">
            <div className="flashcard-list-heading">
              <div>
                <p className="label">{messages.myFlashcards}</p>
                <h2>{messages.myFlashcards}</h2>
              </div>
              <span className="flashcard-list-count">{savedCards.length}</span>
            </div>

            {savedCards.length ? (
              <div className="flashcard-saved-list" aria-label={savedTerms}>
                {savedCards.map((card) => {
                  const entry = entryById.get(card.id);
                  const content = entry.content.en.description || entry.content.zh.description;
                  return (
                    <article className="flashcard-saved-item" key={card.id}>
                      <div className="flashcard-saved-main">
                        <h3 lang="zh-CN">{card.term}</h3>
                        {content && <p>{content}</p>}
                        <span>{messages.savedAt} · {formatDate(card.savedAt, locale)}</span>
                      </div>
                      <button
                        type="button"
                        className="flashcard-remove-button"
                        aria-label={messages.removeFlashcardLabel(card.term)}
                        onClick={() => handleToggleSaved(entry)}
                      >
                        <Heart size={18} fill="currentColor" aria-hidden="true" />
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flashcard-empty">
                <Heart size={22} aria-hidden="true" />
                <h3>{messages.noFlashcards}</h3>
                <p>{messages.noFlashcardsHint}</p>
              </div>
            )}
          </section>

          <section className="review-save-guide" aria-labelledby="review-save-guide-title">
            <header className="review-save-guide__header">
              <div>
                <p className="label">{messages.saveGuideEyebrow}</p>
                <h2 id="review-save-guide-title">{messages.saveGuideTitle}</h2>
                <p>{messages.saveGuideIntro}</p>
              </div>
              <span className="review-save-guide__icon" aria-hidden="true"><Heart size={22} /></span>
            </header>
            <ol className="review-save-guide__steps">
              {messages.saveGuideSteps.map((step, index) => (
                <li key={step.title}>
                  <span className="review-save-guide__number">{String(index + 1).padStart(2, '0')}</span>
                  <div><h3>{step.title}</h3><p>{step.body}</p></div>
                </li>
              ))}
            </ol>
            <a className="review-save-guide__link" href={homeLink('#explore')}>
              {messages.saveGuideCta}<ArrowRight size={17} aria-hidden="true" />
            </a>
          </section>
        </>
      )}
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div className="review-stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ReviewWait({ milliseconds, locale, messages, onPause }) {
  return (
    <div className="review-wait" role="status" aria-live="polite">
      <div className="review-completion-icon"><Clock3 size={24} aria-hidden="true" /></div>
      <h1>{messages.reviewWait(formatCountdown(milliseconds, locale))}</h1>
      <p>{messages.reviewWaitHint}</p>
      <button type="button" className="review-secondary-button" onClick={onPause}>{messages.pauseReview}</button>
    </div>
  );
}

function ReviewSession({ session, queueItem, entry, record, locale, messages, submitting, onReveal, onRating, onPause }) {
  const [answerShown, setAnswerShown] = useState(false);
  const [intervals, setIntervals] = useState(null);
  const [pinyin, setPinyin] = useState('');
  const term = entry.editable.term;
  const currentIndex = session.completedIds.length + 1;
  const progress = Math.min(100, Math.round((session.completedIds.length / Math.max(1, session.totalCards)) * 100));
  const meaning = entry.content.en.description || entry.editable.english;
  const chineseExample = entry.content.zh.example;
  const englishExample = entry.content.en.example;

  useEffect(() => {
    let active = true;
    previewIntervals(record.fsrsCard)
      .then((result) => { if (active) setIntervals(result); })
      .catch(() => { if (active) setIntervals({}); });
    import('pinyin-pro').then(({ pinyin: toPinyin }) => {
      if (active && term) setPinyin(toPinyin(term));
    }).catch(() => {});
    return () => { active = false; };
  }, [record.fsrsCard, term]);

  function reveal() {
    if (answerShown) return;
    setAnswerShown(true);
    onReveal();
  }

  return (
    <div className="review-session" aria-live="polite">
      <div className="review-session-top">
        <a className="review-back-link" href="#my-flashcards" onClick={(event) => { event.preventDefault(); onPause(); }}>
          <ArrowLeft size={16} aria-hidden="true" /> {messages.pauseReview}
        </a>
        <span>{messages.reviewProgress(Math.min(currentIndex, session.totalCards), session.totalCards)}</span>
      </div>
      <div className="review-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax={session.totalCards} aria-valuenow={session.completedIds.length} aria-label={messages.reviewProgress(session.completedIds.length, session.totalCards)}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <p className="review-remaining">{messages.remainingCards(session.queue.length)}</p>

      <article className={`review-flashcard ${answerShown ? 'is-answer-shown' : ''}`}>
        <div className="review-card-face">
          <p className="label">{messages.idiomLabel}</p>
          <h1 lang="zh-CN">{term}</h1>
          <PronunciationButton entry={entry} messages={messages} onPlay={() => trackEvent('review_audio_play', { idiom_id: queueItem.id })} />
          {!answerShown && <p className="review-answer-hint">{messages.answerHint}</p>}
        </div>

        {answerShown && (
          <div className="review-answer-content">
            <IdiomArt term={term} className="mx-auto w-full max-w-56" />
            {pinyin && <p className="review-pinyin"><span>{messages.pinyinLabel}</span>{pinyin}</p>}
            {meaning && <Detail label={messages.englishExplanation} text={meaning} lang="en" />}
            {chineseExample && <Detail label={messages.chineseExample} text={chineseExample} lang="zh-CN" />}
            {englishExample && <Detail label={messages.englishExample} text={englishExample} lang="en" />}
            <div className="review-answer-audio">
              <PronunciationButton entry={entry} messages={messages} onPlay={() => trackEvent('review_audio_play', { idiom_id: queueItem.id })} />
            </div>
          </div>
        )}
      </article>

      {!answerShown ? (
        <button type="button" className="review-show-answer" onClick={reveal}>
          {messages.showAnswer}
        </button>
      ) : (
        <div className="review-rating-grid" aria-label={messages.ratingStats}>
          {ratingOptions.map((option) => {
            const interval = intervals?.[Rating[option.id]];
            return (
              <button
                type="button"
                key={option.id}
                className={`review-rating-button review-rating-button--${option.tone}`}
                onClick={() => onRating(option.id)}
                disabled={submitting || typeof interval !== 'number'}
                aria-label={`${messages[option.label]} · ${messages[option.description]}${typeof interval === 'number' ? ` · ${messages.nextReviewIn(formatInterval(interval, locale))}` : ''}`}
              >
                <strong>{messages[option.label]}</strong>
                <span>{messages[option.description]}</span>
                <small>{typeof interval === 'number' ? formatInterval(interval, locale) : '…'}</small>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Detail({ label, text, lang }) {
  return (
    <div className="review-answer-detail">
      <span>{label}</span>
      <p lang={lang}>{text}</p>
    </div>
  );
}

function CompletionView({ summary, messages, onReturn }) {
  const counts = summary.ratingCounts || {};
  const nextLabel = summary.nextDueAt
    ? messages.nextReviewIn(summary.nextInterval)
    : messages.allCaughtUp;
  return (
    <div className="review-completion">
      <div className="review-completion-icon"><Check size={26} aria-hidden="true" /></div>
      <p className="label">DAILY REVIEW</p>
      <h1>{messages.reviewCompleteTitle}</h1>
      <p className="review-completion-count">{messages.reviewCompleteCount(summary.todayCompleted || 0)}</p>
      <p className="review-completion-round">{messages.reviewRoundCount(summary.completedIds?.length || 0)}</p>
      <section className="review-completion-panel" aria-labelledby="review-rating-heading">
        <h2 id="review-rating-heading">{messages.ratingStats}</h2>
        <div className="review-completion-ratings">
          {ratingOptions.map((option) => (
            <div key={option.id}>
              <span>{messages[option.label]}</span>
              <strong>{counts[option.id] || 0}</strong>
            </div>
          ))}
        </div>
      </section>
      <p className="review-next-due"><Clock3 size={17} aria-hidden="true" /><span>{messages.nextReview}: {nextLabel}</span></p>
      <a className="review-primary-button" href={onReturn}>{messages.returnToList}</a>
    </div>
  );
}
