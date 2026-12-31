import IdiomArt from './IdiomArt.jsx';
import { Network, Share2, Tags } from 'lucide-react';
import { useState } from 'react';
import { trackEvent } from '../lib/analytics/umami.js';
import { useArchiveLinks } from '../lib/archiveNavigation.js';
import { getWordConnections } from '../lib/relatedEntries.js';
import { firstMeetingTerms } from '../data/wordComparisons.js';
import ArchiveBreadcrumbs from './ArchiveBreadcrumbs.jsx';
import PronunciationButton from './PronunciationButton.jsx';

export default function WordPage({ entry, entries, locale, messages, connections }) {
  const { emotionLink, wordLink } = useArchiveLinks();
  const selected = entry.content[locale] || entry.content.zh;
  const example = selected.example || entry.content.zh.example;
  const { related, sameEmotion, compared } = connections || getWordConnections(entry, entries);
  const usage = entry.editable.scenario;
  const [shareStatus, setShareStatus] = useState('');

  async function shareWord() {
    const url = window.location.href;
    const shareData = {
      title: `${entry.editable.term}｜${messages.archive}`,
      text: selected.description,
      url,
    };

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        trackEvent('word_share', { method: 'native', category: entry.category, locale });
        setShareStatus('');
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      trackEvent('word_share', { method: 'copy', category: entry.category, locale });
      setShareStatus(messages.shareCopied);
    } catch {
      setShareStatus(messages.shareUnavailable);
    }
  }

  return (
    <article className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
      <ArchiveBreadcrumbs current={entry.term} category={entry.category} messages={messages} />

      <section data-category={entry.category} className="archive-card archive-card--accent mt-8 p-6 sm:p-8 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12">
        <div>
          <p className="label">{messages.wordPageLabel}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <h1 className="text-5xl tracking-tight sm:text-6xl">{entry.editable.term}</h1>
            <PronunciationButton key={entry.id} entry={entry} messages={messages} />
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper px-3 text-sm text-ink transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-line-dark dark:bg-panel dark:text-moon dark:hover:border-accent-soft dark:focus-visible:outline-accent-soft"
              onClick={shareWord}
            >
              <Share2 size={16} aria-hidden="true" />
              {messages.shareWord}
            </button>
          </div>
          <p className="mt-2 min-h-5 text-xs text-muted dark:text-muted-dark" role="status" aria-live="polite">{shareStatus}</p>
          <IdiomArt term={entry.term} detail className="mx-auto mt-2 w-full max-w-sm lg:mx-0" />
          <div className="mt-5 flex flex-wrap gap-2">
            {[...new Set([entry.category, ...entry.editable.emotions])].map((emotion) => (
              <a
                key={emotion}
                className="emotion-tag bg-paper px-3 py-1.5 text-xs text-muted transition-colors hover:text-ink dark:bg-panel dark:text-muted-dark dark:hover:text-moon"
                href={emotionLink(emotion)}
                onClick={() => trackEvent('emotion_tag_click', {
                  emotion,
                  source: 'word_page',
                  term: entry.editable.term,
                })}
              >
                {emotion}
              </a>
            ))}
          </div>
        </div>
        <div className="mt-8 space-y-6 text-sm leading-7 lg:mt-0">
          <Detail label={messages.description} text={selected.description} />
          {usage !== selected.description && <Detail label={messages.scenario} text={usage} />}
          {example && <Detail label={messages.example} text={example} emphasized />}
          {locale !== 'en' && <Detail label={messages.english} text={entry.editable.english} />}
          {locale !== 'fr' && <Detail label={messages.french} text={entry.editable.french} />}
        </div>
      </section>

      {compared.length > 1 && (
        <section className="mt-10" aria-labelledby="word-comparison-heading">
          <h2 id="word-comparison-heading" className="text-xl">{messages.compareUsage}</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            {compared.map((comparison) => (
              <div key={comparison.term} className={`archive-card p-4 ${comparison.term === entry.term ? 'archive-card--accent' : ''}`} data-category={entry.category}>
                <dt lang="zh">
                  {comparison.term === entry.term ? comparison.term : <a className="underline" href={wordLink(comparison.term)}>{comparison.term}</a>}
                </dt>
                <dd className="mt-2 text-sm leading-7 text-muted dark:text-muted-dark">{firstMeetingTerms[comparison.term][locale]}</dd>
                {comparison.category === '成语' && (
                  <dd className="mt-3"><PronunciationButton entry={comparison} messages={messages} /></dd>
                )}
              </div>
            ))}
          </dl>
        </section>
      )}
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <LinkSection icon={<Network size={17} />} title={messages.relatedWords} entries={related} source="related_words" messages={messages} />
        {sameEmotion.length > 0 && (
          <LinkSection icon={<Tags size={17} />} title={messages.sameEmotionWords} entries={sameEmotion} source="same_emotion_words" messages={messages} />
        )}
      </div>
    </article>
  );
}

function Detail({ label, text, emphasized = false }) {
  return (
    <div className={emphasized ? 'card-example grid gap-2' : 'grid gap-2 sm:grid-cols-[6rem_minmax(0,1fr)]'}>
      <h2 className="label">{label}</h2>
      <p className={emphasized ? 'text-ink dark:text-moon' : 'text-muted dark:text-muted-dark'}>{text}</p>
    </div>
  );
}

function LinkSection({ icon, title, entries, source, messages }) {
  const { wordLink } = useArchiveLinks();
  return (
    <section className="archive-card p-5">
      <h2 className="flex items-center gap-2 text-base">
        {icon}
        {title}
      </h2>
      <div className="mt-5 grid gap-2">
        {entries.length ? entries.map((entry) => (
          <div key={entry.id} className="relative flex flex-wrap items-center justify-between gap-2 border border-line bg-canvas px-4 py-3 transition-colors hover:border-accent dark:border-line-dark dark:bg-night dark:hover:border-accent-soft">
            <a
              className="before:absolute before:inset-0 before:content-['']"
              href={wordLink(entry.editable.term)}
              onClick={() => trackEvent('word_recommendation_click', {
                term: entry.editable.term,
                source,
              })}
            >
              <span className="block text-sm text-ink dark:text-moon">{entry.editable.term}</span>
              <span className="mt-1 block text-xs text-muted dark:text-muted-dark">{entry.editable.emotions.join('、')}</span>
            </a>
            {entry.category === '成语' && (
              <div className="relative"><PronunciationButton entry={entry} messages={messages} /></div>
            )}
          </div>
        )) : (
          <p className="text-sm leading-7 text-muted dark:text-muted-dark">{messages.noRelatedWords}</p>
        )}
      </div>
    </section>
  );
}
