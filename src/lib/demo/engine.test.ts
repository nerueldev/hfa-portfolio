import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteDemoDocument,
  getDemoDocuments,
  getDemoOverview,
  isDemoAdminAuthenticated,
  loginDemoAdmin,
  reprocessDemoDocument,
  resetDemoState,
  runDemoChat,
  runDemoSearch,
  uploadDemoDocument,
} from './engine.ts';

test('runDemoChat handles greetings, external info refusal, grounded FAQ matches, and strict no-match', () => {
  resetDemoState();

  const greet = runDemoChat('안녕하세요');
  assert.equal(greet.answerMode, 'general');
  assert.equal(greet.sources.length, 0);

  const external = runDemoChat('오늘 서울 날씨는?');
  assert.equal(external.answerMode, 'external_required');
  assert.equal(external.sources.length, 0);

  const fee = runDemoChat('관리비 납부일은 언제인가요?');
  assert.equal(fee.answerMode, 'rag');
  assert.ok(fee.answer.includes('25일'));
  assert.ok(fee.answer.includes('인터랙티브 데모 안내'));
  assert.ok(fee.sources.length >= 1);

  // Citations and trace line up with the sources array.
  assert.ok(fee.answer.includes('[1]'));
  assert.equal(fee.trace.mode, 'demo');
  assert.equal(fee.trace.outcome, 'answered');
  const used = fee.trace.candidates.filter((c) => c.status === 'used');
  assert.equal(used.length, fee.sources.length);
  assert.deepEqual(used.map((c) => c.citation), fee.sources.map((_, i) => i + 1));
  assert.equal(external.trace.outcome, 'external_blocked');

  const miss = runDemoChat('우주정거장 도킹 절차 알려줘');
  assert.equal(miss.answerMode, 'rag');
  assert.equal(miss.sources.length, 0);
});

test('runDemoChat answers whether a dog is allowed, without unrelated noise rules', () => {
  resetDemoState();
  const { answer, sources } = runDemoChat('강아지 키워도 되나요?');
  assert.match(answer, /^반려동물은 .*키울 수 있습니다/);
  assert.ok(answer.includes('목줄'));
  assert.ok(!answer.includes('층간소음'));
  assert.ok(sources.every((s) => !s.excerpt?.includes('층간소음')));
});

test('runDemoSearch returns ranked synthetic results for housing keywords', () => {
  resetDemoState();
  const results = runDemoSearch('주차 등록');
  assert.ok(results.length >= 1);
  assert.ok(results[0].documentName.includes('주차'));
});

test('demo admin supports login, TXT upload indexing, reprocess, and delete in-memory', async () => {
  resetDemoState();
  assert.equal(isDemoAdminAuthenticated(), false);
  assert.equal(loginDemoAdmin(''), false);
  assert.equal(loginDemoAdmin('demo-admin'), true);
  assert.equal(isDemoAdminAuthenticated(), true);

  const beforeOverview = getDemoOverview();
  assert.equal(beforeOverview.totalDocuments, 4);
  assert.equal(beforeOverview.errorDocuments, 1);

  // Reprocess the error sample document
  assert.equal(reprocessDemoDocument('demo-doc-4'), true);
  assert.equal(getDemoOverview().errorDocuments, 0);

  // Upload a synthetic TXT file and verify it becomes searchable
  const uploadRes = await uploadDemoDocument({
    name: '전기차충전안내.txt',
    size: 120,
    type: 'text/plain',
    text: async () => '지하 2층 전기차 충전소는 오전 6시부터 오후 11시까지 이용할 수 있습니다.',
  });
  assert.equal(uploadRes.ok, true);
  if (!uploadRes.ok) return;

  const found = runDemoSearch('전기차 충전소');
  assert.ok(found.some((r) => r.documentName === '전기차충전안내.txt'));

  // Delete uploaded document and verify cleanup
  assert.equal(deleteDemoDocument(uploadRes.document.id), true);
  assert.equal(getDemoDocuments().some((d) => d.id === uploadRes.document.id), false);
});
