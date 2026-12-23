// Any other website: does the visible text contain, or lack, the words being watched?
import type { Generic } from "@ta/shared";

export type GenericResult = { matched: boolean; found: string[]; excerpt: string };

export function visibleText(html: string): string {
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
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
