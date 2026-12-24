import { ChevronRight, Route } from "lucide-react";
import type { QuestionRoute } from "@/lib/routing";
import type { RetrievalTrace, TraceCandidate, TraceCandidateStatus, TraceOutcome } from "@/lib/trace";

const ROUTE_LABEL: Record<QuestionRoute, string> = {
  RAG_REQUIRED: "문서 검색 필요",
  GENERAL_ALLOWED: "일반 안내",
  UNSUPPORTED_EXTERNAL: "실시간 외부 정보 · 차단",
};

const OUTCOME_LABEL: Record<TraceOutcome, string> = {
  answered: "근거 기반 답변",
  no_evidence: "근거 없음 · 추측 답변 대신 안내",
  external_blocked: "검색 없이 거절",
  greeting: "검색 없이 인사 응답",
};

const STATUS_LABEL: Record<TraceCandidateStatus, string> = {
  used: "사용",
  below_margin: "마진 미달",
  over_limit: "개수 초과",
  over_budget: "분량 초과",
  below_min_score: "점수 미달",
};

// Chunk similarities live in a narrow band (≈0.75–0.95 for multilingual-e5), so the bar
// stretches that band instead of 0–1 to make the gaps the relevance filter relies on visible.
const BAR_MIN = 0.7;
const BAR_MAX = 1;

function barWidth(candidate: TraceCandidate, maxFaqScore: number) {
  if (candidate.kind === "faq") return maxFaqScore > 0 ? candidate.score / maxFaqScore : 0;
  return Math.min(1, Math.max(0, (candidate.score - BAR_MIN) / (BAR_MAX - BAR_MIN)));
}

function formatMs(ms?: number) {
  if (ms === undefined) return null;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

export function RetrievalTracePanel({
  trace,
  onCitationClick,
}: {
  trace: RetrievalTrace;
  onCitationClick?: (index: number) => void;
}) {
  const used = trace.candidates.filter((c) => c.status === "used").length;
  const maxFaqScore = Math.max(0, ...trace.candidates.filter((c) => c.kind === "faq").map((c) => c.score));
  const retrieval = formatMs(trace.timings?.retrievalMs);
  const generation = formatMs(trace.timings?.generationMs);

  const summary = [
    trace.candidates.length > 0 ? `후보 ${trace.candidates.length}개 중 ${used}개 사용` : OUTCOME_LABEL[trace.outcome],
    retrieval && `검색 ${retrieval}`,
    generation && `생성 ${generation}`,
  ].filter(Boolean).join(" · ");

  return (
    <details className="group/trace mt-3 rounded-lg border border-zinc-200 bg-zinc-50/60 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-zinc-600 marker:hidden hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white [&::-webkit-details-marker]:hidden">
        <ChevronRight size={14} className="shrink-0 transition-transform group-open/trace:rotate-90" />
        <Route size={13} className="shrink-0 text-primary dark:text-emerald-400" />
        <span className="shrink-0 whitespace-nowrap font-medium">검색 과정 보기</span>
        <span className="truncate text-zinc-400 dark:text-zinc-500">{summary}</span>
      </summary>

      <div className="space-y-3 border-t border-zinc-200 px-3 pb-3 pt-3 dark:border-zinc-800">
        <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5">
          <dt className="text-zinc-400 dark:text-zinc-500">질문 분류</dt>
          <dd className="font-medium text-zinc-700 dark:text-zinc-200">
            {ROUTE_LABEL[trace.route]} <span className="font-mono font-normal text-zinc-400">({trace.route})</span>
          </dd>
          <dt className="text-zinc-400 dark:text-zinc-500">결과</dt>
          <dd className="text-zinc-700 dark:text-zinc-200">{OUTCOME_LABEL[trace.outcome]}</dd>
          {trace.keywords.length > 0 && (
            <>
              <dt className="text-zinc-400 dark:text-zinc-500">키워드</dt>
              <dd className="flex flex-wrap gap-1">
                {trace.keywords.map((k) => (
                  <span key={k} className="rounded bg-white px-1.5 py-0.5 text-zinc-600 ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700">{k}</span>
                ))}
              </dd>
            </>
          )}
          {trace.mode === "live" && trace.cutoff !== null && (
            <>
              <dt className="text-zinc-400 dark:text-zinc-500">유사도 기준</dt>
              <dd className="font-mono text-zinc-600 dark:text-zinc-300">
                하한 {trace.threshold?.toFixed(2)} · 최고점 − {trace.margin?.toFixed(2)} = {trace.cutoff.toFixed(3)}
              </dd>
            </>
          )}
        </dl>

        {trace.candidates.length > 0 && (
          <ol className="space-y-1.5">
            {trace.candidates.map((c) => {
              const usedRow = c.status === "used";
              return (
                <li key={`${c.kind}-${c.id}`} className={`grid grid-cols-[2rem,1fr,auto] items-center gap-2 rounded-md px-1.5 py-1 ${usedRow ? "" : "opacity-60"}`}>
                  {c.citation ? (
                    <button
                      type="button"
                      onClick={() => onCitationClick?.(c.citation!)}
                      className="rounded bg-primary/10 px-1 py-0.5 text-center font-semibold text-primary hover:bg-primary/20 dark:bg-emerald-500/15 dark:text-emerald-400"
                      aria-label={`출처 ${c.citation}번으로 이동`}
                    >
                      [{c.citation}]
                    </button>
                  ) : (
                    <span className="text-center text-zinc-300 dark:text-zinc-600">—</span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-zinc-700 dark:text-zinc-200">
                      <span className="mr-1.5 rounded bg-zinc-200/70 px-1 text-[10px] font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">{c.kind === "faq" ? "FAQ" : "문서"}</span>
                      {c.detail ?? c.label}
                    </p>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div
                        className={`h-full rounded-full ${usedRow ? "bg-primary dark:bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"}`}
                        style={{ width: `${Math.round(barWidth(c, maxFaqScore) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-zinc-700 dark:text-zinc-200">{c.kind === "faq" ? `${c.score}점` : c.score.toFixed(3)}</p>
                    <p className={usedRow ? "text-primary dark:text-emerald-400" : "text-zinc-400 dark:text-zinc-500"}>{STATUS_LABEL[c.status]}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <p className="leading-relaxed text-zinc-400 dark:text-zinc-500">
          {trace.mode === "demo"
            ? "데모 모드: 문서 점수는 키워드 적중 수를 0.78~0.94로 정규화한 의사 유사도이며, 실제 서비스는 384차원 e5 임베딩 코사인 유사도를 사용합니다."
            : "문서 점수는 e5 임베딩 코사인 유사도, FAQ 점수는 키워드 적중 점수(질문 2점·본문 1점)입니다. 상위 3개 청크와 FAQ 2개 중 답변 문맥(1,800자)에 실제로 들어간 것만 출처로 표시합니다."}
        </p>
      </div>
    </details>
  );
}
