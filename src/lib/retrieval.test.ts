import test from 'node:test';
import assert from 'node:assert/strict';
import { extractKeywords, filterByRelevance, partitionByRelevance, rankFaqs, similarityThreshold } from './retrieval.ts';

test('extractKeywords drops question words and strips particles', () => {
  assert.deepEqual(extractKeywords('엘리베이터에서 반려동물은 어떻게 해야 하나요?'), ['엘리베이터', '반려동물']);
  // Interrogatives with any ending are dropped (they matched unrelated FAQ questions in the eval).
  assert.deepEqual(extractKeywords('관리비 납부일은 언제인가요?'), ['관리비', '납부일']);
  assert.deepEqual(extractKeywords('장기수선충당금은 세대당 얼마인가요?'), ['장기수선충당금', '세대당']);
});

test('filterByRelevance keeps only matches close to the best score', () => {
  const kept = filterByRelevance([
    { id: 'a', score: 0.89 },
    { id: 'b', score: 0.88 },
    { id: 'c', score: 0.79 },
  ]);
  assert.deepEqual(kept.map((m) => m.id), ['a', 'b']);
  assert.equal(filterByRelevance([]).length, 0);
});

test('partitionByRelevance reports kept, dropped and the effective cutoff', () => {
  const { kept, dropped, cutoff } = partitionByRelevance([
    { id: 'a', score: 0.89 },
    { id: 'b', score: 0.86 },
    { id: 'c', score: 0.85 },
  ]);
  // 0.89 - 0.03 is rounded so floating-point noise never drops a match sitting exactly on the cutoff.
  assert.equal(cutoff, 0.86);
  assert.deepEqual(kept.map((m) => m.id), ['a', 'b']);
  assert.deepEqual(dropped.map((m) => m.id), ['c']);
  assert.deepEqual(partitionByRelevance([]), { kept: [], dropped: [], cutoff: null });
});

test('rankFaqs sorts by keyword score and marks used, over-limit and low-score rows', () => {
  const faqs = [
    { id: '1', question: '주차 등록', answer: '', keywords: '' },
    { id: '2', question: '관리비 납부', answer: '관리비 자동이체', keywords: '관리비' },
    { id: '3', question: '관리비 연체', answer: '', keywords: '' },
    { id: '4', question: '관리비 고지서', answer: '', keywords: '' },
    { id: '5', question: '분리수거', answer: '납부 안내', keywords: '' },
  ];
  const ranked = rankFaqs(faqs, ['관리비', '납부'], { minScore: 2, limit: 2 });
  assert.deepEqual(
    ranked.map((r) => [r.faq.id, r.score, r.status]),
    [
      ['2', 5, 'used'],
      ['3', 2, 'used'],
      ['4', 2, 'over_limit'],
      ['5', 1, 'below_min_score'],
    ],
  );
});

test('similarityThreshold defaults to 0.8 and honours valid overrides', () => {
  const prev = process.env.RAG_SIMILARITY_THRESHOLD;
  delete process.env.RAG_SIMILARITY_THRESHOLD;
  assert.equal(similarityThreshold(), 0.8);
  process.env.RAG_SIMILARITY_THRESHOLD = '0.75';
  assert.equal(similarityThreshold(), 0.75);
  process.env.RAG_SIMILARITY_THRESHOLD = 'abc';
  assert.equal(similarityThreshold(), 0.8);
  if (prev === undefined) delete process.env.RAG_SIMILARITY_THRESHOLD;
  else process.env.RAG_SIMILARITY_THRESHOLD = prev;
});
