import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { packArchiveEntry } from '../src/data/archivePayload.js';
import { getWordConnections } from '../src/lib/relatedEntries.js';
import { variantGroups } from '../src/data/entryPolicy.js';
import { legacyWordRouteTargets, legacyEmotionRouteTargets } from '../src/data/legacyRouteTargets.js';
import { createServer } from 'vite';
import { loadSeoData, siteUrl, siteName, homeTitle, homeDescription, wordMetadata, categoryMetadata, breadcrumbSchema, wordUrl, emotionUrl, escapeHtml as e } from './seo-data.mjs';
import { fortunes } from '../src/data/fortunes.js';
const dist = path.resolve('dist');
const { entries, emotions, aliases, excluded, legacyTerms } = await loadSeoData();
const packedArchive = JSON.stringify(entries.map((entry) => packArchiveEntry(entry, true)));
const archiveHash = createHash('sha256').update(packedArchive).digest('hex').slice(0, 12);
const archiveFile = `assets/archive-${archiveHash}.json`;
await writeFile(path.join(dist, archiveFile), packedArchive);

function bootstrap(records, options = {}) {
  return { total: entries.length, records: records.map((entry) => packArchiveEntry(entry)), ...options };
}

function wordBootstrap(entry) {
  const connections = Object.fromEntries(
    Object.entries(getWordConnections(entry, entries)).map(([key, items]) => [
      key,
      items.map(({ id, term, category, editable: { emotions } }) => ({ id, term, category, editable: { term, emotions } })),
    ]),
  );
  return bootstrap([entry], { connections });
}

