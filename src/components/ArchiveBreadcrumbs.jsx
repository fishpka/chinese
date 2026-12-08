import { trackEvent } from '../lib/analytics/umami.js';
import { useArchiveLinks } from '../lib/archiveNavigation.js';

export default function ArchiveBreadcrumbs({ current, category, messages }) {
  const { resultsLink, emotionLink } = useArchiveLinks();
  return (
    <nav aria-label={messages.breadcrumbs} className="text-sm text-muted dark:text-muted-dark">
      <ol className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <li>
          <a
            className="underline underline-offset-4"
            href={resultsLink()}
            onClick={() => trackEvent(category ? 'word_page_back_click' : 'emotion_page_back_click',
              category ? { term: current } : { category: current })}
          >
            中文語境
          </a>
        </li>
        {category && (
          <li>
            <span aria-hidden="true" className="mr-2">/</span>
            <a className="underline underline-offset-4" href={emotionLink(category)}>{category}</a>
          </li>
        )}
        <li aria-current="page"><span aria-hidden="true" className="mr-2">/</span>{current}</li>
      </ol>
    </nav>
  );
}
