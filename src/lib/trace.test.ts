import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRetrievalTrace, usedCandidateIds } from './trace.ts';

test('buildRetrievalTrace numbers used candidates FAQ-first to match the sources order', () => {
  const trace = buildRetrievalTrace({
    mode: 'live',
    route: 'RAG_REQUIRED',
    keywords: ['관리비'],
    threshold: 0.8,
    margin: 0.03,
    cutoff: 0.86,
    faqs: [
      { id: 'faq-1', kind: 'faq', label: 'FAQ', score: 5, status: 'used' },
      { id: 'faq-2', kind: 'faq', label: 'FAQ', score: 1, status: 'below_min_score' },
    ],
    chunks: [
      { id: 'c-1', kind: 'chunk', label: '규약', score: 0.89, status: 'used' },
      { id: 'c-2', kind: 'chunk', label: '규약', score: 0.82, status: 'below_margin' },
    ],
  });
  assert.equal(trace.outcome, 'answered');
  assert.deepEqual(trace.candidates.map((c) => c.citation), [1, undefined, 2, undefined]);
  assert.deepEqual(usedCandidateIds(trace), ['faq-1', 'c-1']);
});

test('buildRetrievalTrace derives outcomes for short-circuit and empty retrievals', () => {
  assert.equal(buildRetrievalTrace({ mode: 'demo', route: 'UNSUPPORTED_EXTERNAL', keywords: [] }).outcome, 'external_blocked');
  assert.equal(buildRetrievalTrace({ mode: 'demo', route: 'GENERAL_ALLOWED', keywords: [] }).outcome, 'greeting');
  const empty = buildRetrievalTrace({
    mode: 'live',
    route: 'RAG_REQUIRED',
    keywords: ['우주'],
    chunks: [{ id: 'c', kind: 'chunk', label: 'x', score: 0.7, status: 'below_margin' }],
  });
  assert.equal(empty.outcome, 'no_evidence');
  assert.equal(empty.threshold, null);
});
