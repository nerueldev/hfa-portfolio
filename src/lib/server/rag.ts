import { embedQuery } from '@/lib/ai/gemini';
import { supabaseAdmin } from '@/lib/supabase/server';
import { extractKeywords, filterByRelevance, rankFaqs, similarityThreshold, type RankedFaq } from '@/lib/retrieval';
import type { SearchResult, Source } from '@/lib/types';

export type VectorSearchMatch = {
  id: string;
  document_id: string;
  document_name: string;
  page_number: number | null;
  section_title: string | null;
  content: string;
  parent_content?: string | null;
  score?: number | null;
};

export type FaqMatch = {
  id: string;
  category: string | null;
  question: string;
  answer: string;
  keywords: string | null;
};

export async function searchVectorChunks(options: {
  query: string;
  topK: number;
  categoryId?: string;
  timeoutMs?: number;
}): Promise<VectorSearchMatch[]> {
  const queryVec = await embedQuery(options.query, undefined, options.timeoutMs);
  const { data, error } = await supabaseAdmin.rpc('vector_search', {
    query_vec: queryVec,
    top_k: options.topK,
    threshold: similarityThreshold(),
    category_id: options.categoryId ?? null,
  });

  if (error) throw new Error(`Vector search failed: ${error.message}`);
  if (!Array.isArray(data)) throw new Error('Vector search returned an invalid response');
  return data as VectorSearchMatch[];
}

/** Keyword search over the `faqs` table, returning every scored candidate with its selection status. */
export async function searchFaqCandidates(query: string, keywords = extractKeywords(query)): Promise<RankedFaq<FaqMatch>[]> {
  if (keywords.length === 0) return [];

  const orConditions = keywords
    .slice(0, 4)
    .map((k) => k.replace(/[%_\\]/g, '\\$&'))
    .flatMap((k) => [`question.ilike.%${k}%`, `answer.ilike.%${k}%`, `keywords.ilike.%${k}%`])
    .join(',');

  const { data, error } = await supabaseAdmin
    .from('faqs')
    .select('id, category, question, answer, keywords')
    .or(orConditions)
    .limit(20);

  if (error) throw new Error(`FAQ search failed: ${error.message}`);
  if (!Array.isArray(data)) throw new Error('FAQ search returned an invalid response');

  return rankFaqs(data as FaqMatch[], keywords, { minScore: 2, limit: 2 });
}

export async function searchFaqs(query: string): Promise<FaqMatch[]> {
  const ranked = await searchFaqCandidates(query);
  return ranked.filter((r) => r.status === 'used').map((r) => r.faq);
}

/**
 * Number every context item with the same index it gets in `sources` (FAQs first, then chunks),
 * so the model's `[n]` citations map straight onto the source cards in the UI.
 */
export function buildRagContext(faqMatches: FaqMatch[], vectorMatches: VectorSearchMatch[]): string {
  const items = [
    ...faqMatches.map((f) => `자주 묻는 질문(FAQ): ${f.question}\n답변: ${f.answer}`),
    ...vectorMatches.map((m) => `문서: ${m.document_name ?? '주택관리 문서'}\n${m.parent_content ?? m.content ?? ''}`),
  ];
  return items
    .map((item, idx) => `[${idx + 1}] ${item}`)
    .join('\n\n---\n\n')
    .slice(0, 1800);
}

export function buildRagPrompt(params: {
  context: string;
  historyText: string;
  message: string;
}): string {
  return `당신은 아파트 생활 및 주택관리 전문 AI 도우미입니다.

[참고 데이터베이스/문서]:
${params.context}

${params.historyText ? `[이전 대화]:\n${params.historyText}\n` : ''}[질문]: ${params.message}

[답변 작성 지침]:
1. **한자(漢字) 및 중국어 절대 금지**: 한자를 전혀 쓰지 말고 100% 한국어(한글)로만 답변하세요.
2. **문서/FAQ 최우선 근거**: 상기 [참고 데이터베이스/문서]의 내용을 최우선으로 반영하여 질문에 대해 명확하고 친절한 완성된 문장으로 답변하세요.
3. **추측 금지**: 관리비 금액, 특정 날짜, 전화번호 등 데이터에 없는 수치는 지어내지 마세요.
4. **문장 완결성**: 답변이 중간에 짤리지 않고 완전한 문장으로 끝나게 하세요.
5. **출처 번호 표기**: 근거로 사용한 자료의 번호를 해당 문장 끝에 [1], [2]처럼 대괄호로 표기하세요. 자료에 없는 번호는 쓰지 마세요.`;
}

export function formatRagSources(faqMatches: FaqMatch[], vectorMatches: VectorSearchMatch[]): Source[] {
  return [
    ...faqMatches.map((f) => ({
      documentId: `faq-${f.id}`,
      documentName: `주택관리 FAQ (${f.category ?? '일반'})`,
      chunkId: `faq-${f.id}`,
      pageNumber: null,
      sectionTitle: f.question,
      excerpt: f.answer,
    })),
    ...vectorMatches.map((m) => ({
      documentId: m.document_id,
      documentName: m.document_name,
      chunkId: m.id,
      pageNumber: m.page_number,
      sectionTitle: m.section_title ?? m.document_name,
      excerpt: m.content,
    })),
  ];
}

export function toSearchResults(matches: VectorSearchMatch[]): SearchResult[] {
  return filterByRelevance(matches).map((m) => ({
    id: m.id,
    documentId: m.document_id,
    documentName: m.document_name,
    chunkId: m.id,
    pageNumber: m.page_number,
    sectionTitle: m.section_title ?? m.document_name,
    excerpt: m.content,
    score: m.score ?? null,
  }));
}
