import { unpackArchiveEntry } from './archivePayload.js';

let pendingArchive;

export function loadTeachingDatabase(archiveUrl) {
  pendingArchive ??= fetchTeachingDatabase(archiveUrl).catch((error) => {
    pendingArchive = undefined;
    throw error;
  });
  return pendingArchive;
}

async function fetchTeachingDatabase(archiveUrl) {
  if (archiveUrl) {
    const response = await fetch(archiveUrl);
    if (!response.ok) throw new Error(`Unable to load archive: ${response.status}`);
    const records = await response.json();
    const entries = records.map(unpackArchiveEntry);
    return { source: 'Chinese-teaching.txt', total: entries.length, entries };
  }

  if (import.meta.env.DEV) {
    const [{ default: sourceUrl }, { parseTeachingSource }] = await Promise.all([
      import('./Chinese-teaching.txt?url'),
      import('./teachingParser.js'),
    ]);
    const response = await fetch(sourceUrl);
    if (!response.ok) throw new Error(`Unable to load teaching source: ${response.status}`);
    const entries = parseTeachingSource(await response.text());
    return { source: 'Chinese-teaching.txt', total: entries.length, entries };
  }

  throw new Error('Archive URL is missing');
}
