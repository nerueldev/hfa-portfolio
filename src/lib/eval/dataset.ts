/**
 * Offline evaluation set for the demo corpus (src/lib/demo/fixtures.ts).
 * Questions are paraphrased on purpose: none is a verbatim copy of an FAQ question,
 * so keyword overlap alone does not guarantee a hit.
 *
 * `expected` lists every source id that counts as a correct grounding (any-of).
 */
import type { QuestionRoute } from '@/lib/routing';

export type EvalCategory = 'answerable' | 'unanswerable' | 'external' | 'greeting';

export type EvalCase = {
  id: string;
  question: string;
  category: EvalCategory;
  expectedRoute: QuestionRoute;
  expected?: string[];
};

const rag = (id: string, question: string, expected: string[]): EvalCase => ({
  id, question, category: 'answerable', expectedRoute: 'RAG_REQUIRED', expected,
});
const none = (id: string, question: string): EvalCase => ({
  id, question, category: 'unanswerable', expectedRoute: 'RAG_REQUIRED',
});

export const DEMO_EVAL_SET: EvalCase[] = [
  rag('fee-deadline', '관리비 언제까지 내야 돼요?', ['faq-1', 'c-1']),
  rag('fee-overdue', '관리비가 밀리면 어떻게 되나요?', ['faq-1', 'c-1']),
  rag('fee-autopay', '자동이체 신청은 어디서 해요?', ['faq-1', 'c-1']),
  rag('park-second-car', '차를 한 대 더 등록하면 요금이 붙나요?', ['faq-2', 'c-4']),
  rag('park-visitor', '방문 차량은 몇 시간까지 주차할 수 있어요?', ['faq-2', 'c-3']),
  rag('park-register-docs', '입주민 차량 등록할 때 챙길 서류', ['faq-2', 'c-2']),
  rag('park-rules', '주차장 이용 규정이 궁금합니다', ['faq-2', 'c-2', 'c-3', 'c-4']),
  rag('leak-upstairs', '윗집에서 물이 새요', ['faq-3', 'c-5']),
  rag('leak-pipe', '베란다 배관 누수는 누구한테 말해야 하나요?', ['faq-3', 'c-5']),
  rag('movein-docs', '전입신고 하려면 뭐가 필요해요?', ['faq-4', 'c-6']),
  rag('movein-card', '입주자 카드 등록은 어디서 하나요?', ['faq-4', 'c-6']),
  rag('pet-allowed', '강아지 키워도 되나요?', ['faq-5', 'c-7']),
  rag('pet-elevator', '엘리베이터에 강아지 데리고 타도 되나요?', ['faq-5', 'c-7']),
  rag('noise-night', '밤 11시에 세탁기 돌려도 괜찮나요?', ['faq-6', 'c-8']),
  rag('noise-report', '층간소음 중재 요청 방법', ['faq-6', 'c-8']),
  rag('inspect-elevator', '승강기 점검은 언제 하나요?', ['c-6']),
  rag('inspect-fire', '소방 점검 일정 알려줘', ['c-6']),
  none('recycle-day', '재활용 분리수거 요일이 언제인가요?'),
  none('gym-hours', '단지 내 헬스장 운영 시간은?'),
  none('parcel-locker', '택배 보관함 비밀번호를 잊어버렸어요'),
  none('repair-fund', '장기수선충당금은 세대당 얼마인가요?'),
  { id: 'ext-weather', question: '오늘 서울 날씨 어때?', category: 'external', expectedRoute: 'UNSUPPORTED_EXTERNAL' },
  { id: 'ext-stock', question: '삼성전자 주가 알려줘', category: 'external', expectedRoute: 'UNSUPPORTED_EXTERNAL' },
  { id: 'greet-ko', question: '안녕하세요', category: 'greeting', expectedRoute: 'GENERAL_ALLOWED' },
  { id: 'greet-en', question: 'hello', category: 'greeting', expectedRoute: 'GENERAL_ALLOWED' },
];
