import test from 'node:test';
import assert from 'node:assert/strict';
import { performPdfOcr } from './ocr.ts';

test('performPdfOcr sends API key via x-goog-api-key header rather than query string', async () => {
  const prevFetch = globalThis.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'dummy-ocr-key';

  let calledUrl = '';
  let headerKey = '';
  globalThis.fetch = async (input, init) => {
    calledUrl = String(input);
    headerKey = new Headers(init?.headers).get('x-goog-api-key') ?? '';
    return Response.json({
      candidates: [{ content: { parts: [{ text: '추출된 텍스트' }] } }],
    });
  };

  try {
    const res = await performPdfOcr(new Uint8Array([1, 2, 3]).buffer, 5000);
    assert.deepEqual(res, { text: '추출된 텍스트', ocrUsed: true });
    assert.equal(headerKey, 'dummy-ocr-key');
    assert.equal(calledUrl.includes('key='), false);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});
