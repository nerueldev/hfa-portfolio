import test from 'node:test';
import assert from 'node:assert/strict';
import { citedSourceIndices, linkCitations, parseCitationHref } from './citations.ts';

test('linkCitations links valid single and grouped markers', () => {
  assert.equal(
    linkCitations('관리비는 25일까지 납부합니다 [1]. 연체료가 부과됩니다 [1, 2].', 2),
    '관리비는 25일까지 납부합니다 [1](#cite-1). 연체료가 부과됩니다 [1](#cite-1)[2](#cite-2).',
  );
});

test('linkCitations leaves out-of-range markers, existing links, escapes and code untouched', () => {
  const input = '없는 번호 [3], 링크 [1](https://example.com), 이스케이프 \\[1], 코드 `[1]`, 메뉴 [관리비]';
  assert.equal(linkCitations(input, 2), input);
  assert.equal(linkCitations('근거 [1]', 0), '근거 [1]');
});

test('citedSourceIndices returns unique sorted in-range indices', () => {
  assert.deepEqual(citedSourceIndices('A [2]. B [1, 2]. C [9]. ```[3]```', 3), [1, 2]);
});

test('parseCitationHref only accepts generated anchors', () => {
  assert.equal(parseCitationHref('#cite-2'), 2);
  assert.equal(parseCitationHref('https://example.com/#cite-2'), null);
  assert.equal(parseCitationHref(undefined), null);
});
