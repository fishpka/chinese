import { readFile } from 'node:fs/promises';
import { parseTeachingSource, parseTeachingRecords } from '../src/data/teachingParser.js';
import { wordPath, emotionPath } from '../src/lib/routes.js';
import { categoryGuides } from '../src/data/categoryGuides.js';
import { traditionalSpellings } from '../src/data/traditionalSpellings.js';
export const siteOrigin = 'https://fishpka.github.io';
export const siteUrl = `${siteOrigin}/chinese/`;
export const siteName = '中文語境';
export const homeTitle = `中文成語與詞語解釋、例句與用法｜${siteName}`;
export const homeDescription = '查詢中文成語、詞語與典故的意思、用法和原有例句，也能依情緒與文化主題找詞。詞條提供來源中已有的英文與法文解釋。';

function definitionExcerpt(definition, names) {
  const text = definition.replace(/\s+/gu, ' ').trim();
  const unquoted = text.replace(/^[「『“"‘']/u, '');
  const name = names.find((item) => unquoted.startsWith(item));
  const withoutLead = name ? unquoted.slice(name.length).replace(/^[」』”"’']?\s*/u, '') : '';
  const meaning = withoutLead.replace(/^(?:的)?(?:意思(?:是|為|为)?|意指|指的是)\s*[:：]?\s*/u, '');
  const excerpt = meaning && meaning !== withoutLead ? meaning : text;
  const limit = 88;
  if (excerpt.length <= limit) return excerpt;
  const opening = excerpt.slice(0, limit);
  const end = Math.max(opening.lastIndexOf('。'), opening.lastIndexOf('！'), opening.lastIndexOf('？'));
  if (end >= 20) return opening.slice(0, end + 1);
  const pause = Math.max(opening.lastIndexOf('，'), opening.lastIndexOf('；'));
  return (pause >= 35 ? opening.slice(0, pause) : opening).trimEnd() + '…';
}

export function wordMetadata(entry) {
  const traditional = traditionalSpellings[entry.term];
  const term = traditional || entry.term;
  const { description, example } = entry.providedContent.zh;
  const excerpt = definitionExcerpt(description, [entry.term, term]);
  return {
    title: `${term}的意思與${example ? '例句' : '用法'}｜${siteName}`,
    description: `「${term}」：${excerpt}`,
  };
}

export function categoryMetadata(category, total) {
  const guide = categoryGuides[category];
  return {
    title: `${guide?.heading || category}｜${siteName}`,
    description: guide?.description || `瀏覽「${category}」分類的 ${total} 個中文詞語與使用情境。`,
  };
}

export function breadcrumbSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, item], index) => ({
      '@type': 'ListItem', position: index + 1, name, item,
    })),
  };
}

export async function loadSeoData() {
  const source = await readFile(new URL('../src/data/Chinese-teaching.txt', import.meta.url), 'utf8');
  const records = parseTeachingRecords(source);
  const entries = parseTeachingSource(source);
  const legacyTerms = JSON.parse(await readFile(new URL('./legacy-word-routes.json', import.meta.url), 'utf8'));
  const emotions = [...new Set(entries.flatMap((entry) => [entry.category, ...entry.editable.emotions]))];
  const aliases = entries.flatMap((entry) => entry.aliases.map((term) => ({ term, entry })));
  const excluded = [...new Set(records.filter((entry) => !entry.indexable).map((entry) => entry.legacyTerm))]
    .filter((term) => !entries.some((entry) => entry.term === term || entry.aliases.includes(term)))
    .map((term) => ({ term, reason: records.find((entry) => entry.legacyTerm === term).exclusionReason,
      records: records.filter((entry) => entry.legacyTerm === term) }));
  return { entries, emotions, records, aliases, excluded, legacyTerms };
}
export function wordUrl(term) { return siteOrigin + wordPath(term); }
export function emotionUrl(emotion) { return siteOrigin + emotionPath(emotion); }
export function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
