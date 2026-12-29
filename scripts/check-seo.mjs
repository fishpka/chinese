import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { createServer } from 'vite';
import { loadSeoData, siteUrl, siteName, wordUrl, emotionUrl, escapeHtml } from './seo-data.mjs';
import { slugify } from '../src/lib/routes.js';
import { parseTeachingSource, parseTeachingRecords } from '../src/data/teachingParser.js';
import { matchesQuery } from '../src/lib/search.js';
import { variantGroups } from '../src/data/entryPolicy.js';
import { legacyEmotionRouteTargets } from '../src/data/legacyRouteTargets.js';
const { entries, emotions, aliases, excluded, legacyTerms } = await loadSeoData();
const expected = [siteUrl, ...entries.map((entry) => wordUrl(entry.term)), ...emotions.map(emotionUrl)];
const canonicalUrls = new Set(expected);
const aliasTargets = new Map(aliases.map(({ term, entry }) => [wordUrl(term), wordUrl(entry.term)]));
const excludedUrls = new Set(excluded.map(({ term }) => wordUrl(term)));
const breadcrumbsByCanonical = new Map([
  ...entries.map((entry) => [wordUrl(entry.term), [[siteName, siteUrl], [entry.category, emotionUrl(entry.category)], [entry.term, wordUrl(entry.term)]]]),
  ...emotions.map((emotion) => [emotionUrl(emotion), [[siteName, siteUrl], [emotion, emotionUrl(emotion)]]]),
]);
const emotionAliasTargets = new Map(Object.entries(legacyEmotionRouteTargets)
  .filter(([legacy, target]) => legacy !== target)
  .map(([legacy, target]) => [emotionUrl(legacy), emotionUrl(target)]));
