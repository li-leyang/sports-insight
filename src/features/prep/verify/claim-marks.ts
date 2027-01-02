/**
 * Marks the web check's claims in a prep's rendered Markdown: a rehype plugin that wraps the first place each
 * claim's words appear in a `<mark data-claim="c3">`, which the page draws with the claim's status and number.
 * Words split by formatting (part bold, part not) or inside links and code aren't marked; the claim is still
 * listed with the check. Pure, unit tested in tests/unit/prep-verify.test.ts.
 */

interface Text {
  type: "text";
  value: string;
}
interface Element {
  type: "element";
  tagName: string;
  properties: Record<string, unknown>;
  children: Node[];
}
interface Root {
  type: "root";
  children: Node[];
}
type Node = Text | Element | Root | { type: string };

export interface MarkClaim {
  id: string;
  quote: string;
}

const SKIP = new Set(["a", "code", "pre", "mark"]);

/** The plugin for react-markdown's `rehypePlugins`. */
export function claimMarks(claims: MarkClaim[]) {
  return () => (tree: Root) => {
    const left = claims.filter((c) => c.quote.trim());
    if (left.length) walk(tree, left);
  };
}

function walk(parent: Root | Element, left: MarkClaim[]) {
  for (let i = 0; i < parent.children.length && left.length; i++) {
    const node = parent.children[i];
    if (node.type === "element") {
      const el = node as Element;
      if (!SKIP.has(el.tagName)) walk(el, left);
      continue;
    }
    if (node.type !== "text") continue;
    const { value } = node as Text;
    // The claim that starts first in this text.
    let best: { claim: MarkClaim; at: number } | undefined;
    for (const claim of left) {
      const at = value.indexOf(claim.quote);
      if (at >= 0 && (!best || at < best.at)) best = { claim, at };
    }
    if (!best) continue;
    const { claim, at } = best;
    left.splice(left.indexOf(claim), 1);
    const parts: Node[] = [];
    if (at > 0) parts.push({ type: "text", value: value.slice(0, at) });
    parts.push({
      type: "element",
      tagName: "mark",
      properties: { dataClaim: claim.id },
      children: [{ type: "text", value: claim.quote }],
    });
    const rest = value.slice(at + claim.quote.length);
    if (rest) parts.push({ type: "text", value: rest });
    parent.children.splice(i, 1, ...parts);
    // Go on with the rest of the text: another claim may be in it.
    i += parts.length - (rest ? 2 : 1);
  }
}
