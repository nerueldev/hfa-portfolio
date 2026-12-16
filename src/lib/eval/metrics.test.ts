import test from 'node:test';
import assert from 'node:assert/strict';
import type { EvalCase } from './dataset.ts';
import { computeReport, formatReportMarkdown, percentile } from './metrics.ts';

const answerable = (id: string, expected: string[]): EvalCase => ({ id, question: id, category: 'answerable', expectedRoute: 'RAG_REQUIRED', expected });

test('computeReport scores hit@k, MRR, refusals and routing', () => {
  const report = computeReport([
    { case: answerable('a', ['x']), route: 'RAG_REQUIRED', retrieved: ['x', 'y'], latencyMs: 100 },
    { case: answerable('b', ['x']), route: 'RAG_REQUIRED', retrieved: ['y', 'z', 'x'], latencyMs: 300 },
    { case: answerable('c', ['x']), route: 'RAG_REQUIRED', retrieved: [], latencyMs: 200 },
    { case: { id: 'd', question: 'd', category: 'unanswerable', expectedRoute: 'RAG_REQUIRED' }, route: 'RAG_REQUIRED', retrieved: ['y'] },
    { case: { id: 'e', question: 'e', category: 'external', expectedRoute: 'UNSUPPORTED_EXTERNAL' }, route: 'RAG_REQUIRED', retrieved: [] },
  ]);

  assert.equal(report.total, 5);
  assert.equal(report.routingAccuracy, 4 / 5);
  assert.equal(report.answerable.hitAt1, 1 / 3);
  assert.equal(report.answerable.hitAt3, 2 / 3);
  assert.equal(report.answerable.mrr, (1 + 1 / 3) / 3);
  assert.equal(report.answerable.falseRefusal, 1 / 3);
  assert.equal(report.unanswerable.correctRefusal, 0);
  assert.equal(report.passRate, 2 / 5);
  assert.deepEqual(report.latency, { p50: 200, p95: 300 });
  assert.ok(formatReportMarkdown(report, 't').includes('| 근거 검색 Hit@3 | 66.7% |'));
});

test('percentile uses nearest-rank on sorted values', () => {
  assert.equal(percentile([5, 1, 3, 2, 4], 50), 3);
  assert.equal(percentile([5, 1, 3, 2, 4], 95), 5);
  assert.equal(percentile([], 50), 0);
});
