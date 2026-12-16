/**
 * Retrieval helpers shared by the chat and search routes.
 */

// Question words and verb endings that appear in almost every FAQ and carry no topic
const STOPWORDS = new Set([
  '어떻게', '어떤', '무엇', '뭐', '언제', '어디', '어디서', '누구', '왜', '얼마', '몇',
  '하나요', '해야', '해야하나요', '되나요', '있나요', '없나요', '인가요', '알려', '알려줘', '알려주세요',
  '주세요', '싶어요', '방법', '가능', '가능한가요', '문의', '궁금합니다', '궁금해요',
  // Colloquial verb endings seen in eval questions ("언제까지 내야 돼요?")
  '돼요', '되요', '해요', '내야', '하면', '있어요', '괜찮나요', '할까요', '알려줘요',
]);

// Interrogative stems carry no topic whatever ending follows (언제인가요, 얼마나, 어디서, 누구한테 …).
// Found by `npm run eval`: "…언제인가요?" matched every FAQ whose question ends the same way.
const INTERROGATIVE_STEM = /^(언제|얼마|무엇|뭐|어디|누구|어떻게|어떤|왜|몇)/;

// Common particles attached to Korean nouns (longest first)
const PARTICLES = ['에서는', '에서', '에게', '으로', '까지', '부터', '은', '는', '이', '가', '을', '를', '의', '에', '도', '로', '와', '과'];

function stripParticle(word: string) {
  for (const p of PARTICLES) {
    if (word.endsWith(p) && word.length - p.length >= 2) return word.slice(0, -p.length);
  }
  return word;
}

/** Extract topic keywords from a Korean question for FAQ keyword matching. */
export function extractKeywords(query: string): string[] {
  const words = query
    .replace(/[^\w\s가-힣]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w) && !INTERROGATIVE_STEM.test(w))
    .map(stripParticle)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
  return [...new Set(words)];
}

type FaqLike = { question?: string | null; answer?: string | null; keywords?: string | null };

/** Score an FAQ by keyword hits; question hits weigh double. */
export function scoreFaq(faq: FaqLike, keywords: string[]) {
  return keywords.reduce((sum, k) => {
    const q = faq.question?.includes(k) ? 2 : 0;
    const rest = `${faq.answer ?? ''} ${faq.keywords ?? ''}`.includes(k) ? 1 : 0;
    return sum + q + rest;
  }, 0);
}

export type FaqCandidateStatus = 'used' | 'below_min_score' | 'over_limit';
export type RankedFaq<T> = { faq: T; score: number; status: FaqCandidateStatus };

/**
 * Score every FAQ, then mark which ones make it into the answer context.
 * Zero-score rows are omitted: they matched nothing and would only add noise to the trace.
 */
export function rankFaqs<T extends FaqLike>(
  faqs: T[],
  keywords: string[],
  { minScore = 2, limit = 2 }: { minScore?: number; limit?: number } = {},
): RankedFaq<T>[] {
  let accepted = 0;
  return faqs
    .map((faq) => ({ faq, score: scoreFaq(faq, keywords) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ faq, score }) => {
      if (score < minScore) return { faq, score, status: 'below_min_score' as const };
      accepted += 1;
      return { faq, score, status: accepted <= limit ? ('used' as const) : ('over_limit' as const) };
    });
}

export const RELEVANCE_MARGIN = 0.03;

/**
 * Embedding models like multilingual-e5 score even unrelated passages around 0.75–0.8,
 * so keep only matches close to the best one instead of relying on an absolute threshold.
 * Returns both sides so callers can explain what was dropped (see the retrieval trace).
 */
export function partitionByRelevance<T extends { score?: number | null }>(
  matches: T[],
  margin = RELEVANCE_MARGIN,
): { kept: T[]; dropped: T[]; cutoff: number | null } {
  const top = matches.reduce((max, m) => Math.max(max, m.score ?? 0), 0);
  if (top === 0) return { kept: matches, dropped: [], cutoff: null };
  const cutoff = Number((top - margin).toFixed(4));
  const kept: T[] = [];
  const dropped: T[] = [];
  for (const m of matches) ((m.score ?? 0) >= cutoff ? kept : dropped).push(m);
  return { kept, dropped, cutoff };
}

export function filterByRelevance<T extends { score?: number | null }>(matches: T[], margin = RELEVANCE_MARGIN): T[] {
  return partitionByRelevance(matches, margin).kept;
}

/**
 * Absolute similarity floor for vector search. multilingual-e5 places unrelated passages
 * just below ~0.80, so that is the default; override with RAG_SIMILARITY_THRESHOLD.
 */
export function similarityThreshold(): number {
  const raw = Number(process.env.RAG_SIMILARITY_THRESHOLD);
  return Number.isFinite(raw) && raw > 0 && raw < 1 ? raw : 0.8;
}
