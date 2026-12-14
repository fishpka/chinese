const searchCharacterMap = {
  虑: '虑', 独: '独', 暧: '暧', 无: '无', 怀: '怀', 旧: '旧', 关: '关',
  系: '系', 复: '复', 杂: '杂', 药: '药', 险: '险', 恶: '恶',
  词: '词', 语: '语', 节: '节', 气: '气', 忆: '忆', 恋: '恋', 写: '写',
  说: '说', 离: '离', 郁: '郁', 烦: '烦', 忧: '忧', 见: '见', 倾: '倾',
  怜: '怜', 风: '风', 惊: '惊', 叹: '叹', 声: '声', 乐: '乐', 爱: '爱',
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
