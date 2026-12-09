import { motion } from 'framer-motion';
import { ExternalLink } from 'lucide-react';
import { trackEvent } from '../lib/analytics/umami.js';
import { useArchiveLinks } from '../lib/archiveNavigation.js';
import PronunciationButton from './PronunciationButton.jsx';

const categoryNames = {
  zh: { 成語: '成語', 典故: '典故', 文化詞彙: '文化詞彙' },
  en: { 成語: 'Idiom', 典故: 'Allusion', 文化詞彙: 'Cultural term' },
  fr: { 成語: 'Expression', 典故: 'Allusion', 文化詞彙: 'Terme culturel' },
};

export default function ExpressionCard({ entry, locale, messages, index, reduceMotion }) {
  const selected = entry.content[locale];
  const example = selected.example || entry.content.zh.example;

  return (
    <motion.article
      data-category={entry.category}
      className="archive-card archive-card--accent archive-card--interactive p-5 sm:p-7"
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={{ duration: reduceMotion ? 0 : 0.38, delay: reduceMotion ? 0 : index * 0.035, ease: [0.16, 1, 0.3, 1] }}
    >
      <ReadCard
        entry={entry}
        example={example}
        locale={locale}
        messages={messages}
        reduceMotion={reduceMotion}
      />
    </motion.article>
  );
}

function ReadCard({ entry, example, locale, messages, reduceMotion }) {
  const { emotionLink, wordLink } = useArchiveLinks();
  const emotions = entry.editable.emotions.filter((emotion) => emotion !== entry.category);
  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.2 }}
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <a
            className="card-category order-first sm:order-last hover:underline"
            href={emotionLink(entry.category)}
            onClick={() => trackEvent('emotion_tag_click', {
              emotion: entry.category,
              source: 'word_card',
              term: entry.editable.term,
            })}
          >
            {categoryNames[locale][entry.category]}
          </a>
          <div className="flex basis-full flex-wrap items-center gap-3 sm:basis-auto">
            <h3 className="text-3xl font-bold tracking-tight sm:text-4xl">
              <a
                className="transition-colors hover:text-accent dark:hover:text-accent-soft"
                href={wordLink(entry.editable.term)}
                onClick={() => trackEvent('word_card_title_click', {
                  term: entry.editable.term,
                  category: entry.category,
                })}
              >
                {entry.editable.term}
              </a>
            </h3>
            <PronunciationButton key={entry.id} entry={entry} messages={messages} />
          </div>
        </div>
      </div>

      {emotions.length > 0 && <div className="mt-4 flex flex-wrap gap-2">
        {emotions.map((emotion) => (
          <a
            key={emotion}
            className="emotion-tag bg-canvas px-3 py-1.5 text-xs text-muted transition-colors hover:text-ink dark:bg-night dark:text-muted-dark dark:hover:text-moon"
            href={emotionLink(emotion)}
            onClick={() => trackEvent('emotion_tag_click', {
              emotion,
              source: 'word_card',
              term: entry.editable.term,
            })}
          >
            {emotion}
          </a>
        ))}
      </div>}

      <a
        className="mt-5 inline-flex items-center gap-2 text-xs tracking-[0.12em] text-accent transition-colors hover:text-ink dark:text-accent-soft dark:hover:text-moon"
        href={wordLink(entry.editable.term)}
        onClick={() => trackEvent('word_card_open_click', {
          term: entry.editable.term,
          category: entry.category,
        })}
      >
        {messages.openWordPage}
        <ExternalLink size={13} />
      </a>

      <dl className="mt-7 space-y-5 text-sm">
        <Detail label={messages.scenario} text={entry.editable.scenario || messages.fallback} />
        {example && <Detail label={messages.example} text={example} emphasized />}
      </dl>
      <div className="mt-5 grid gap-2">
        {entry.editable.english && (
          <details className="card-translation">
            <summary>{messages.english}</summary>
            <p lang="en">{entry.editable.english}</p>
          </details>
        )}
        {entry.editable.french && (
          <details className="card-translation">
            <summary>{messages.french}</summary>
            <p lang="fr">{entry.editable.french}</p>
          </details>
        )}
      </div>
    </motion.div>
  );
}

function Detail({ label, text, emphasized = false }) {
  return (
    <div className={emphasized ? 'card-example grid gap-2' : 'grid gap-2 sm:grid-cols-[5.5rem_minmax(0,1fr)]'}>
      <dt className="text-xs tracking-[0.14em] text-muted dark:text-muted-dark">{label}</dt>
      <dd className={`${emphasized ? 'text-ink dark:text-moon' : 'text-muted dark:text-muted-dark'} leading-7`}>
        {text}
      </dd>
    </div>
  );
}
