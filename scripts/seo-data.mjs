import { readFile } from 'node:fs/promises';
import { parseTeachingSource, parseTeachingRecords } from '../src/data/teachingParser.js';
import { wordPath, emotionPath } from '../src/lib/routes.js';
import { categoryGuides } from '../src/data/categoryGuides.js';
export const siteOrigin = 'https://fishpka.github.io';
export const siteUrl = `${siteOrigin}/chinese/`;
export const siteName = '中文语境';
export const homeTitle = `中文成语与词语解释、例句与用法｜${siteName}`;
export const homeDescription = '查询中文成语、词语与典故的意思、用法和原有例句，也能依情绪与文化主题找词。词条提供来源中已有的英文与法文解释。';

function definitionExcerpt(definition, names) {
  const text = definition.replace(/\s+/gu, ' ').trim();
  const stripOpeningQuote = (value) => value.replace(/^[「『“"‘'《〈]/u, '');
  let remainder = text;
  // Some source entries repeat the headword before the explanation.
  for (let repeat = 0; repeat < 2; repeat++) {
    const unquoted = stripOpeningQuote(remainder);
    const name = names.find((item) => unquoted.startsWith(item));
    if (!name) break;
    remainder = unquoted.slice(name.length).replace(/^[」』”"’'》〉]?\s*[:：]?\s*/u, '');
  }
  const meaning = remainder === text ? text : remainder.replace(/^(?:的)?(?:意思(?:是|为|为)?|意指|指的是|形容|是指|指)\s*[:：]?\s*/u, '');
  const excerpt = meaning.length >= 12 ? meaning : text;
  const limit = 88;
  if (excerpt.length <= limit) return excerpt;
  const opening = excerpt.slice(0, limit);
  const end = Math.max(opening.lastIndexOf('。'), opening.lastIndexOf('！'), opening.lastIndexOf('？'));
  if (end >= 20) return opening.slice(0, end + 1);
  const pause = Math.max(opening.lastIndexOf('，'), opening.lastIndexOf('；'));
  return (pause >= 35 ? opening.slice(0, pause) : opening).trimEnd() + '…';
}

export function wordMetadata(entry) {
  const term = entry.term;
  const { description, example } = entry.providedContent.zh;
  const excerpt = definitionExcerpt(description, [entry.term, term]);
  return {
    title: `${term}的意思与${example ? '例句' : '用法'}｜${entry.category}・${siteName}`,
    description: `「${term}」：${excerpt}`,
  };
}

export function categoryMetadata(category, total) {
  const guide = categoryGuides[category];
  return {
    title: `${guide?.heading || category}｜${siteName}`,
    description: guide
      ? `${guide.description}本分类收录 ${total} 则词条。`
      : `浏览「${category}」分类的 ${total} 个中文词语与使用情境。`,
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
