import test from 'node:test';
import assert from 'node:assert/strict';
import { splitChildChunks, splitParentChunks } from './chunking_ext.ts';

test('splitParentChunks and splitChildChunks handle Korean text cleanly', () => {
  const koreanText = [
    '제1조 (목적) 본 규약은 아파트 관리 및 입주민의 쾌적한 주거환경 조성을 목적으로 합니다.',
    '제2조 (관리비 납부) 관리비는 매월 말일까지 지정된 계좌로 납부하여야 합니다.',
    '제3조 (주차 관리) 세대당 1대의 차량은 무료 등록이 가능하며, 추가 차량은 소정의 관리비가 부과됩니다.',
    '제4조 (시설물 보수) 공용부분 하자는 관리사무소로 접수해 주시기 바랍니다.',
  ].join('\n\n');

  const parents = splitParentChunks(koreanText);
  assert.ok(parents.length >= 1);
  assert.ok(parents[0].content.includes('제1조'));

  const children = splitChildChunks(parents);
  assert.ok(children.length >= 1);
  for (const child of children) {
    assert.ok(child.content.length > 0);
  }
});