for (const [legacy, target] of emotionAliasTargets) aliasTargets.set(legacy, target);
const fortuneUrl = new URL("fortune/", siteUrl).href;
const reviewUrl = new URL("review/", siteUrl).href;
const allUrls = new Set([fortuneUrl, reviewUrl, ...canonicalUrls, ...aliasTargets.keys(), ...emotionAliasTargets.keys(), ...excludedUrls, ...legacyTerms.map(wordUrl)]);
const sitemap = await readFile('sitemap.xml', 'utf8');
const unescape = (text) => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => unescape(match[1]));
assert.deepEqual(urls, expected, 'Sitemap must contain only eligible canonical routes');
assert.equal(new Set(urls).size, urls.length, 'Duplicate sitemap URLs');
assert.equal(await readFile('public/sitemap.xml', 'utf8'), sitemap, 'Public and deployed sitemaps differ');
const fileFor = (url) => path.join(decodeURIComponent(new URL(url).pathname.replace(/^\/chinese\//, '')), 'index.html');
const pages = new Map();
for (const url of allUrls) pages.set(url, await readFile(fileFor(url), 'utf8'));
for (const term of legacyTerms) assert(pages.has(wordUrl(term)), `Legacy address lost: ${term}`);
// No stale generated page is allowed to become an untested orphan.
async function collectHtml(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await collectHtml(file));
    else if (entry.name === 'index.html') found.push(file);
  }
  return found;
}
for (const directory of ['word', 'emotion']) {
  for (const file of await collectHtml(directory)) {
    assert([...allUrls].some((url) => fileFor(url) === file), `Unexpected generated route: ${file}`);
  }
}
const titles = new Set(), descriptions = new Set();
const docs = new Map(pages);
docs.set(new URL('404.html', siteUrl).href, await readFile('404.html', 'utf8'));
let anchorCount = 0;
for (const [url, html] of docs) {
  const file = url.endsWith('/404.html') ? '404.html' : fileFor(url);
  const isCanonical = canonicalUrls.has(url), isAlias = aliasTargets.has(url);
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/g) || [];
  const declared = canonical.length ? unescape(canonical[0].match(/href="([^"]+)"/)[1]) : null;
  const noindex = /<meta name="robots" content="[^"]*\bnoindex\b/.test(html);
  assert(!/app-loading|visibility:\s*hidden/.test(html), `${file}: static content hidden during startup`);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, `${file}: expected one H1`);
  assert.equal((html.match(/<main\b/g) || []).length, 1, `${file}: expected one main landmark`);
  if (isCanonical || isAlias) {
    assert.equal(canonical.length, 1, `${file}: expected one canonical`);
    assert.equal(declared, isCanonical ? url : aliasTargets.get(url), `${file}: canonical mismatch`);
    assert(!noindex, `${file}: canonical/alias should be consolidated using canonical, not noindex`);
    assert(/<h2\b/.test(html), `${file}: missing H2`);
    const structuredData = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((match) => JSON.parse(match[1]));
    assert.equal(structuredData[0]?.url, declared, `${file}: JSON-LD canonical mismatch`);
    if (isCanonical && new URL(url).pathname.includes('/emotion/')) {
      const collection = structuredData[0];
      const items = collection.mainEntity.itemListElement;
      assert.equal(collection['@type'], 'CollectionPage', `${file}: missing CollectionPage`);
      assert.equal(collection.mainEntity.numberOfItems, items.length, `${file}: incorrect category count`);
      assert(items.every(({ url: itemUrl }) => canonicalUrls.has(itemUrl)), `${file}: category listed a noncanonical target`);
    }
    const breadcrumbs = breadcrumbsByCanonical.get(declared);
    if (breadcrumbs) {
      assert.equal(structuredData[1]?.['@type'], 'BreadcrumbList', `${file}: missing BreadcrumbList`);
      assert.deepEqual(structuredData[1].itemListElement,
        breadcrumbs.map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })),
        `${file}: breadcrumb trail mismatch`);
      assert(html.includes('aria-label="面包屑导览"') && html.includes('aria-current="page"'), `${file}: missing visible breadcrumb`);
    }
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
    assert(html.includes(`property="og:url" content="${escapeHtml(declared)}"`), `${file}: social URL differs from canonical`);
    assert(html.includes(`property="og:title" content="${title}"`), `${file}: social title mismatch`);
    assert(html.includes(`property="og:description" content="${description}"`), `${file}: social description mismatch`);
    if (isCanonical) {
      assert(title && !titles.has(title), `${file}: empty or duplicate title`);
      assert(description && !descriptions.has(description), `${file}: empty or duplicate description`);
      titles.add(title); descriptions.add(description);
    } else assert(!urls.includes(url), `${file}: alias in sitemap`);
  } else {
    assert(noindex && !declared && !urls.includes(url), `${file}: excluded page must be noindex, without canonical or sitemap entry`);
  }
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert(csp.split(';').find((d) => d.trim().startsWith('connect-src ')).split(/\s+/).includes('https://gateway.umami.is'), `${file}: Umami CSP blocked`);
  // Validate actual anchors and local assets, including relative paths and fragments.
  for (const match of html.matchAll(/<(a|link|script|img|source)\b[^>]*\b(href|src)="([^"]+)"[^>]*>/g)) {
    const [, tag, , raw] = match;
    const target = new URL(unescape(raw), url);
    if (['mailto:', 'tel:', 'data:'].includes(target.protocol)) continue;
    assert(['https:', 'http:'].includes(target.protocol), `${file}: invalid URL scheme`);
    if (target.origin !== new URL(siteUrl).origin) continue;
    assert(target.pathname.startsWith('/chinese/'), `${file}: asset/link outside /chinese/ base: ${target.href}`);
    const bare = target.origin + target.pathname;
    if (tag === 'a') {
      anchorCount++;
      assert(bare === fortuneUrl || bare === reviewUrl || canonicalUrls.has(bare), `${file}: internal anchor must target a canonical route: ${bare}`);
      if (target.hash) {
        const targetHtml = pages.get(bare);
        assert(targetHtml.includes(`id="${decodeURIComponent(target.hash.slice(1))}"`), `${file}: broken fragment ${target.href}`);
      }
    } else {
      const pathname = decodeURIComponent(target.pathname.replace(/^\/chinese\//, ''));
      if (bare.endsWith('/')) assert(allUrls.has(bare), `${file}: missing local page`);
      else await access(pathname);
    }
  }
  // Check images in meta tags and image/font references in inline styles.
  for (const match of html.matchAll(/<meta (?:property="og:image"|name="twitter:image") content="([^"]+)"/g)) {
    const image = new URL(unescape(match[1]));
    assert(image.pathname.startsWith('/chinese/'));
    await access(decodeURIComponent(image.pathname.replace(/^\/chinese\//, '')));
  }
}
for (const entry of entries) {
  assert(entry.indexable && !entry.exclusionReason);
  const html = pages.get(wordUrl(entry.term));
  assert(entry.providedContent.zh.description.length > entry.term.length, `${entry.term}: empty teaching content`);
  assert(html.includes(escapeHtml(entry.providedContent.zh.description)), `${entry.term}: original teaching content missing from HTML`);
  for (const alias of entry.aliases) assert(matchesQuery(entry, alias), `${entry.term}: alias search broken: ${alias}`);
}
for (const group of variantGroups) assert.equal(entries.filter((entry) => group.includes(entry.term)).length, 1, `Variant group not consolidated: ${group}`);
for (const [legacy, term] of [['史记', '鸿门宴'], ['在水一方', '蒹葭']]) {
  assert.equal(aliasTargets.get(wordUrl(legacy)), wordUrl(term), `${legacy}: corrected term must retain its original URL`);
  const html = pages.get(wordUrl(term));
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert(!schema.alternateName?.includes(legacy), `${legacy}: old URL label must not be represented as a synonym`);
}
for (const [legacy, target] of emotionAliasTargets) {
  assert(pages.has(legacy), `Legacy category address lost: ${legacy}`);
  assert(pages.get(legacy).includes(`<link rel="canonical" href="${target}"`), `Legacy category must canonicalize: ${legacy}`);
}
const hongmen = pages.get(wordUrl('鸿门宴'));
assert(hongmen.includes('content="「鸿门宴」：原本是历史事件'), 'Hongmen description should start with the original meaning');
const rejected = parseTeachingSource('欢迎关注我的Instagram，追踪人数达标了，谢谢大家的支持与分享。');
assert.equal(rejected.length, 0, 'Social-copy regression');
assert.equal(parseTeachingSource('诗经\nshī jīng').length, 0, 'Incomplete source regression');
assert.equal(parseTeachingSource('自以为是形容一个人总认为自己是对的，听不进别人的意见，带有自负、固执的意味。')[0].term, '自以为是');
assert(parseTeachingRecords('诗经\nshī jīng')[0].exclusionReason);
assert.equal(slugify('甲/乙'), encodeURIComponent('甲／乙'));
// Exercise the existing React tree as used by the generator, including legacy alias lookup.
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { renderArchive } = await server.ssrLoadModule('/entry-server.jsx');
  for (const alias of ['史记', '在水一方', '難兄難弟']) {
    const entry = entries.find((record) => record.aliases.includes(alias));
    const rendered = renderArchive(entries, new URL(wordUrl(alias)).pathname);
    assert(rendered.includes(escapeHtml(entry.providedContent.zh.description)), `Runtime alias route failed: ${alias}`);
  }
} finally { await server.close(); }
// Mock the tracker without sending fabricated visits to production analytics.
const analytics = (await readFile('src/lib/analytics/umami.js', 'utf8')).replaceAll('import.meta.env', '({})').replaceAll('export ', '');
const scripts = [];
const document = { querySelector: () => scripts.find((s) => !s.removed), createElement: () => ({ dataset: {}, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; }, remove() { this.removed = true; } }), head: { appendChild(script) { scripts.push(script); } } };
const window = {};
const api = vm.runInNewContext(`${analytics}; ({ ensureUmamiScript, trackEvent })`, { document, window });
assert(api.ensureUmamiScript()); api.ensureUmamiScript(); assert.equal(scripts.length, 1);
assert.equal(api.trackEvent('test'), false);
assert.notEqual(scripts[0].dataset.autoTrack, 'false');
assert.notEqual(scripts[0].dataset.autoPageview, 'false');
let calls = 0; window.umami = { track() { calls++; } };
assert(api.trackEvent('test')); assert.equal(calls, 1);
scripts[0].listeners.error(); api.ensureUmamiScript(); assert.equal(scripts.length, 2);
for (const browser of [{ location: { hostname: 'localhost' } }, { localStorage: { getItem: () => '1' } }]) {
  const excluded = vm.runInNewContext(`${analytics}; ({ ensureUmamiScript, trackEvent })`, { document, window: { ...browser, umami: window.umami } });
  assert.equal(excluded.ensureUmamiScript(), false);
  assert.equal(excluded.trackEvent('test'), false);
}
assert.equal(calls, 1);
assert(!(await readFile('src/App.jsx', 'utf8')).includes('trackPageView('), 'Manual effect duplicates automatic SPA pageviews');
console.log(`SEO checks passed: ${urls.length} canonical URLs, ${aliases.length} alias URLs, ${excluded.length} noindex records, ${anchorCount} anchors, original teaching content, base paths and mocked Umami`);
