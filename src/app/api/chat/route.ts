import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generate } from '@/lib/ai/groq';
import { filterByRelevance } from '@/lib/retrieval';
import { classifyQuestion, isGreetingOnly } from '@/lib/routing';
import {
  buildRagContext,
  buildRagPrompt,
  formatRagSources,
  searchFaqs,
  searchVectorChunks,
  type FaqMatch,
  type VectorSearchMatch,
} from '@/lib/server/rag';

const bodySchema = z.object({
  message: z.string().trim().min(2).max(2000),
  category: z.string().uuid().nullish().transform((v) => (v ? v : undefined)),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) }))
    .max(6)
    .optional(),
});

export async function POST(request: Request) {
  let payload: z.infer<typeof bodySchema>;
  try {
    payload = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  }

  const { message, category, history } = payload;

  const route = classifyQuestion(message);
  if (route === 'UNSUPPORTED_EXTERNAL') {
    return NextResponse.json({
      answer: '현재 연결된 주택관리 문서 및 AI 지식으로는 실시간 외부 정보(날씨, 주가 등)를 확인할 수 없습니다.',
      answerMode: 'external_required',
      sources: [],
    });
  }

  if (route === 'GENERAL_ALLOWED' && isGreetingOnly(message)) {
    return NextResponse.json({
      answer: '안녕하세요! 주택관리 전문 AI 도우미입니다. 관리비, 입주·퇴거, 시설 유지보수, 주차, 서류 신청 등 주택관리 관련 질문은 물론 일반 생활 질문도 안내해 드립니다.',
      answerMode: 'general',
      sources: [],
    });
  }

  let vectorMatches: VectorSearchMatch[];
  let faqMatches: FaqMatch[];
  try {
    [vectorMatches, faqMatches] = await Promise.all([
      searchVectorChunks({ query: message, topK: 5, categoryId: category, timeoutMs: 5000 }),
      searchFaqs(message),
    ]);
  } catch (e) {
    console.error('Chat retrieval unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: '문서 검색 서비스를 사용할 수 없습니다.' }, { status: 503 });
  }

  const usedVectorMatches = filterByRelevance(vectorMatches).slice(0, 3);
  if (usedVectorMatches.length === 0 && faqMatches.length === 0) {
    return NextResponse.json({
      answer: '현재 등록된 주택관리 규약, FAQ 및 관리 문서에서 질문과 일치하는 정보를 찾지 못했습니다. 질문 키워드를 구체적으로 입력해 주시거나 관리사무소에 직접 문의해 주세요.',
      answerMode: 'rag',
      sources: [],
    });
  }

  const historyText = history?.map((h) => `${h.role}: ${h.content}`).join('\n').slice(0, 500) ?? '';
  const context = buildRagContext(faqMatches, usedVectorMatches);
  const prompt = buildRagPrompt({ context, historyText, message });

  let answer: string;
  try {
    answer = await generate(prompt);
  } catch (e) {
    console.error('Answer generation unavailable:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: '답변 생성 서비스를 사용할 수 없습니다.' }, { status: 502 });
  }

  return NextResponse.json({
    answer,
    answerMode: 'rag',
    sources: formatRagSources(faqMatches, usedVectorMatches),
  });
}
