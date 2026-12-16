import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRagContext,
  buildRagPrompt,
  formatRagSources,
  toSearchResults,
  type FaqMatch,
  type VectorSearchMatch,
} from './rag.ts';

const sampleFaq: FaqMatch = {
  id: '1',
  category: '관리비',
  question: '관리비 납부일은 언제인가요?',
  answer: '매월 말일까지 납부합니다.',
  keywords: '관리비,납부일',
};

const sampleVector: VectorSearchMatch = {
  id: 'chunk-1',
  document_id: 'doc-1',
  document_name: '관리규약.pdf',
  page_number: 3,
  section_title: '제2조',
  content: '관리비는 매월 말일 납부한다.',
  parent_content: '제2조 (관리비) 관리비는 매월 말일 납부한다.',
  score: 0.91,
};

test('buildRagContext combines FAQ and vector matches within the 1800-char budget', () => {
  const ctx = buildRagContext([sampleFaq], [sampleVector]);
  assert.ok(ctx.includes('관리비 납부일은 언제인가요?'));
  assert.ok(ctx.includes('제2조 (관리비)'));
  assert.ok(ctx.length <= 1800);
  // Context items are numbered in the same order as `sources` so [n] citations line up.
  assert.ok(ctx.startsWith('[1] 자주 묻는 질문(FAQ)'));
  assert.ok(ctx.includes('[2] 문서: 관리규약.pdf'));
});

test('buildRagPrompt asks the model to cite sources with [n] markers', () => {
  const prompt = buildRagPrompt({ context: '[1] 참고', historyText: '', message: '질문' });
  assert.ok(prompt.includes('[1], [2]처럼'));
});


test('buildRagPrompt includes context, optional history, and question', () => {
  const prompt = buildRagPrompt({
    context: '참고 내용',
    historyText: 'user: 안녕',
    message: '관리비 언제 내나요?',
  });
  assert.ok(prompt.includes('[참고 데이터베이스/문서]:\n참고 내용'));
  assert.ok(prompt.includes('[이전 대화]:\nuser: 안녕'));
  assert.ok(prompt.includes('[질문]: 관리비 언제 내나요?'));
});

test('formatRagSources and toSearchResults preserve API response shapes', () => {
  const sources = formatRagSources([sampleFaq], [sampleVector]);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].documentId, 'faq-1');
  assert.equal(sources[1].chunkId, 'chunk-1');

  const results = toSearchResults([
    sampleVector,
    { ...sampleVector, id: 'chunk-low', score: 0.72 },
  ]);
  assert.equal(results.length, 1);
  assert.equal(results[0].documentName, '관리규약.pdf');
  assert.equal(results[0].score, 0.91);
});
