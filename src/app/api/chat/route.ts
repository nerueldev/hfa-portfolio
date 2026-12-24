import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generate, generateStream } from '@/lib/ai/groq';
import { extractKeywords, partitionByRelevance, RELEVANCE_MARGIN, similarityThreshold } from '@/lib/retrieval';
import { classifyQuestion, isGreetingOnly } from '@/lib/routing';
import {
  buildRagPrompt,
  formatRagSources,
  searchFaqCandidates,
  searchVectorChunks,
  type FaqMatch,
  type VectorSearchMatch,
} from '@/lib/server/rag';
import { buildRagContext } from '@/lib/server/rag-context';
import { createRateLimiter, enforceRateLimit } from '@/lib/server/rate-limit';
import { encodeSseEvent } from '@/lib/sse';
import { buildRetrievalTrace, type RetrievalTrace, type TraceCandidateStatus } from '@/lib/trace';
import type { RankedFaq } from '@/lib/retrieval';

const MAX_CONTEXT_CHUNKS = 3;

// Every answer costs an embedding, a vector search and a Groq call, and this route needs no login.
const checkRate = createRateLimiter({ limit: 30, windowMs: 60_000 });

const bodySchema = z.object({
  message: z.string().trim().min(2).max(2000),
  category: z.string().uuid().nullish().transform((v) => (v ? v : undefined)),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) }))
    .max(6)
    .optional(),
  /** Opt-in Server-Sent Events. Omitted/false keeps the original single JSON response. */
  stream: z.boolean().optional(),
});

/** Set RAG_TRACE_ENABLED=false to omit the retrieval trace (candidate names and scores) from responses. */
function traceEnabled() {
  return process.env.RAG_TRACE_ENABLED !== 'false';
}

function withTrace<T extends object>(body: T, trace: RetrievalTrace) {
  return traceEnabled() ? { ...body, trace } : body;
}

function chunkCandidates(
  matches: VectorSearchMatch[],
  status: TraceCandidateStatus,
) {
  return matches.map((m) => ({
    id: m.id,
    kind: 'chunk' as const,
    label: m.document_name ?? '주택관리 문서',
    detail: m.section_title,
    score: Number((m.score ?? 0).toFixed(4)),
    status,
  }));
}

