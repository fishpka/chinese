import { searchEntries } from './lib/search.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { loadTeachingDatabase } from './data/teachingDatabase.js';
import { copy, searchPrompts } from './i18n.js';
import Header from './components/Header.jsx';
import Hero, { SearchMethod } from './components/Hero.jsx';
import CategoryLinks from './components/CategoryLinks.jsx';
import SearchPanel from './components/SearchPanel.jsx';
import ExpressionCard from './components/ExpressionCard.jsx';
import EmotionPage from './components/EmotionPage.jsx';
import Pagination from './components/Pagination.jsx';
import WordPage from './components/WordPage.jsx';
import useTheme from './hooks/useTheme.js';
import { trackEvent } from './lib/analytics/umami.js';
import { getMillisecondsUntilNextTaipeiMidnight, getTaipeiDateKey, selectDailyEntries } from './lib/dailyWord.js';
import { localeFromQuery, siteBase, unslugify } from './lib/routes.js';
import { ArchiveNavigation, archiveSearchParams } from './lib/archiveNavigation.js';

const pageSize = 24;
const autocompleteLimit = 8;
function getRoute(pathname) {
  const relativePath = pathname.replace(new RegExp(`^${siteBase}/?`), '').replace(/^\/|\/$/g, '');
  const [section, slug] = relativePath.split('/');

  if (section === 'word' && slug) return { type: 'word', value: unslugify(slug) };
  if (section === 'emotion' && slug) return { type: 'emotion', value: unslugify(slug) };
  return { type: 'home' };
}

