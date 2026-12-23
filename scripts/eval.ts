// Offline RAG evaluation: `npm run eval` (demo corpus, no keys) or
// `npm run eval -- --target live --url http://localhost:3000 --dataset my-cases.json` against a running server.
// Writes a markdown report with --out <file>.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { runDemoChat, resetDemoState } from '@/lib/demo/engine';
import { DEMO_EVAL_SET, type EvalCase } from '@/lib/eval/dataset';
import { computeReport, formatReportMarkdown, type EvalObservation } from '@/lib/eval/metrics';
import type { AnswerMode, QuestionRoute } from '@/lib/routing';
import type { RetrievalTrace } from '@/lib/trace';
import type { Source } from '@/lib/types';

const { values } = parseArgs({
  options: {
    target: { type: 'string', default: 'demo' },
    url: { type: 'string', default: 'http://localhost:3000' },
    dataset: { type: 'string' },
    out: { type: 'string' },
    title: { type: 'string' },
  },
});

type ChatResult = { answerMode?: AnswerMode; sources?: Source[]; trace?: RetrievalTrace };

function routeOf(result: ChatResult): QuestionRoute {
  if (result.trace) return result.trace.route;
  if (result.answerMode === 'external_required') return 'UNSUPPORTED_EXTERNAL';
  if (result.answerMode === 'general') return 'GENERAL_ALLOWED';
  return 'RAG_REQUIRED';
}

function observe(c: EvalCase, result: ChatResult, latencyMs?: number): EvalObservation {
  // `sources` is ordered exactly like the [n] citations, so its chunk ids are the ranked context.
  return { case: c, route: routeOf(result), retrieved: (result.sources ?? []).map((s) => s.chunkId), latencyMs };
}

/** The server limits requests per client, so a long dataset waits for the next window instead of failing. */
async function askLive(question: string): Promise<{ resp: Response; latencyMs: number }> {
  for (;;) {
    const start = performance.now();
    const resp = await fetch(new URL('/api/chat', values.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: question }),
    });
    const latencyMs = Math.round(performance.now() - start);
    const retryAfter = Number(resp.headers.get('Retry-After'));
    if (resp.status !== 429 || !(retryAfter > 0)) return { resp, latencyMs };
    console.error(`Rate limited, waiting ${retryAfter}s`);
    await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
  }
}

async function runLive(cases: EvalCase[]): Promise<EvalObservation[]> {
  const observations: EvalObservation[] = [];
  for (const c of cases) {
    const { resp, latencyMs } = await askLive(c.question);
    if (!resp.ok) throw new Error(`${c.id}: HTTP ${resp.status} ${(await resp.text()).slice(0, 200)}`);
    observations.push(observe(c, (await resp.json()) as ChatResult, latencyMs));
  }
  return observations;
}

async function main() {
  const cases: EvalCase[] = values.dataset ? JSON.parse(readFileSync(values.dataset, 'utf8')) : DEMO_EVAL_SET;
  let observations: EvalObservation[];
  if (values.target === 'live') {
    observations = await runLive(cases);
  } else if (values.target === 'demo') {
    resetDemoState();
    observations = cases.map((c) => observe(c, runDemoChat(c.question)));
  } else {
    throw new Error(`Unknown --target ${values.target} (use demo or live)`);
  }

  const report = computeReport(observations);
  const title = values.title ?? (values.target === 'live' ? `실서비스 평가 (${values.url})` : '데모 코퍼스 평가 (키워드 검색기)');
  const markdown = formatReportMarkdown(report, title);
  console.log(markdown);
  if (values.out) {
    writeFileSync(values.out, `${markdown}\n`);
    console.log(`\nReport written to ${values.out}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
