export function packArchiveEntry(entry, includeSearch = false) {
  return {
    id: entry.id,
    term: entry.term,
    category: entry.category,
    aliases: entry.aliases,
    emotions: entry.editable.emotions,
    translations: entry.providedContent,
    ...(includeSearch && entry.variantSearchText?.length ? { variants: entry.variantSearchText } : {}),
  };
}

export function unpackArchiveEntry({ id, term, category, aliases, emotions, translations, variants = [] }) {
  const { zh, en, fr } = translations;
  const fallbackDescription = en.description || zh.description || fr.description;
  const fallbackExample = en.example || zh.example || fr.example;
  const content = Object.fromEntries(Object.entries(translations).map(([locale, value]) => [
    locale,
    { description: value.description || fallbackDescription, example: value.example || fallbackExample },
  ]));
  return {
    id, term, category, aliases, content,
    editable: { term, english: en.description, french: fr.description, emotions, scenario: zh.description || fallbackDescription },
    searchableText: [...Object.values(translations).flatMap(({ description, example }) => [description, example]), ...variants].join(' '),
  };
}
