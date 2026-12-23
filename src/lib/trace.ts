/**
 * Retrieval trace: a compact, serialisable record of how an answer was grounded.
 * It powers the "검색 과정" panel in the chat UI and the offline evaluation script,
 * and is shared by the live API route and the in-browser demo engine.
 */
import type { QuestionRoute } from './routing';

export type TraceCandidateStatus = 'used' | 'below_margin' | 'over_limit' | 'over_budget' | 'below_min_score';

export type TraceCandidate = {
  id: string;
  kind: 'faq' | 'chunk';
  label: string;
  detail?: string | null;
  /** Cosine similarity for chunks, keyword-hit score for FAQs. */
  score: number;
  status: TraceCandidateStatus;
  /** 1-based index into the response `sources` array when the candidate was used. */
  citation?: number;
};

export type TraceOutcome = 'answered' | 'no_evidence' | 'external_blocked' | 'greeting';

export type RetrievalTrace = {
  mode: 'live' | 'demo';
  route: QuestionRoute;
  outcome: TraceOutcome;
  keywords: string[];
  /** Absolute similarity floor applied by the vector search (live mode only). */
  threshold: number | null;
  /** Relative margin below the best chunk score that is still accepted. */
  margin: number | null;
  /** Effective cutoff (best score − margin), or null when no chunk matched. */
  cutoff: number | null;
  candidates: TraceCandidate[];
  timings?: { retrievalMs?: number; generationMs?: number };
};

type CandidateInput = Omit<TraceCandidate, 'citation'>;

/**
 * Assemble a trace and number the used candidates in the same order as `sources`
 * (FAQs first, then document chunks) so `[n]` citations line up with both.
 */
export function buildRetrievalTrace(input: {
  mode: RetrievalTrace['mode'];
  route: QuestionRoute;
  keywords: string[];
  threshold?: number | null;
  margin?: number | null;
  cutoff?: number | null;
  faqs?: CandidateInput[];
  chunks?: CandidateInput[];
  timings?: RetrievalTrace['timings'];
}): RetrievalTrace {
  const faqs = input.faqs ?? [];
  const chunks = input.chunks ?? [];
  let citation = 0;
  const number = (c: CandidateInput): TraceCandidate =>
    c.status === 'used' ? { ...c, citation: ++citation } : { ...c };
  const candidates = [...faqs.map(number), ...chunks.map(number)];

  let outcome: TraceOutcome = citation > 0 ? 'answered' : 'no_evidence';
  if (input.route === 'UNSUPPORTED_EXTERNAL') outcome = 'external_blocked';
  else if (input.route === 'GENERAL_ALLOWED' && candidates.length === 0) outcome = 'greeting';

  return {
    mode: input.mode,
    route: input.route,
    outcome,
    keywords: input.keywords,
    threshold: input.threshold ?? null,
    margin: input.margin ?? null,
    cutoff: input.cutoff ?? null,
    candidates,
    ...(input.timings ? { timings: input.timings } : {}),
  };
}

/** Candidate ids that ended up in the answer context, in citation order. */
export function usedCandidateIds(trace: RetrievalTrace): string[] {
  return trace.candidates
    .filter((c) => c.status === 'used')
    .sort((a, b) => (a.citation ?? 0) - (b.citation ?? 0))
    .map((c) => c.id);
}
