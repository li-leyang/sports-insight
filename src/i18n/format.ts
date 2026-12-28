/** Replaces `{name}` placeholders with values. */
export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

/**
 * Sentences run together: a space after one ending in Western punctuation, none after a full-width one
 * ("。"), as each language writes them.
 */
export function joinSentences(sentences: (string | false | undefined)[]): string {
  return sentences
    .filter((s): s is string => Boolean(s))
    .reduce((text, s) => (!text ? s : /[。！？；]$/.test(text) ? text + s : `${text} ${s}`), "");
}
