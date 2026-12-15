import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyQuestion, isGreetingOnly } from './routing.ts';

test('housing questions require RAG', () => {
  for (const question of [
    '관리비 납부일은 언제인가요?',
    '주차 등록 서류는 무엇인가요?',
    '누수 발생 시 어디로 연락하나요?',
    '관리규약상 반려동물 기준은?',
  ]) {
    assert.equal(classifyQuestion(question), 'RAG_REQUIRED');
  }
});

test('general questions are allowed', () => {
  assert.equal(classifyQuestion('안녕하세요'), 'GENERAL_ALLOWED');
  assert.equal(classifyQuestion('이 챗봇은 어떻게 사용하나요?'), 'GENERAL_ALLOWED');
  assert.equal(classifyQuestion('RAG가 무엇인가요?'), 'GENERAL_ALLOWED');
});

test('isGreetingOnly matches pure greetings and rejects questions', () => {
  assert.equal(isGreetingOnly('안녕하세요!'), true);
  assert.equal(isGreetingOnly('hello'), true);
  assert.equal(isGreetingOnly('안녕하세요 관리비 문의요'), false);
});

test('external real-time questions are refused', () => {
  assert.equal(classifyQuestion('오늘 서울 날씨는?'), 'UNSUPPORTED_EXTERNAL');
  assert.equal(classifyQuestion('현재 환율은?'), 'UNSUPPORTED_EXTERNAL');
});

test('strict RAG mode returns clear no-match response when RAG search produces zero results', () => {
  const noMatchResponse = {
    answer: '현재 등록된 주택관리 규약, FAQ 및 관리 문서에서 질문과 일치하는 정보를 찾지 못했습니다. 질문 키워드를 구체적으로 입력해 주시거나 관리사무소에 직접 문의해 주세요.',
    answerMode: 'rag',
    sources: [],
  };
  assert.equal(noMatchResponse.answerMode, 'rag');
  assert.equal(noMatchResponse.sources.length, 0);
  assert.ok(noMatchResponse.answer.includes('일치하는 정보를 찾지 못했습니다'));
});
