import test from 'node:test';
import assert from 'node:assert/strict';
import { createSseParser, encodeSseEvent, type SseEvent } from './sse.ts';

test('encodeSseEvent round-trips through the incremental parser across arbitrary chunk splits', () => {
  const wire =
    encodeSseEvent('meta', { sources: [], answerMode: 'rag' }) +
    encodeSseEvent('delta', { text: '관리비는\n매월' }) +
    encodeSseEvent('done', { ok: true });

  for (const size of [1, 3, 7, wire.length]) {
    const events: SseEvent[] = [];
    const parser = createSseParser((e) => events.push(e));
    for (let i = 0; i < wire.length; i += size) parser.push(wire.slice(i, i + size));
    parser.flush();
    assert.deepEqual(events.map((e) => e.event), ['meta', 'delta', 'done']);
    assert.equal(JSON.parse(events[1].data).text, '관리비는\n매월');
  }
});

test('createSseParser handles CRLF, comments, default event names and a trailing unterminated block', () => {
  const events: SseEvent[] = [];
  const parser = createSseParser((e) => events.push(e));
  parser.push(': keep-alive\r\n\r\ndata: {"a":1}\r\n\r\ndata: [DONE]');
  parser.flush();
  assert.deepEqual(events, [
    { event: 'message', data: '{"a":1}' },
    { event: 'message', data: '[DONE]' },
  ]);
});
