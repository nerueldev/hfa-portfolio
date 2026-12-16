/**
 * Thin wrapper around Groq Chat Completions API.
 * API Endpoint: https://api.groq.com/openai/v1/chat/completions
 * Recommended Model: qwen/qwen3.8-27b
 */

import { createSseParser } from '@/lib/sse';

export type GroqConfig = {
  GROQ_API_KEY?: string;
  GROQ_CHAT_MODEL?: string;
};

const DEFAULT_MODEL = 'qwen/qwen3.8-27b';

function resolveConfig(conf?: GroqConfig) {
  return {
    apiKey: conf?.GROQ_API_KEY || process.env.GROQ_API_KEY,
    model: conf?.GROQ_CHAT_MODEL || process.env.GROQ_CHAT_MODEL || DEFAULT_MODEL,
  };
}

type ChatResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message: string;
  };
};

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const SYSTEM_PROMPT =
  '당신은 아파트 생활 및 주택관리 AI 도우미입니다. 한자(漢字)나 중국어를 절대 사용하지 마시고 100% 순수 한국어(한글)로 자연스럽게 답변하세요. 문장이 도중에 끊기지 않도록 완전한 문장으로 마무리하세요.';
const HAN_CHARACTERS = /[\u4e00-\u9fa5]/g;

function candidateModels(primaryModel: string) {
  return [
    primaryModel,
    DEFAULT_MODEL,
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'llama-3.3-70b-versatile',
  ].filter((m, i, arr) => arr.indexOf(m) === i);
}

/** POST one completion request; retries once without reasoning options if the model rejects them. */
async function requestCompletion(params: {
  model: string;
  apiKey: string;
  prompt: string;
  signal: AbortSignal;
  stream: boolean;
}): Promise<Response> {
  const { model, apiKey, prompt, signal, stream } = params;
  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ],
    max_completion_tokens: 1024,
    temperature: 0.2,
    ...(stream ? { stream: true } : {}),
  };

  // Reasoning models: hide reasoning / keep it short so the answer fits the token budget
  if (model.includes('qwen') || model.includes('qwq')) {
    payload.reasoning_format = 'hidden';
  } else if (model.includes('gpt-oss')) {
    payload.reasoning_effort = 'low';
  }

  const send = () =>
    fetch(GROQ_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
      signal,
    });

  let resp = await send();
  // Fallback if a reasoning parameter is rejected
  if (!resp.ok && resp.status === 400 && (payload.reasoning_format || payload.reasoning_effort)) {
    delete payload.reasoning_format;
    delete payload.reasoning_effort;
    resp = await send();
  }
  return resp;
}

function toError(error: unknown, timeoutMs: number, model: string): Error {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new Error(`Groq request timed out after ${timeoutMs}ms (${model})`);
  }
  return error instanceof Error ? error : new Error(String(error));
}

export async function generate(
  prompt: string,
  conf?: GroqConfig,
  timeoutMs = 15000
): Promise<string> {
  const { apiKey, model: primaryModel } = resolveConfig(conf);
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  let lastError: Error | null = null;

  for (const model of candidateModels(primaryModel)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const resp = await requestCompletion({ model, apiKey, prompt, signal: controller.signal, stream: false });

      // If 429 Rate Limit, log warning and fallback to next model
      if (resp.status === 429) {
        const errText = await resp.text();
        console.warn(`Groq model ${model} hit 429 rate limit. Trying fallback model... (${errText.slice(0, 100)})`);
        lastError = new Error(`Groq 429 rate limit on ${model}`);
        continue;
      }

      if (!resp.ok) {
        const errText = (await resp.text()).slice(0, 300);
        throw new Error(`Groq generate failed (${model}): ${resp.status} ${errText}`);
      }

      const json = (await resp.json()) as ChatResponse;
      if (json.error) {
        throw new Error(`Groq API error (${model}): ${json.error.message}`);
      }

      const answer = json.choices?.[0]?.message?.content;
      if (!answer) {
        throw new Error(`Groq returned no content (${model})`);
      }

      // Sanitize any accidental Chinese characters (Hanja)
      return answer.replace(HAN_CHARACTERS, '').trim();
    } catch (error) {
      lastError = toError(error, timeoutMs, model);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('All Groq candidate models failed');
}

type StreamChunk = { choices?: Array<{ delta?: { content?: string } }>; error?: { message: string } };

/**
 * Streaming variant of `generate`: yields answer text deltas as Groq produces them.
 * Model fallback (429 / errors) only happens before the first token; once text has been
 * yielded, a failure is surfaced to the caller instead of silently switching models.
 */
export async function* generateStream(
  prompt: string,
  conf?: GroqConfig,
  timeoutMs = 45000,
): AsyncGenerator<string, void, undefined> {
  const { apiKey, model: primaryModel } = resolveConfig(conf);
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  let lastError: Error | null = null;

  for (const model of candidateModels(primaryModel)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let yielded = false;

    try {
      const resp = await requestCompletion({ model, apiKey, prompt, signal: controller.signal, stream: true });
      if (resp.status === 429) {
        console.warn(`Groq model ${model} hit 429 rate limit while streaming. Trying fallback model...`);
        lastError = new Error(`Groq 429 rate limit on ${model}`);
        continue;
      }
      if (!resp.ok || !resp.body) {
        const errText = (await resp.text()).slice(0, 300);
        throw new Error(`Groq stream failed (${model}): ${resp.status} ${errText}`);
      }

      const queue: string[] = [];
      let finished = false;
      let streamError: Error | null = null;
      const parser = createSseParser(({ data }) => {
        if (data === '[DONE]') {
          finished = true;
          return;
        }
        try {
          const chunk = JSON.parse(data) as StreamChunk;
          if (chunk.error) streamError = new Error(`Groq API error (${model}): ${chunk.error.message}`);
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) queue.push(text);
        } catch {
          // Ignore malformed keep-alive lines.
        }
      });

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        parser.push(decoder.decode(value, { stream: true }));
        if (streamError) throw streamError;
        while (queue.length > 0) {
          let text = (queue.shift() ?? '').replace(HAN_CHARACTERS, '');
          if (!yielded) text = text.trimStart();
          if (!text) continue;
          yielded = true;
          yield text;
        }
      }
      parser.flush();
      for (const rest of queue) {
        const text = rest.replace(HAN_CHARACTERS, '');
        if (text) {
          yielded = true;
          yield text;
        }
      }

      if (!yielded) throw new Error(`Groq returned no content (${model})`);
      return;
    } catch (error) {
      const err = toError(error, timeoutMs, model);
      if (yielded) throw err;
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('All Groq candidate models failed');
}
