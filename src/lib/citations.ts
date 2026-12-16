/**
 * Turns `[n]` citation markers in an answer into in-page markdown links (`#cite-n`)
 * that the chat UI renders as clickable chips pointing at the matching source card.
 * Only indices that exist in `sources` are linked; anything else is left untouched.
 */
const CITATION_GROUP = /(?<![\\\]])\[(\s*\d{1,2}(?:\s*,\s*\d{1,2})*\s*)\](?![(\[:])/g;

function splitOutsideCode(markdown: string): Array<{ text: string; code: boolean }> {
  // Keep fenced and inline code verbatim.
  return markdown.split(/(```[\s\S]*?```|`[^`\n]*`)/g).map((text, i) => ({ text, code: i % 2 === 1 }));
}

export function linkCitations(markdown: string, sourceCount: number): string {
  if (sourceCount <= 0) return markdown;
  return splitOutsideCode(markdown)
    .map(({ text, code }) =>
      code
        ? text
        : text.replace(CITATION_GROUP, (match, group: string) => {
            const indices = group.split(',').map((n) => Number(n.trim()));
            if (!indices.every((n) => Number.isInteger(n) && n >= 1 && n <= sourceCount)) return match;
            return indices.map((n) => `[${n}](#cite-${n})`).join('');
          }),
    )
    .join('');
}

/** 1-based source indices that the answer actually cites. */
export function citedSourceIndices(markdown: string, sourceCount: number): number[] {
  const found = new Set<number>();
  for (const { text, code } of splitOutsideCode(markdown)) {
    if (code) continue;
    for (const match of text.matchAll(CITATION_GROUP)) {
      for (const n of match[1].split(',').map((v) => Number(v.trim()))) {
        if (Number.isInteger(n) && n >= 1 && n <= sourceCount) found.add(n);
      }
    }
  }
  return [...found].sort((a, b) => a - b);
}

export function parseCitationHref(href: string | undefined): number | null {
  const match = href?.match(/^#cite-(\d{1,2})$/);
  return match ? Number(match[1]) : null;
}
