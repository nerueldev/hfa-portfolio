"use client";

import { useState } from "react";
import { CheckCircle, CloudUpload, Loader2 } from "lucide-react";
import { UPLOAD_ACCEPT_ATTR } from "@/lib/file-type";
import { Button } from "../ui/Button";

export type UploadPhase = "idle" | "uploading" | "refreshing" | "done";

type DocumentUploadPanelProps = {
  authenticated: boolean;
  file: File | null;
  phase: UploadPhase;
  percent: number;
  message: string | null;
  onChooseFile: (candidate: File | null) => void;
  onUpload: () => void;
  onCancel: () => void;
  onReset: () => void;
};

export function DocumentUploadPanel({
  authenticated,
  file,
  phase,
  percent,
  message,
  onChooseFile,
  onUpload,
  onCancel,
  onReset,
}: DocumentUploadPanelProps) {
  const [dragActive, setDragActive] = useState(false);
  const disabled = !authenticated || phase !== "idle";

  return (
    <div>
      <label
        htmlFor="admin-file"
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          if (!disabled) onChooseFile(event.dataTransfer.files?.[0] ?? null);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-5 py-9 text-center transition-colors ${
          disabled
            ? "cursor-not-allowed border-zinc-200 bg-zinc-50 opacity-60 dark:border-zinc-800 dark:bg-zinc-900/50"
            : dragActive
              ? "cursor-pointer border-primary bg-emerald-50 dark:bg-emerald-500/10"
              : "cursor-pointer border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-600 dark:hover:bg-zinc-800/60"
        }`}
      >
        <span className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
          <CloudUpload size={19} />
        </span>
        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
          {file ? file.name : "파일을 선택하거나 여기에 끌어놓으세요"}
        </span>
        <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          최대 25MB · PDF, DOCX, HWPX, XLSX, PPTX, TXT
        </span>
        <input
          id="admin-file"
          type="file"
          className="sr-only"
          accept={UPLOAD_ACCEPT_ATTR}
          onChange={(event) => {
            onChooseFile(event.target.files?.[0] ?? null);
            event.currentTarget.value = "";
          }}
          disabled={disabled}
        />
      </label>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={onUpload} disabled={disabled || !file}>
          <CloudUpload size={16} /> 업로드 시작
        </Button>
        {phase === "uploading" && (
          <Button onClick={onCancel} variant="secondary">취소</Button>
        )}
      </div>

      <div className="mt-3 text-sm" aria-live="polite">
        {phase === "uploading" && (
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
              <Loader2 className="animate-spin text-primary" size={15} /> 파일 전송 중… <span className="tabular-nums">{percent}%</span>
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}
        {phase === "refreshing" && (
          <p className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
            <Loader2 className="animate-spin text-primary" size={15} /> 처리 결과 확인 중…
          </p>
        )}
        {phase === "done" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-emerald-50 px-3.5 py-2.5 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
            <p className="flex items-center gap-2"><CheckCircle size={16} /> {message}</p>
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
              onClick={onReset}
            >
              다른 문서 업로드
            </button>
          </div>
        )}
        {phase === "idle" && message && (
          <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-red-700 dark:bg-red-500/10 dark:text-red-400">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