function getNavigationState() {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const page = Number(params.get('p'));
  return {
    locale: localeFromQuery(params.get('lang')),
    query: params.get('q') || '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

function replaceNavigation(state) {
  const { pathname, hash } = window.location;
  const params = archiveSearchParams(state);
  window.history.replaceState(window.history.state, '', pathname + (params ? `?${params}` : '') + hash);
}

export default function App({ initialDatabase, initialPathname, initialLocale, archiveUrl } = {}) {
  const [navigation, setNavigation] = useState(() => ({
    ...getNavigationState(),
    ...(initialLocale ? { locale: initialLocale } : {}),
  }));
  const { query, locale, page: currentPage } = navigation;
  const restoredResultAnchor = useRef(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [pathname, setPathname] = useState(() => initialPathname || (typeof window === 'undefined' ? '/chinese/' : window.location.pathname));
  const [dailyWordKey, setDailyWordKey] = useState(() => getTaipeiDateKey());
  const [randomWordsRefreshIndex, setRandomWordsRefreshIndex] = useState(0);
  const [database, setDatabase] = useState(() => initialDatabase ? { loading: false, ...initialDatabase } : { source: 'Chinese-teaching.txt', total: 0, entries: [], loading: true });
  const { theme, toggleTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const messages = copy[locale];
  const route = useMemo(() => getRoute(pathname), [pathname]);
  const results = useMemo(
    () => {
      if (route.type !== 'home') return [];
      if (database.loading || database.error) return query.trim() ? [] : database.entries;
      return searchEntries(database.entries, query);
    },
    [database.entries, database.error, database.loading, query, route.type],
  );
  const dailyRandomWords = useMemo(() => {
    if (route.type !== 'home' || database.loading || database.error) return [];
    const seen = new Set();
    const uniqueWords = selectDailyEntries(
      database.entries,
      20,
      new Date(`${dailyWordKey}T00:00:00+08:00`),
      randomWordsRefreshIndex,
    ).reduce((words, entry) => {
      const term = entry.editable.term.trim();
      if (!term || seen.has(term)) return words;
      seen.add(term);
      words.push({
        query: term,
        zh: term,
        en: entry.editable.english || entry.content.en.description || entry.category,
        fr: entry.editable.french || entry.content.fr.description || entry.category,
      });
      return words;
    }, []);
    return uniqueWords.slice(0, 5);
  }, [database.entries, database.error, database.loading, dailyWordKey, randomWordsRefreshIndex, route.type]);
  const autocompleteSuggestions = query.trim() ? results.slice(0, autocompleteLimit).map((entry) => ({
    id: entry.id,
    term: entry.editable.term,
    category: entry.category,
    emotions: entry.editable.emotions,
  })) : [];
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const visiblePage = Math.min(currentPage, totalPages);
  const pageResults = results.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);

  const transition = reduceMotion ? { duration: 0 } : { duration: 0.42, ease: [0.16, 1, 0.3, 1] };
  const routedEntry = useMemo(() => (
    route.type === 'word'
      ? database.entries.find((entry) => entry.editable.term === route.value || entry.term === route.value || entry.aliases?.includes(route.value))
      : null
  ), [database.entries, route]);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-Hant' : locale;
  }, [locale]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDailyWordKey(getTaipeiDateKey());
    }, getMillisecondsUntilNextTaipeiMidnight());

    return () => window.clearTimeout(timer);
  }, [dailyWordKey]);

  useEffect(() => {
    const handleLocationChange = () => {
      setPathname(window.location.pathname);
      setNavigation(getNavigationState());
    };
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  useEffect(() => {
    if (initialDatabase && !initialDatabase.loading) return undefined;
    let active = true;

    loadTeachingDatabase(archiveUrl)
      .then((loadedDatabase) => {
        if (active) {
          setDatabase({
            ...loadedDatabase,
            loading: false,
          });
        }
      })
      .catch(() => {
        if (active) setDatabase((value) => ({ ...value, loading: false, error: true }));
      });

    return () => {
      active = false;
    };
  }, [archiveUrl, initialDatabase, loadAttempt]);

  useEffect(() => {
    const normalizedQuery = query.trim();
    if (route.type !== 'home' || !normalizedQuery || database.loading || database.error) return undefined;

    const timeoutId = window.setTimeout(() => {
      trackEvent('search_performed', {
        query: normalizedQuery,
        length: normalizedQuery.length,
        resultCount: results.length,
      });
    }, 900);

    return () => window.clearTimeout(timeoutId);
  }, [database.error, database.loading, query, results.length, route.type]);

  useEffect(() => {
    if (route.type === 'home' && !database.loading && !restoredResultAnchor.current
      && window.location.hash === '#results-heading') {
      restoredResultAnchor.current = true;
      document.getElementById('results-heading')?.scrollIntoView({ block: 'start' });
    }
  }, [database.loading, route.type]);

  function showResults() {
    window.requestAnimationFrame(() => {
      const heading = document.getElementById('results-heading');
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'start' });
    });
  }

  function handlePageChange(page) {
    trackEvent('pagination_change', {
      from: visiblePage,
      to: page,
      totalPages,
      query: query.trim() || '(empty)',
    });
    updateNavigation({ ...navigation, page });
    window.requestAnimationFrame(() => {
      document.getElementById('results-heading')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function updateNavigation(next) {
    replaceNavigation(next);
    setNavigation(next);
  }

  function handleQueryChange(value) {
    updateNavigation({ ...navigation, query: value, page: 1 });
  }

  function handleLocaleChange(nextLocale) {
    trackEvent('locale_change', {
      from: locale,
      to: nextLocale,
    });
    updateNavigation({ ...navigation, locale: nextLocale });
  }

  function handleThemeToggle() {
    trackEvent('theme_toggle', {
      from: theme,
      to: theme === 'dark' ? 'light' : 'dark',
    });
    toggleTheme();
  }

  function handleRefreshPopularWords() {
    trackEvent('popular_words_refresh', {
      dateKey: dailyWordKey,
      refreshIndex: randomWordsRefreshIndex + 1,
    });
    setRandomWordsRefreshIndex((index) => index + 1);
  }

  return (
    <ArchiveNavigation.Provider value={navigation}>
    <div className="min-h-screen bg-canvas text-ink transition-colors duration-500 dark:bg-night dark:text-moon">
      <Header
        locale={locale}
        messages={messages}
        theme={theme}
        onLocaleChange={handleLocaleChange}
        onThemeToggle={handleThemeToggle}
      />
      <main id="main-content">
        {route.type === 'word' && routedEntry ? (
          <WordPage entry={routedEntry} entries={database.entries} locale={locale} messages={messages} connections={database.connections} />
        ) : route.type === 'emotion' ? (
          <EmotionPage category={route.value} entries={database.entries} locale={locale} messages={messages} />
        ) : (
          <>
            <Hero messages={messages} />

            <motion.section
              id="explore"
              className="mx-auto max-w-7xl px-5 pb-20 sm:px-8 lg:px-12 lg:pb-28"
              initial={false}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={transition}
            >
              <SearchPanel
                locale={locale}
                messages={messages}
                query={query}
                resultCount={database.loading ? null : results.length}
                suggestions={searchPrompts}
                autocompleteSuggestions={autocompleteSuggestions}
                popularWords={database.loading || database.error ? [] : dailyRandomWords}
                onRefreshPopularWords={handleRefreshPopularWords}
                onQueryChange={handleQueryChange}
                onShowResults={showResults}
              />
              {!query.trim() ? <CategoryLinks entries={database.entries} locale={locale} /> : null}

              <div id="results-heading" tabIndex={-1} className="scroll-mt-28 mt-12 flex items-end justify-between border-b border-line pb-5 dark:border-line-dark">
                <div>
                  <p className="label">{messages.entries}</p>
                  <h2 className="mt-3 text-2xl font-medium tracking-tight sm:text-3xl">
                    {messages.results(query)}
                  </h2>
                </div>
                <span className="hidden text-sm tracking-[0.16em] text-muted dark:text-muted-dark sm:block">
                  {messages.count(results.length)}
                </span>
              </div>

              <motion.div layout className="mt-8 grid gap-5 lg:grid-cols-2">
                <AnimatePresence mode="popLayout">
                  {pageResults.map((entry, index) => (
                    <ExpressionCard
                      key={entry.id}
                      entry={entry}
                      locale={locale}
                      messages={messages}
                      index={index}
                      reduceMotion={reduceMotion}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>

              {database.loading && (
                <p className="mt-12 text-center text-sm tracking-[0.2em] text-muted dark:text-muted-dark">
                  {messages.loading}
                </p>
              )}

              {database.error && (
                <div className="mt-6" role="status">
                  <p>{messages.archiveError}</p>
                  <button type="button" className="underline" onClick={() => {
                    setDatabase((value) => ({ ...value, loading: true, error: false }));
                    setLoadAttempt((attempt) => attempt + 1);
                  }}>{messages.retry}</button>
                </div>
              )}

              {!database.loading && !database.error && results.length > pageSize && (
                <>
                  <p className="mt-9 text-center text-sm tracking-[0.12em] text-muted dark:text-muted-dark">
                    {messages.showing((visiblePage - 1) * pageSize + 1, Math.min(visiblePage * pageSize, results.length), results.length)}
                  </p>
                  <Pagination
                    key={`${visiblePage}-${totalPages}`}
                    currentPage={visiblePage}
                    totalPages={totalPages}
                    messages={messages}
                    onPageChange={handlePageChange}
                  />
                </>
              )}

              <AnimatePresence>
                {!database.loading && !database.error && !results.length && (
                  <motion.div
                    className="mt-8 border border-line bg-paper px-7 py-16 text-center dark:border-line-dark dark:bg-panel"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                  >
                    <p className="text-xl font-medium">{messages.emptyTitle}</p>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted dark:text-muted-dark">
                      {messages.emptyBody}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
              <SearchMethod messages={messages} />
            </motion.section>
          </>
        )}
      </main>

      <footer className="border-t border-line px-5 py-8 text-sm text-muted dark:border-line-dark dark:text-muted-dark sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 sm:flex-row">
          <p className="tracking-[0.22em]">{messages.archive}</p>
          <p>{messages.source}: {database.source} / {database.total} {messages.matches}</p>
          <p>{messages.footer}</p>
        </div>
      </footer>
    </div>
    </ArchiveNavigation.Provider>
  );
}
