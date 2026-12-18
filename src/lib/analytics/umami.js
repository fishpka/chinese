const WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID?.trim() || '955da1bd-cc90-4cee-88ee-1ac182d6cb42';
const SCRIPT_SRC = import.meta.env.VITE_UMAMI_SCRIPT_SRC?.trim() || 'https://cloud.umami.is/script.js';
const HOST_URL = import.meta.env.VITE_UMAMI_HOST_URL?.trim() || '';
let scriptLoadStarted = false;

function excluded() {
  if (import.meta.env.DEV || typeof window === 'undefined') return true;
  if (['localhost', '127.0.0.1', '[::1]'].includes(window.location?.hostname)) return true;
  try {
    return window.localStorage?.getItem('chinese:analytics:exclude') === '1';
  } catch {
    return false;
  }
}

export function ensureUmamiScript() {
  if (excluded()) return false;
  if (typeof document === 'undefined' || !WEBSITE_ID || !SCRIPT_SRC) return false;
  if (scriptLoadStarted || document.querySelector('script[data-website-id][data-umami-managed="true"]')) return true;

  const script = document.createElement('script');
  script.defer = true;
  script.async = true;
  script.src = SCRIPT_SRC;
  script.dataset.websiteId = WEBSITE_ID;
  script.dataset.umamiManaged = 'true';
  if (HOST_URL) script.dataset.hostUrl = HOST_URL;

  scriptLoadStarted = true;
  script.addEventListener('error', () => { scriptLoadStarted = false; script.remove(); });
  document.head.appendChild(script);
  return true;
}

function getUmami() {
  if (!ensureUmamiScript()) return undefined;
  return typeof window !== 'undefined' ? window.umami : undefined;
}

export function isUmamiReady() {
  return typeof getUmami()?.track === 'function';
}

export function trackEvent(name, data = {}) {
  const tracker = getUmami();
  if (typeof tracker?.track !== 'function') return false;

  try {
    tracker.track(name, data)?.catch?.(() => {});
    return true;
  } catch {
    return false;
  }
}
