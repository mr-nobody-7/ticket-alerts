// Any other website: does the visible text contain, or lack, the words being watched?
import type { Generic } from "@ta/shared";

export type GenericResult = { matched: boolean; found: string[]; excerpt: string };

/**
 * Cuts out each block from its opening to its closing mark in one pass. A regex would rescan the
 * rest of the page for every unclosed opening, which a hostile page can use to freeze the server.
 */
function removeBlocks(html: string, opening: RegExp, closing: (name: string) => string) {
  let out = "";
  let from = 0;
  for (const open of html.matchAll(opening)) {
    if (open.index < from) continue;
    const end = new RegExp(closing(open[1] ?? ""), "gi");
    end.lastIndex = open.index + open[0].length;
    if (!end.exec(html)) break;
    out += `${html.slice(from, open.index)} `;
    from = end.lastIndex;
  }
  return out + html.slice(from);
}

export function visibleText(html: string): string {
  const blocks = removeBlocks(html, /<(script|style|noscript)\b/gi, (name) => `</${name}>`);
  return removeBlocks(blocks, /<!--/g, () => "-->")
    .replace(/<[^<>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchGenericPage(html: string, rule: Generic): GenericResult {
  const text = visibleText(html);
  const lower = text.toLowerCase();
  const has = (word: string) => lower.includes(word.toLowerCase());

  const found = [...rule.anyOf, ...rule.allOf].filter(has);
  const matched =
    (rule.anyOf.length === 0 || rule.anyOf.some(has)) &&
    rule.allOf.every(has) &&
    !rule.noneOf.some(has);
  const first = found[0] ? lower.indexOf(found[0].toLowerCase()) : 0;
  return { matched, found, excerpt: text.slice(Math.max(0, first - 60), first + 140) };
}
