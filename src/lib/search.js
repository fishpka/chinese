const searchCharacterMap = {
  慮: '虑', 獨: '独', 曖: '暧', 無: '无', 懷: '怀', 舊: '旧', 關: '关',
  係: '系', 複: '复', 雜: '杂', 藥: '药', 險: '险', 惡: '恶',
  詞: '词', 語: '语', 節: '节', 氣: '气', 憶: '忆', 戀: '恋', 寫: '写',
  說: '说', 離: '离', 鬱: '郁', 煩: '烦', 憂: '忧', 見: '见', 傾: '倾',
  憐: '怜', 風: '风', 驚: '惊', 嘆: '叹', 聲: '声', 樂: '乐', 愛: '爱',
};

const searchCharacterPattern = new RegExp(Object.keys(searchCharacterMap).join('|'), 'gu');
const hanOnly = /^\p{Script=Han}+$/u;
const indexedEntries = new WeakMap();

export function normalizeSearchText(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{Mark}/gu, '')
    .replace(searchCharacterPattern, (character) => searchCharacterMap[character])
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
    .replace(/(\p{Script=Han}) +(?=\p{Script=Han})/gu, '$1')
    .replace(/(\p{Script=Han})(?=[\p{Script=Latin}\p{Number}])/gu, '$1 ')
    .replace(/([\p{Script=Latin}\p{Number}])(?=\p{Script=Han})/gu, '$1 ')
    .trim();
}

function indexEntry(entry) {
  if (!indexedEntries.has(entry)) {
    indexedEntries.set(entry, {
      term: normalizeSearchText(entry.editable.term || entry.term),
      aliases: (entry.aliases || []).map(normalizeSearchText),
      emotions: entry.editable.emotions.map(normalizeSearchText),
      category: normalizeSearchText(entry.category),
    });
  }
  return indexedEntries.get(entry);
}

function includesPhrase(text, phrase) {
  if (hanOnly.test(phrase)) return text.includes(phrase);
  return ` ${text} `.includes(` ${phrase} `);
}

function scoreEntry(entry, needle) {
  const index = indexEntry(entry);
  const { term, aliases, emotions, category } = index;
  if (term === needle || aliases.includes(needle)) return 120;
  if (hanOnly.test(needle) && [term, ...aliases].some((name) => name.startsWith(needle))) return 100;
  if ([term, ...aliases].some((name) => includesPhrase(name, needle))) return 90;
  if (emotions.some((emotion) => includesPhrase(emotion, needle))) return 78;
  if (includesPhrase(category, needle)) return 70;
  index.body ??= normalizeSearchText(entry.searchableText);
  return includesPhrase(index.body, needle) ? 42 : 0;
}

export function matchesQuery(entry, query) {
  if (!query.trim()) return true;
  const needle = normalizeSearchText(query);
  return Boolean(needle && scoreEntry(entry, needle));
}

export function searchEntries(entries, query) {
  if (!query.trim()) return entries;
  const needle = normalizeSearchText(query);
  if (!needle) return [];
  return entries
    .map((entry) => ({ entry, score: scoreEntry(entry, needle) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .map(({ entry }) => entry);
}
