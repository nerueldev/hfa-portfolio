import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, generateStream } from './groq.ts';

test('generate sends a chat completion request and removes Han characters from the answer', async () => {
  const previousFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  let authorization = '';
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    authorization = new Headers(init?.headers).get('authorization') ?? '';
    return Response.json({ choices: [{ message: { content: '관리 안내입니다 漢字' } }] });
  };

  try {
    const answer = await generate('관리비 질문', {
      GROQ_API_KEY: 'test-api-key',
      GROQ_CHAT_MODEL: 'llama-3.3-70b-versatile',
    });
    assert.equal(answer, '관리 안내입니다');
    assert.equal(authorization, 'Bearer test-api-key');
    assert.equal(requestBody?.model, 'llama-3.3-70b-versatile');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('generate retries without an unsupported reasoning option', async () => {
  const previousFetch = globalThis.fetch;
  const requestBodies: Record<string, unknown>[] = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    requestBodies.push(body);
    if (requestBodies.length === 1) return new Response('unsupported reasoning_format', { status: 400 });
    return Response.json({ choices: [{ message: { content: '정상 답변입니다.' } }] });
  };

  try {
    const answer = await generate('질문', { GROQ_API_KEY: 'test-api-key', GROQ_CHAT_MODEL: 'qwen/qwen3.8-27b' });
    assert.equal(answer, '정상 답변입니다.');
    assert.equal(requestBodies.length, 2);
    assert.equal(requestBodies[0].reasoning_format, 'hidden');
    assert.equal(Object.hasOwn(requestBodies[1], 'reasoning_format'), false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('generate rejects calls without an API key', async () => {
  // Isolate from the host environment so a configured key never triggers a real request.
  const previousKey = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    await assert.rejects(generate('질문', { GROQ_API_KEY: '' }), /GROQ_API_KEY is not configured/);
  } finally {
    if (previousKey !== undefined) process.env.GROQ_API_KEY = previousKey;
  }
});

function sseResponse(lines: string[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(line));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

test('generateStream yields deltas, strips Han characters and requests stream mode', async () => {
  const previousFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return sseResponse([
      'data: {"choices":[{"delta":{"content":"  관리비는"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":" 25일 漢"}}]}\n\ndata: {"choices":[{"delta":{}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"까지입니다 [1]"}}]}\n\ndata: [DONE]\n\n',
    ]);
  };

  try {
    const parts: string[] = [];
    for await (const text of generateStream('질문', { GROQ_API_KEY: 'k', GROQ_CHAT_MODEL: 'llama-3.3-70b-versatile' })) parts.push(text);
    assert.equal(parts.join(''), '관리비는 25일 까지입니다 [1]');
    assert.equal(requestBody?.stream, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('generateStream falls back to the next model on 429 before the first token', async () => {
  const previousFetch = globalThis.fetch;
  const models: unknown[] = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    models.push(body.model);
    if (models.length === 1) return new Response('rate limited', { status: 429 });
    return sseResponse(['data: {"choices":[{"delta":{"content":"대체 모델 답변"}}]}\n\ndata: [DONE]\n\n']);
  };
  const warn = console.warn;
  console.warn = () => {};

  try {
    const parts: string[] = [];
    for await (const text of generateStream('질문', { GROQ_API_KEY: 'k', GROQ_CHAT_MODEL: 'llama-3.3-70b-versatile' })) parts.push(text);
    assert.equal(parts.join(''), '대체 모델 답변');
    assert.equal(models.length, 2);
    assert.notEqual(models[0], models[1]);
  } finally {
    globalThis.fetch = previousFetch;
    console.warn = warn;
  }
});
