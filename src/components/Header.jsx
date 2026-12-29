import { locales } from '../i18n.js';
import { trackEvent } from '../lib/analytics/umami.js';
import { useArchiveLinks } from '../lib/archiveNavigation.js';
import ThemeToggle from './ThemeToggle.jsx';

export default function Header({ locale, messages, theme, onLocaleChange, onThemeToggle }) {
  const { homeLink, reviewLink, fortuneLink } = useArchiveLinks();
  return (
    <header
      className="site-header sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-xl dark:border-line-dark dark:bg-night/88"
    >
      <div className="mx-auto flex h-17 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
        <a
          className="flex items-center gap-3"
          href={homeLink()}
          aria-label={messages.brandSubtitle}
          onClick={() => trackEvent('nav_home_click', { location: 'header_brand' })}
        >
          <img
            src={`${import.meta.env.BASE_URL}brand-logo.jpg`}
            alt=""
            width="36"
            height="36"
            className="size-9 shrink-0 rounded-lg"
          />
          <span>
            <span className="block text-base tracking-[0.3em]">语境</span>
            <span className="hidden text-[10px] tracking-[0.34em] text-muted dark:text-muted-dark sm:block">
              {messages.brandSubtitle}
            </span>
          </span>
        </a>

        <div className="flex items-center gap-6">
          <nav className="hidden items-center gap-4 text-sm text-muted dark:text-muted-dark lg:flex" aria-label="主要导览">
            <a
              className="ink-link transition-colors hover:text-ink dark:hover:text-moon"
              href={homeLink('#explore')}
              onClick={() => trackEvent('nav_anchor_click', { target: 'explore', location: 'main', link_type: 'anchor', anchor_id: 'explore' })}
            >
              {messages.navExplore}
            </a>
            <a
              className="ink-link transition-colors hover:text-ink dark:hover:text-moon"
              href={homeLink('#method')}
              onClick={() => trackEvent('nav_anchor_click', { target: 'method', location: 'main', link_type: 'anchor', anchor_id: 'method' })}
            >
              {messages.navAbout}
            </a>
            <a
              className="ink-link transition-colors hover:text-ink dark:hover:text-moon"
              href={reviewLink()}
              onClick={() => trackEvent('nav_anchor_click', { target: 'daily_review', location: 'main', link_type: 'route' })}
            >
              {messages.navDailyReview}
            </a>
            <a className="text-accent dark:text-accent-soft" href={fortuneLink()}>{messages.navFortune}</a>
          </nav>
          <div className="locale-switcher hidden items-center border border-line dark:border-line-dark sm:flex" aria-label="Language">
            {locales.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`px-3 py-2 text-xs transition-colors ${
                  locale === option.id
                    ? 'bg-ink text-canvas dark:bg-moon dark:text-night'
                    : 'text-muted hover:text-ink dark:text-muted-dark dark:hover:text-moon'
                }`}
                aria-pressed={locale === option.id}
                onClick={() => onLocaleChange(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <ThemeToggle theme={theme} messages={messages} onToggle={onThemeToggle} />
        </div>
      </div>
      <div className="flex items-center justify-center flex-wrap gap-1 border-t border-line px-2 py-1.5 dark:border-line-dark lg:hidden">
        <a
          className="inline-flex min-h-11 items-center px-2 text-xs text-accent dark:text-accent-soft"
          href={reviewLink()}
          onClick={() => trackEvent('nav_anchor_click', { target: 'daily_review', location: 'compact', link_type: 'route' })}
        >
          {messages.navDailyReview}
        </a>
        <a className="inline-flex min-h-11 items-center px-1 text-xs text-accent dark:text-accent-soft" href={fortuneLink()}>{messages.navFortune}</a>
        <div className="flex items-center gap-0.5 sm:hidden" aria-label="Language">
          {locales.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`min-h-11 min-w-11 px-2 text-xs ${
                locale === option.id ? 'text-accent dark:text-accent-soft' : 'text-muted dark:text-muted-dark'
              }`}
              aria-pressed={locale === option.id}
              onClick={() => onLocaleChange(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
