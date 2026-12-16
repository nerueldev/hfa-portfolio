/**
 * Pure metric computation for the offline RAG evaluation (`npm run eval`).
 */
import type { QuestionRoute } from '@/lib/routing';
import type { EvalCase } from './dataset';

export type EvalObservation = {
  case: EvalCase;
  route: QuestionRoute;
  /** Source ids used as answer context, in citation order. */
  retrieved: string[];
  latencyMs?: number;
};

export type CaseVerdict = {
  id: string;
  question: string;
  category: EvalCase['category'];
  routeOk: boolean;
  /** 1-based rank of the first correct source, null when none was retrieved. */
  firstHitRank: number | null;
  /** Correct behaviour for the category: grounded hit, clean refusal, or correct short-circuit. */
  pass: boolean;
  retrieved: string[];
};

export type EvalReport = {
  total: number;
  routingAccuracy: number;
  answerable: { count: number; hitAt1: number; hitAt3: number; mrr: number; falseRefusal: number };
  unanswerable: { count: number; correctRefusal: number };
  passRate: number;
  latency?: { p50: number; p95: number };
  verdicts: CaseVerdict[];
};

const ratio = (num: number, den: number) => (den === 0 ? 0 : num / den);

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function judge(obs: EvalObservation): CaseVerdict {
  const { case: c, route, retrieved } = obs;
  const routeOk = route === c.expectedRoute;
  const rankIdx = c.expected ? retrieved.findIndex((id) => c.expected!.includes(id)) : -1;
  const firstHitRank = rankIdx === -1 ? null : rankIdx + 1;

  let pass: boolean;
  if (c.category === 'answerable') pass = routeOk && firstHitRank !== null;
  else if (c.category === 'unanswerable') pass = routeOk && retrieved.length === 0;
  else pass = routeOk && retrieved.length === 0;

  return { id: c.id, question: c.question, category: c.category, routeOk, firstHitRank, pass, retrieved };
}

export function computeReport(observations: EvalObservation[]): EvalReport {
  const verdicts = observations.map(judge);
  const answerable = verdicts.filter((v) => v.category === 'answerable');
  const unanswerable = verdicts.filter((v) => v.category === 'unanswerable');
  const latencies = observations.map((o) => o.latencyMs).filter((v): v is number => typeof v === 'number');

  return {
    total: verdicts.length,
    routingAccuracy: ratio(verdicts.filter((v) => v.routeOk).length, verdicts.length),
    answerable: {
      count: answerable.length,
      hitAt1: ratio(answerable.filter((v) => v.firstHitRank === 1).length, answerable.length),
      hitAt3: ratio(answerable.filter((v) => v.firstHitRank !== null && v.firstHitRank <= 3).length, answerable.length),
      mrr: ratio(answerable.reduce((sum, v) => sum + (v.firstHitRank ? 1 / v.firstHitRank : 0), 0), answerable.length),
      falseRefusal: ratio(answerable.filter((v) => v.retrieved.length === 0).length, answerable.length),
    },
    unanswerable: {
      count: unanswerable.length,
      correctRefusal: ratio(unanswerable.filter((v) => v.retrieved.length === 0).length, unanswerable.length),
    },
    passRate: ratio(verdicts.filter((v) => v.pass).length, verdicts.length),
    ...(latencies.length ? { latency: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) } } : {}),
    verdicts,
  };
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export function formatReportMarkdown(report: EvalReport, title: string): string {
  const lines = [
    `### ${title}`,
    '',
    '| 지표 | 값 |',
    '| --- | --- |',
    `| 전체 케이스 | ${report.total} |`,
    `| 질문 라우팅 정확도 | ${pct(report.routingAccuracy)} |`,
    `| 근거 검색 Hit@1 (답변 가능 ${report.answerable.count}건) | ${pct(report.answerable.hitAt1)} |`,
    `| 근거 검색 Hit@3 | ${pct(report.answerable.hitAt3)} |`,
    `| MRR | ${report.answerable.mrr.toFixed(3)} |`,
    `| 오거절률 (답변 가능한데 근거 없음 처리) | ${pct(report.answerable.falseRefusal)} |`,
    `| 무근거 질문 거절률 (${report.unanswerable.count}건) | ${pct(report.unanswerable.correctRefusal)} |`,
    `| 케이스 통과율 | ${pct(report.passRate)} |`,
    ...(report.latency ? [`| 응답 지연 p50 / p95 | ${report.latency.p50}ms / ${report.latency.p95}ms |`] : []),
    '',
    '<details><summary>케이스별 결과</summary>',
    '',
    '| 결과 | 분류 | 질문 | 첫 정답 순위 | 사용된 근거 |',
    '| :---: | --- | --- | :---: | --- |',
    ...report.verdicts.map((v) =>
      `| ${v.pass ? '✅' : '❌'} | ${v.category} | ${v.question} | ${v.firstHitRank ?? '—'} | ${v.retrieved.join(', ') || '없음'} |`,
    ),
    '',
    '</details>',
  ];
  return lines.join('\n');
}
