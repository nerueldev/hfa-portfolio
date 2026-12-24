import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRagContext, CONTEXT_BUDGET } from './rag-context.ts';
import type { FaqMatch, VectorSearchMatch } from './rag.ts';

const filler = (length: number) => '일반 조항을 설명하는 문장입니다. '.repeat(200).slice(0, length);

const faq = (id: string, answer = '매월 말일까지 납부합니다.'): FaqMatch => ({
  id, category: '관리비', question: `질문 ${id}`, answer, keywords: null,
});

const chunk = (id: string, hit: string, before = 0, after = 0): VectorSearchMatch => ({
  id,
  document_id: `doc-${id}`,
  document_name: `${id}.pdf`,
  page_number: 1,
  section_title: null,
  content: hit,
  parent_content: `${filler(before)}${hit}${filler(after)}`,
  score: 0.9,
});

test('every returned chunk is in the context, even when all parents are long', () => {
  // The joined text used to be cut at 1,800 chars, so the 2nd and 3rd documents were shown
  // as sources although the model never received them.
  const matches = [
    chunk('관리규약', '관리비는 25일까지 납부한다.', 1200, 500),
    chunk('자동이체', '자동이체는 다음 달부터 적용된다.', 1200, 500),
    chunk('연체료', '연체료는 월 2퍼센트로 계산한다.', 1200, 500),
  ];
  const context = buildRagContext([], matches);

  assert.deepEqual(context.chunks.map((c) => c.id), ['관리규약', '자동이체', '연체료']);
  context.chunks.forEach((c, i) => {
    assert.ok(context.text.includes(`[${i + 1}] 문서: ${c.document_name}`));
    assert.ok(context.text.includes(c.content), `${c.id}: the excerpt on the card must be readable by the model`);
  });
  assert.ok(context.text.length <= CONTEXT_BUDGET);
});

test('a hit at the end of its parent survives, and spare budget goes to its surroundings', () => {
  const context = buildRagContext([], [chunk('규약', '연체료는 월 2퍼센트다.', 3000)]);
  assert.ok(context.text.endsWith('연체료는 월 2퍼센트다.'));
  assert.ok(context.text.includes('…'));
  assert.ok(context.text.length > CONTEXT_BUDGET - 10 && context.text.length <= CONTEXT_BUDGET);
});

test('short parents are sent whole and numbered FAQ-first', () => {
  const context = buildRagContext([faq('1')], [chunk('규약', '말일에 납부한다.', 20, 20)]);
  assert.ok(context.text.startsWith('[1] 자주 묻는 질문(FAQ): 질문 1\n답변: 매월 말일까지 납부합니다.'));
  assert.ok(context.text.includes(`[2] 문서: 규약.pdf\n${filler(20)}말일에 납부한다.${filler(20)}`));
});

test('evidence that does not fit is left out and the numbering closes the gap', () => {
  const context = buildRagContext([faq('1', filler(1200)), faq('2', filler(1200))], [chunk('규약', '말일에 납부한다.')]);
  assert.deepEqual(context.faqs.map((f) => f.id), ['1']);
  assert.deepEqual(context.chunks.map((c) => c.id), ['규약']);
  assert.ok(context.text.includes('[2] 문서: 규약.pdf'));
  assert.ok(!context.text.includes('질문 2'));
});

test('a single oversized FAQ is shortened on the card exactly as the model sees it', () => {
  const context = buildRagContext([faq('1', filler(3000))], []);
  assert.equal(context.text.length, CONTEXT_BUDGET);
  assert.ok(context.faqs[0].answer.length < CONTEXT_BUDGET);
  assert.ok(context.text.endsWith(context.faqs[0].answer));
});

test('two hits from one parent do not spend the budget on the same text twice', () => {
  const parent = `${filler(300)}첫 번째 근거.${filler(300)}두 번째 근거.${filler(300)}`;
  const context = buildRagContext([], ['첫 번째 근거.', '두 번째 근거.'].map((hit, i) => ({
    ...chunk(`c${i}`, hit), parent_content: parent,
  })));
  assert.ok(context.text.includes(parent));
  assert.ok(context.text.endsWith('문서: c1.pdf\n두 번째 근거.'));
});

test('no evidence gives an empty context', () => {
  assert.deepEqual(buildRagContext([], []), { text: '', faqs: [], chunks: [] });
});
