import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';
import { unpackArchiveEntry } from './data/archivePayload.js';
import { ensureUmamiScript } from './lib/analytics/umami.js';

ensureUmamiScript();

if (document.documentElement.dataset.pageType !== 'excluded') {
  const root = document.getElementById('root');
  const payload = document.getElementById('archive-bootstrap');

  try {
    const seed = payload ? JSON.parse(payload.textContent) : null;
    const initialDatabase = seed ? {
      source: 'Chinese-teaching.txt',
      total: seed.total,
      entries: seed.records.map(unpackArchiveEntry),
      connections: seed.connections,
      loading: Boolean(seed.archiveUrl),
    } : undefined;
    createRoot(root).render(
      <StrictMode><App initialDatabase={initialDatabase} archiveUrl={seed?.archiveUrl} /></StrictMode>,
    );
  } catch (error) {
    // Keep the prerender readable if a deployment supplies invalid bootstrap data.
    if (!root.hasChildNodes()) throw error;
  }
}
