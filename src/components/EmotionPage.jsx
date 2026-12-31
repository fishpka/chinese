import IdiomArt from './IdiomArt.jsx';
import { trackEvent } from '../lib/analytics/umami.js';
import { useArchiveLinks } from '../lib/archiveNavigation.js';
import { categoryGuides } from '../data/categoryGuides.js';
import ArchiveBreadcrumbs from './ArchiveBreadcrumbs.jsx';
import PronunciationButton from './PronunciationButton.jsx';

function uniqueByTerm(entries) {
  const seen = new Set();
  return entries.filter((entry) => {
    const term = entry.editable.term;
    if (seen.has(term)) return false;
    seen.add(term);
    return true;
  });
}

export default function EmotionPage({ category, entries, locale, messages }) {
  const { emotionLink, wordLink } = useArchiveLinks();
  const categoryEntries = uniqueByTerm(entries.filter((entry) => (
    entry.category === category || entry.editable.emotions.includes(category)
  )));
  const nearbyCategories = [...new Set(categoryEntries.flatMap((entry) => [entry.category, ...entry.editable.emotions]))]
    .filter((emotion) => emotion !== category)
    .slice(0, 12);

  const guide = locale === 'zh' ? categoryGuides[category] : null;

  return (
    <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
      <ArchiveBreadcrumbs current={category} messages={messages} />

      <section className="archive-card archive-card--accent mt-8 p-6 sm:p-8" data-category={category}>
        <p className="label">{messages.emotionPageLabel}</p>
        <h1 className="mt-4 text-5xl tracking-tight sm:text-6xl">{guide?.heading || category}</h1>
        {guide && <p className="mt-4 max-w-2xl leading-7">{guide.description}</p>}
        {guide?.usageTips?.length > 0 && (
          <section className="mt-7 max-w-3xl border-t border-line pt-5 dark:border-line-dark" aria-labelledby="category-usage-heading">
            <h2 id="category-usage-heading" className="text-base">{guide.usageHeading}</h2>
            <ul className="mt-3 grid gap-3 text-sm leading-7 text-muted dark:text-muted-dark sm:grid-cols-2">
              {guide.usageTips.map((tip) => <li key={tip}>{tip}</li>)}
            </ul>
          </section>
        )}
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted dark:text-muted-dark">
          {messages.emotionPageBody(categoryEntries.length)}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {nearbyCategories.map((emotion) => (
            <a
              key={emotion}
              className="emotion-tag bg-paper px-3 py-1.5 text-xs text-muted transition-colors hover:text-ink dark:bg-panel dark:text-muted-dark dark:hover:text-moon"
              href={emotionLink(emotion)}
              onClick={() => trackEvent('emotion_tag_click', {
                emotion,
                source: 'emotion_page',
                category,
              })}
            >
              {emotion}
            </a>
          ))}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="category-words-heading">
        <h2 id="category-words-heading" className="mb-5 text-xl">{category} — {messages.relatedWords}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categoryEntries.map((entry) => (
          <article key={entry.id} className="archive-card archive-card--accent archive-card--interactive relative p-5" data-category={entry.category}>
            <a className="block before:absolute before:inset-0 before:content-['']"
              href={wordLink(entry.editable.term)}
              onClick={() => trackEvent('emotion_word_click', {
                term: entry.editable.term,
                category,
              })}
            >
              <IdiomArt term={entry.term} className="float-right mb-3 ml-3 w-24" />
              <span className="block text-xl text-ink dark:text-moon">{entry.editable.term}</span>
              <span className="mt-3 block text-sm leading-7 text-muted dark:text-muted-dark">
                {entry.editable.scenario}
              </span>
              <span className="mt-4 flex flex-wrap gap-2">
                {entry.editable.emotions.slice(0, 3).map((emotion) => (
                  <span key={emotion} className="emotion-tag bg-canvas px-3 py-1.5 text-xs text-muted dark:bg-night dark:text-muted-dark">
                    {emotion}
                  </span>
                ))}
              </span>
            </a>
            {entry.category === '成语' && (
              <div className="relative mt-3 inline-block">
                <PronunciationButton entry={entry} messages={messages} />
              </div>
            )}
          </article>
        ))}
        </div>
      </section>
    </section>
  );
}
