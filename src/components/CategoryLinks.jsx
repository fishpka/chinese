import { useArchiveLinks } from '../lib/archiveNavigation.js';
import { categoryGuides } from '../data/categoryGuides.js';
import { trackEvent } from '../lib/analytics/umami.js';

const headings = {
  zh: '依成语、文化与情绪分类探索',
  en: 'Explore idioms, culture and emotions',
  fr: 'Explorer les expressions, la culture et les émotions',
};

export default function CategoryLinks({ entries, locale }) {
  const { emotionLink } = useArchiveLinks();
  const categories = [...new Set(entries.flatMap((entry) => [entry.category, ...entry.editable.emotions]))];
  if (!categories.length) return null;
  const entriesByCategory = new Map(categories.map((category) => [
    category,
    new Set(entries
      .filter((entry) => entry.category === category || entry.editable.emotions.includes(category))
      .map((entry) => entry.editable.term)).size,
  ]));

  return (
    <section className="mt-8" aria-labelledby="categories-heading">
      <h2 id="categories-heading" className="text-xl font-medium">{headings[locale] || headings.zh}</h2>
      <nav className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-labelledby="categories-heading">
        {categories.map((category) => (
          <a
            key={category}
            href={emotionLink(category)}
            className="group block border border-line bg-paper p-4 transition-colors hover:border-accent dark:border-line-dark dark:bg-panel dark:hover:border-accent-soft"
            onClick={() => trackEvent('topic_hub_click', { category, source: 'homepage' })}
          >
            <span className="block font-medium text-ink group-hover:text-accent dark:text-moon dark:group-hover:text-accent-soft">
              {locale === 'zh' ? categoryGuides[category]?.heading || category : category}
            </span>
            {locale === 'zh' && categoryGuides[category]?.description && (
              <span className="mt-2 block text-sm leading-6 text-muted dark:text-muted-dark">
                {categoryGuides[category].description}
              </span>
            )}
            <span className="mt-3 block text-xs text-muted dark:text-muted-dark">
              {locale === 'en'
                ? `${entriesByCategory.get(category)} entries`
                : locale === 'fr'
                  ? `${entriesByCategory.get(category)} entrées`
                  : `${entriesByCategory.get(category)} 个词条`}
            </span>
          </a>
        ))}
      </nav>
    </section>
  );
}
