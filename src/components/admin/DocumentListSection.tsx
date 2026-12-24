"use client";

import { RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { formatFileType } from "@/lib/file-type";
import type { AdminDocumentItem, AdminOverview } from "@/lib/types";

const STATUS_LABELS: Record<string, string> = {
  UPLOADED: "업로드 완료 · 대기 중",
  PROCESSING: "문서 처리 중",
  PARSING: "문서 분석 중",
  CHUNKING: "문서 분할 중",
  EMBEDDING: "임베딩 생성 중",
  INDEXING: "검색 색인 중",
  READY: "처리 완료",
  ERROR: "처리 실패",
};

const STATUS_PROGRESS: Record<string, number> = {
  UPLOADED: 10,
  PROCESSING: 50,
  PARSING: 25,
  CHUNKING: 45,
  EMBEDDING: 65,
  INDEXING: 85,
  READY: 100,
  ERROR: 100,
};

type DocumentListSectionProps = {
  documents: AdminDocumentItem[];
  overview: AdminOverview | null;
  loading: boolean;
  onRefresh: () => void;
  onAction: (id: string, action: "reprocess" | "delete") => void;
};

export function DocumentListSection({
  documents,
  overview,
  loading,
  onRefresh,
  onAction,
}: DocumentListSectionProps) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">업로드한 문서</h3>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          onClick={onRefresh}
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> 새로고침
        </button>
      </div>

      {overview && (
        <dl className="mb-4 grid grid-cols-3 divide-x divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {[
            { label: "전체", value: overview.totalDocuments, tone: "text-zinc-900 dark:text-white" },
            { label: "완료", value: overview.readyDocuments, tone: "text-emerald-600 dark:text-emerald-400" },
            { label: "실패", value: overview.errorDocuments, tone: "text-red-600 dark:text-red-400" },
          ].map((stat) => (
            <div key={stat.label} className="px-4 py-3">
              <dt className="text-xs text-zinc-500 dark:text-zinc-400">{stat.label}</dt>
              <dd className={`mt-0.5 text-2xl font-bold tabular-nums tracking-tight ${stat.tone}`}>{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 py-12 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          아직 업로드한 문서가 없습니다.
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {documents.map((document) => {
            const failed = document.status === "ERROR";
            const ready = document.status === "READY";
            // Re-indexing failed, but the previous index still answers searches.
            const outdated = ready && Boolean(document.error_message);
            const value = STATUS_PROGRESS[document.status] ?? 0;
            return (
              <li key={document.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{document.filename}</p>
                    <p className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>{formatFileType(document.file_type, document.filename)}</span>
                      <span>청크 {document.chunk_count ?? 0}</span>
                      <span>OCR {document.ocr_used ? "사용" : "미사용"}</span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      failed
                        ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                        : outdated
                          ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                          : ready
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {outdated ? "재처리 실패 · 이전 내용 사용 중" : STATUS_LABELS[document.status] ?? document.status}
                  </span>
                </div>
                {!ready && (
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div className={`h-full rounded-full transition-all ${failed ? "bg-red-500" : "bg-primary"}`} style={{ width: `${value}%` }} />
                  </div>
                )}
                {document.error_message && (
                  <p
                    className={`mt-3 break-words rounded-lg px-3 py-2 text-xs ${
                      outdated
                        ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                        : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                    }`}
                  >
                    {document.error_message}
                  </p>
                )}
                <div className="mt-2 flex gap-1 text-xs">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                    onClick={() => onAction(document.id, "reprocess")}
                  >
                    <RotateCcw size={13} /> 재처리
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                    onClick={() => onAction(document.id, "delete")}
                  >
                    <Trash2 size={13} /> 삭제
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
