import { createContext, useContext } from 'react';
import { emotionPath, homePath, localeQueryValue, siteBase, reviewPath, wordPath } from './routes.js';

export function archiveSearchParams({ locale, query, page }) {
  const params = new URLSearchParams();
  if (locale !== 'zh') params.set('lang', localeQueryValue(locale));
  if (query?.trim()) params.set('q', query);
  if (page > 1) params.set('p', String(page));
  return params.toString();
}

export const ArchiveNavigation = createContext({ locale: 'zh', query: '', page: 1 });

export function useArchiveLinks() {
  const navigation = useContext(ArchiveNavigation);
  const state = archiveSearchParams(navigation);
  const withState = (pathname) => state ? `${pathname}?${state}` : pathname;
  return {
    homeLink: (hash = '') => withState(homePath()) + hash,
    fortuneLink: () => withState(siteBase + "/fortune/"),
    reviewLink: () => withState(reviewPath()),
    resultsLink: () => withState(homePath()) + (navigation.query || navigation.page > 1 ? '#results-heading' : ''),
    wordLink: (term) => withState(wordPath(term)),
    emotionLink: (category) => withState(emotionPath(category)),
  };
}
