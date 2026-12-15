import test from 'node:test';
import assert from 'node:assert/strict';
import { extractKeywords, filterByRelevance, similarityThreshold } from './retrieval.ts';

test('extractKeywords drops question words and strips particles', () => {
  assert.deepEqual(extractKeywords('엘리베이터에서 반려동물은 어떻게 해야 하나요?'), ['엘리베이터', '반려동물']);
  assert.deepEqual(extractKeywords('관리비 납부일은 언제인가요?'), ['관리비', '납부일', '언제인가요']);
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