function faqCandidates(ranked: RankedFaq<FaqMatch>[], inContext: Set<string>) {
  return ranked.map(({ faq, score, status }) => ({
    id: `faq-${faq.id}`,
    kind: 'faq' as const,
    label: `주택관리 FAQ (${faq.category ?? '일반'})`,
    detail: faq.question,
    score,
    status: status === 'used' && !inContext.has(faq.id) ? ('over_budget' as const) : status,
  }));
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(checkRate, request);
  if (limited) return limited;

  let payload: z.infer<typeof bodySchema>;
  try {
    payload = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  }

  const { message, category, history, stream } = payload;
  const keywords = extractKeywords(message);

  const route = classifyQuestion(message);
  if (route === 'UNSUPPORTED_EXTERNAL') {
    return NextResponse.json(withTrace({
      answer: '현재 연결된 주택관리 문서 및 AI 지식으로는 실시간 외부 정보(날씨, 주가 등)를 확인할 수 없습니다.',
      answerMode: 'external_required',
      sources: [],
    }, buildRetrievalTrace({ mode: 'live', route, keywords })));
  }

  if (route === 'GENERAL_ALLOWED' && isGreetingOnly(message)) {
    return NextResponse.json(withTrace({
      answer: '안녕하세요! 주택관리 전문 AI 도우미입니다. 관리비, 입주·퇴거, 시설 유지보수, 주차, 서류 신청 등 주택관리 관련 질문은 물론 일반 생활 질문도 안내해 드립니다.',
      answerMode: 'general',
      sources: [],
    }, buildRetrievalTrace({ mode: 'live', route, keywords })));
  }

  const retrievalStart = performance.now();
  let vectorMatches: VectorSearchMatch[];
  let rankedFaqs: RankedFaq<FaqMatch>[];
  try {
    [vectorMatches, rankedFaqs] = await Promise.all([
      searchVectorChunks({ query: message, topK: 5, categoryId: category, timeoutMs: 5000 }),
      searchFaqCandidates(message, keywords),
    ]);
  } catch (e) {
    console.error('Chat retrieval unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: '문서 검색 서비스를 사용할 수 없습니다.' }, { status: 503 });
  }
  const retrievalMs = Math.round(performance.now() - retrievalStart);

  const { kept, dropped, cutoff } = partitionByRelevance(vectorMatches, RELEVANCE_MARGIN);
  const topChunks = kept.slice(0, MAX_CONTEXT_CHUNKS);
  // Only what fits the prompt counts as used: sources and trace are both derived from `context`.
  const context = buildRagContext(rankedFaqs.filter((r) => r.status === 'used').map((r) => r.faq), topChunks);
  const faqsInContext = new Set(context.faqs.map((f) => f.id));
  const chunksInContext = new Set(context.chunks.map((c) => c.id));

  const traceInput = {
    mode: 'live' as const,
    route,
    keywords,
    threshold: similarityThreshold(),
    margin: RELEVANCE_MARGIN,
    cutoff,
    faqs: faqCandidates(rankedFaqs, faqsInContext),
    chunks: [
      ...topChunks.flatMap((m) => chunkCandidates([m], chunksInContext.has(m.id) ? 'used' : 'over_budget')),
      ...chunkCandidates(kept.slice(MAX_CONTEXT_CHUNKS), 'over_limit'),
      ...chunkCandidates(dropped, 'below_margin'),
    ],
  };

  if (context.faqs.length === 0 && context.chunks.length === 0) {
    return NextResponse.json(withTrace({
      answer: '현재 등록된 주택관리 규약, FAQ 및 관리 문서에서 질문과 일치하는 정보를 찾지 못했습니다. 질문 키워드를 구체적으로 입력해 주시거나 관리사무소에 직접 문의해 주세요.',
      answerMode: 'rag',
      sources: [],
    }, buildRetrievalTrace({ ...traceInput, timings: { retrievalMs } })));
  }

  const historyText = history?.map((h) => `${h.role}: ${h.content}`).join('\n').slice(0, 500) ?? '';
  const prompt = buildRagPrompt({ context: context.text, historyText, message });
  const sources = formatRagSources(context.faqs, context.chunks);

  if (stream) {
    return streamAnswer({ prompt, sources, traceInput, retrievalMs });
  }

  const generationStart = performance.now();
  let answer: string;
  try {
    answer = await generate(prompt);
  } catch (e) {
    console.error('Answer generation unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: '답변 생성 서비스를 사용할 수 없습니다.' }, { status: 502 });
  }
  const generationMs = Math.round(performance.now() - generationStart);

  return NextResponse.json(withTrace({
    answer,
    answerMode: 'rag',
    sources,
  }, buildRetrievalTrace({ ...traceInput, timings: { retrievalMs, generationMs } })));
}

/**
 * SSE protocol: `meta` (answerMode, sources, trace) → `delta`* ({ text }) → `done` ({ trace })
 * or `error` ({ error }). Sources arrive before the first token so the UI can render them early.
 */
function streamAnswer(params: {
  prompt: string;
  sources: ReturnType<typeof formatRagSources>;
  traceInput: Parameters<typeof buildRetrievalTrace>[0];
  retrievalMs: number;
}) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(encoder.encode(encodeSseEvent(event, data)));
      send('meta', withTrace(
        { answerMode: 'rag', sources: params.sources },
        buildRetrievalTrace({ ...params.traceInput, timings: { retrievalMs: params.retrievalMs } }),
      ));

      const generationStart = performance.now();
      try {
        for await (const text of generateStream(params.prompt)) send('delta', { text });
        const generationMs = Math.round(performance.now() - generationStart);
        send('done', withTrace({}, buildRetrievalTrace({
          ...params.traceInput,
          timings: { retrievalMs: params.retrievalMs, generationMs },
        })));
      } catch (e) {
        console.error('Answer streaming unavailable:', e instanceof Error ? e.message : e);
        send('error', { error: '답변 생성 서비스를 사용할 수 없습니다.' });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