const shell = await readFile(path.join(dist, 'index.html'), 'utf8');
// Reuse existing React components instead of maintaining a second, flashing text UI.
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { renderArchive } = await server.ssrLoadModule('/entry-server.jsx');
  function link(url, label) { return `<a href="${e(url)}">${e(label)}</a>`; }
  function renderPage({ title, description, url, content, schema, breadcrumbs, seed, pageType = 'canonical', noindex = false }) {
    let html = shell.replace(/<title>[^<]*<\/title>/, () => `<title>${e(title)}</title>`);
    for (const name of ['description', 'og:title', 'og:description', 'og:url', 'twitter:title', 'twitter:description']) {
      const value = name.endsWith('title') ? title : name === 'og:url' ? url || siteUrl : description;
      html = html.replace(new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*(")`), (_, before, after) => before + e(value) + after);
    }
    html = html.replace(/<link rel="canonical"[^>]*>/, () => url ? `<link rel="canonical" href="${e(url)}" />` : '');
    const structuredData = [schema, breadcrumbs].filter(Boolean).map((value) => {
      const json = JSON.stringify(value).replaceAll('<', '\\u003c');
      return `<script type="application/ld+json">${json}</script>`;
    }).join('\n    ');
    html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => structuredData);
    if (noindex) html = html.replace(/<meta name="robots" content="[^"]*"[^>]*>/, '<meta name="robots" content="noindex,follow">');
    html = html.replace('<html lang="zh-Hans">', `<html lang="zh-Hans" data-page-type="${pageType}">`);
    const data = seed ? JSON.stringify(seed).replaceAll('<', '\\u003c') : '';
    const bootstrapScript = data ? `<script id="archive-bootstrap" type="application/json">${data}</script>` : '';
    return html.replace('<div id="root"></div>', () => `<div id="root">${content}</div>${bootstrapScript}`).replace(/[ \t]+$/gm, '');
  }
  async function writePage(routeUrl, options) {
    const relative = decodeURIComponent(new URL(routeUrl).pathname.replace(/^\/chinese\//, ''));
    const directory = path.join(dist, relative);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'index.html'), renderPage(options));
  }
  const renderedWords = new Map();
  const completed = new Set();
  for (const entry of entries) {
    const url = wordUrl(entry.term);
    const content = renderArchive(entries, new URL(url).pathname);
    const variants = variantGroups.find(([canonical]) => canonical === entry.term)?.slice(1) || [];
    const alternateNames = [...new Set(variants)];
    const options = {
      ...wordMetadata(entry), url, content, seed: wordBootstrap(entry),
      schema: { '@context': 'https://schema.org', '@type': 'DefinedTerm', name: entry.term,
        '@id': `${url}#term`,
        ...(alternateNames.length ? { alternateName: alternateNames } : {}),
        description: entry.providedContent.zh.description, url,
        inDefinedTermSet: { '@type': 'DefinedTermSet', '@id': `${siteUrl}#glossary`, name: siteName, url: siteUrl } },
      breadcrumbs: breadcrumbSchema([[siteName, siteUrl], [entry.category, emotionUrl(entry.category)], [entry.term, url]]),
    };
    renderedWords.set(entry.term, options);
    await writePage(url, options);
    completed.add(entry.term);
  }
  for (const { term, entry } of aliases) {
    await writePage(wordUrl(term), { ...renderedWords.get(entry.term), pageType: 'alias' });
    completed.add(term);
  }
  for (const { term, reason, records } of excluded) {
    const preserved = records.map((record) => `<section><h2>原始资料（尚未列为教学词条）</h2><p>${e(record.baseSearchableText)}</p></section>`).join('');
    await writePage(wordUrl(term), { title: `${term}｜资料待整理 - 中文语境`, description: reason,
      url: null, schema: null, pageType: 'excluded', noindex: true,
      content: `<main class="mx-auto max-w-7xl px-5 py-10"><h1>资料待整理</h1><p>${e(reason)}</p><nav>${link(siteUrl, '返回词库')}</nav>${preserved}</main>` });
    completed.add(term);
  }
  // Protect all previously generated addresses, including future parser-policy changes.
  for (const term of legacyTerms) {
    if (completed.has(term)) continue;
    await writePage(wordUrl(term), { title: '资料待整理｜中文语境', description: '此资料尚待人工整理，请由词库寻找相关内容。',
      url: null, schema: null, pageType: 'excluded', noindex: true,
      content: `<main><h1>资料待整理</h1><h2>${e(legacyWordRouteTargets[term] || term)}</h2>${link(siteUrl, '返回词库')}</main>` });
  }
  for (const emotion of emotions) {
    const url = emotionUrl(emotion);
    const selected = entries.filter((entry) => entry.category === emotion || entry.editable.emotions.includes(emotion));
    const metadata = categoryMetadata(emotion, selected.length);
    await writePage(url, { ...metadata, url,
      breadcrumbs: breadcrumbSchema([[siteName, siteUrl], [emotion, url]]),
      content: renderArchive(entries, new URL(url).pathname), seed: bootstrap(selected),
      schema: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: metadata.title, description: metadata.description, url, inLanguage: 'zh-Hans',
        mainEntity: { '@type': 'ItemList', numberOfItems: selected.length, itemListElement: selected.map((entry, index) => ({ '@type': 'ListItem', position: index + 1, name: entry.term, url: wordUrl(entry.term) })) } },
    });
  }
  for (const [legacyEmotion, emotion] of Object.entries(legacyEmotionRouteTargets)) {
    if (legacyEmotion === emotion) continue;
    const canonicalUrl = emotionUrl(emotion);
    const selected = entries.filter((entry) => entry.category === emotion || entry.editable.emotions.includes(emotion));
    const metadata = categoryMetadata(emotion, selected.length);
    await writePage(emotionUrl(legacyEmotion), { ...metadata, url: canonicalUrl, pageType: 'alias',
      breadcrumbs: breadcrumbSchema([[siteName, siteUrl], [emotion, canonicalUrl]]),
      content: renderArchive(entries, new URL(canonicalUrl).pathname), seed: bootstrap(selected),
      schema: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: metadata.title, description: metadata.description, url: canonicalUrl, inLanguage: 'zh-Hans' },
    });
  }
  await writePage(siteUrl, { title: homeTitle, description: homeDescription, url: siteUrl,
    content: renderArchive(entries, '/chinese/'), seed: bootstrap(entries.slice(0, 24), { archiveUrl: `/chinese/${archiveFile}` }),
    schema: { '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, url: siteUrl, description: homeDescription, inLanguage: 'zh-Hans' },
  });
  const fortuneEntries = Object.values(fortunes).flat().map(([term]) => {
    const entry = entries.find(item => item.term === term);
    if (!entry) throw new Error('Missing fortune entry: ' + term);
    return entry;
  });
  await writePage(new URL('fortune/', siteUrl).href, {
    title: '成語籤詩｜中文語境', description: '選個主題，抽一支成語籤，讀懂成語與今日的生活提案。',
    url: null, schema: null, pageType: 'fortune', noindex: true,
    content: renderArchive(fortuneEntries, '/chinese/fortune/'), seed: bootstrap(fortuneEntries),
  });
  await writePage(new URL('review/', siteUrl).href, {
    title: '每日复习｜中文语境', description: '使用间隔重复复习已收藏的中文成语。',
    url: null, schema: null, pageType: 'review', noindex: true,
    content: renderArchive(entries.slice(0, 24), '/chinese/review/'),
    seed: bootstrap(entries.slice(0, 24), { archiveUrl: `/chinese/${archiveFile}` }),
  });
  await writeFile(path.join(dist, '404.html'), renderPage({ title: '找不到页面｜中文语境', description: '找不到这个网址，请返回中文语境词库。',
    url: null, schema: null, pageType: 'excluded', noindex: true, content: `<main><h1>找不到页面</h1>${link(siteUrl, '返回中文语境首页')}</main>` }));
  await mkdir('.seo', { recursive: true });
  await writeFile('.seo/report.json', JSON.stringify({ canonicalWords: entries.length, categories: emotions.length,
    indexableUrls: entries.length + emotions.length + 1, aliases: aliases.map(({ term, entry }) => ({ term, canonical: entry.term })),
    excluded: excluded.map(({ term, reason }) => ({ term, reason })), legacyUrlsPreserved: legacyTerms.length }, null, 2));
  console.log(`Prerendered ${entries.length} canonical words, ${emotions.length} categories, ${aliases.length} aliases and ${excluded.length} excluded records`);
} finally {
  await server.close();
}
