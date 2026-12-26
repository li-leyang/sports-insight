import { interpolate } from "./format";
import type { Messages } from "./messages/en";

/** Dotted paths to every string in Messages, e.g. "today.startsIn". */
export type MessageKey = Paths<Messages>;
type Paths<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function createTranslator(messages: Messages): Translate {
  return (key, vars) => {
    let node: unknown = messages;
    for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
    return typeof node === "string" ? interpolate(node, vars) : key;
  };
}
