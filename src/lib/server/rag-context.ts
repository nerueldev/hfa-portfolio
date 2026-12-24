import type { FaqMatch, VectorSearchMatch } from './rag';

/** Characters of evidence sent to the model per question. */
export const CONTEXT_BUDGET = 1800;
const SEPARATOR = '\n\n---\n\n';

export type RagContext = {
  text: string;
  /** Exactly the evidence the model can read, in `[n]` order. Build `sources` and the trace from these. */
  faqs: FaqMatch[];
  chunks: VectorSearchMatch[];
};

type Item = { head: string; body: string; faq?: FaqMatch; chunk?: VectorSearchMatch };

/** The matched passage plus as much of its parent text as fits, so the hit itself is never what gets cut. */
function expandAround(parent: string, hit: string, maxLength: number): string {
  if (parent.length <= maxLength) return parent;
  const at = parent.indexOf(hit);
  const room = maxLength - hit.length - 2; // two ellipses
  if (at < 0 || room <= 0) return hit;
  const hitEnd = at + hit.length;
  const after = Math.min(parent.length - hitEnd, room - Math.min(at, Math.floor(room / 2)));
  const start = at - Math.min(at, room - after);
  const end = hitEnd + after;
  return `${start > 0 ? '…' : ''}${parent.slice(start, end)}${end < parent.length ? '…' : ''}`;
}

/**
 * Fit the evidence into the budget item by item instead of cutting the joined text.
 *
 * 1. Every item first gets its essential text: the whole FAQ, or the matched chunk the source card shows.
 *    An item whose essential text does not fit is left out completely, card included.
 * 2. Whatever budget is left goes to surrounding parent text, best match first.
 *
 * Items are numbered FAQ-first, then chunks, so `[n]` lines up with `sources` and the trace.
 */
export function buildRagContext(
  faqMatches: FaqMatch[],
  vectorMatches: VectorSearchMatch[],
  budget = CONTEXT_BUDGET,
): RagContext {
  const candidates: Item[] = [
    ...faqMatches.map((faq) => ({ head: `자주 묻는 질문(FAQ): ${faq.question}\n답변: `, body: faq.answer, faq })),
    ...vectorMatches.map((chunk) => ({ head: `문서: ${chunk.document_name ?? '주택관리 문서'}\n`, body: chunk.content, chunk })),
  ];

  const overhead = (item: Item, index: number) =>
    `[${index + 1}] `.length + item.head.length + (index > 0 ? SEPARATOR.length : 0);

  const items: Item[] = [];
  let remaining = budget;
  for (const item of candidates) {
    const cost = overhead(item, items.length) + item.body.length;
    if (cost > remaining) continue;
    items.push(item);
    remaining -= cost;
  }

  // Only oversized evidence: send the start of the best item, and let its card show that same part.
  if (items.length === 0 && candidates.length > 0) {
    const [first] = candidates;
    const body = first.body.slice(0, Math.max(0, budget - overhead(first, 0)));
    items.push({
      head: first.head,
      body,
      faq: first.faq && { ...first.faq, answer: body },
      chunk: first.chunk && { ...first.chunk, content: body },
    });
    remaining = 0;
  }

  const expandedParents = new Set<string>();
  for (const item of items) {
    const parent = item.chunk?.parent_content;
    // Neighbouring hits often share a parent; repeating it would spend the budget twice.
    if (!parent || expandedParents.has(parent)) continue;
    const body = expandAround(parent, item.body, item.body.length + remaining);
    if (body.length <= item.body.length) continue;
    remaining -= body.length - item.body.length;
    item.body = body;
    expandedParents.add(parent);
  }

  return {
    text: items.map((item, index) => `[${index + 1}] ${item.head}${item.body}`).join(SEPARATOR),
    faqs: items.flatMap((item) => item.faq ?? []),
    chunks: items.flatMap((item) => item.chunk ?? []),
  };
}
