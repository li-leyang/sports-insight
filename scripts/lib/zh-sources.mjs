/**
 * Chinese sources for people and organizations matched by English Wikipedia article title.
 * Shared by the coach and owner syncs.
 */
import { wikidataByEnwikiTitle } from "./sources.mjs";

/**
 * English article title (after redirects) to `{ title?, label? }`: its Chinese Wikipedia title and its
 * Wikidata Chinese label (zh-cn, then zh-hans, then zh). `enPage` is a `wikiReader` for English Wikipedia.
 */
export async function chineseSources(titles, { userAgent, enPage }) {
  const query = (list) =>
    wikidataByEnwikiTitle(list, {
      userAgent,
      select: "?title ?cn ?hans ?zh",
      where: `OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>; schema:name ?title }
    OPTIONAL { ?item rdfs:label ?cn FILTER(LANG(?cn) = "zh-cn") }
    OPTIONAL { ?item rdfs:label ?hans FILTER(LANG(?hans) = "zh-hans") }
    OPTIONAL { ?item rdfs:label ?zh FILTER(LANG(?zh) = "zh") }`,
    });
  const found = new Map();
  const add = (bindings, alias = new Map()) => {
    for (const b of bindings) {
      const key = alias.get(b.en.value) ?? b.en.value;
      const prev = found.get(key) ?? {};
      found.set(key, {
        title: prev.title ?? b.title?.value,
        label: prev.label ?? b.cn?.value ?? b.hans?.value ?? b.zh?.value,
      });
    }
  };
  add(await query(titles));
  // Links to redirects (e.g. a shortened name) have no Wikidata sitelink; follow them once.
  const alias = new Map();
  for (const title of titles.filter((t) => !found.has(t))) {
    const target = /^#REDIRECT\s*\[\[([^\]|#]+)/i.exec(await enPage(title, false))?.[1]?.trim();
    if (target) alias.set(target, title);
  }
  if (alias.size) add(await query([...alias.keys()]), alias);
  return found;
}
