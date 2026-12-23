"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Search } from "lucide-react";
import { validateUploadFile } from "@/lib/file-type";
import { IS_DEMO_MODE } from "@/lib/demo/config";
import {
  deleteDemoDocument,
  getDemoDocuments,
  getDemoOverview,
  isDemoAdminAuthenticated,
  loginDemoAdmin,
  reprocessDemoDocument,
  uploadDemoDocument,
} from "@/lib/demo/engine";
import type { AdminDocumentItem, AdminOverview } from "@/lib/types";
import { SearchBar } from "./SearchBar";
import { AdminLoginCard } from "./admin/AdminLoginCard";
import { DocumentListSection } from "./admin/DocumentListSection";
import { DocumentUploadPanel, type UploadPhase } from "./admin/DocumentUploadPanel";

const ACTIVE_STATUSES = new Set(["UPLOADED", "PROCESSING", "PARSING", "CHUNKING", "EMBEDDING", "INDEXING"]);

const TABS = [
  { id: "upload" as const, label: "문서 관리", icon: FileText },
  { id: "search" as const, label: "색인 검색", icon: Search },
];

export function AdminDashboard() {
  const [activeSubTab, setActiveSubTab] = useState<"upload" | "search">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [token, setToken] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<AdminDocumentItem[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const refreshDocuments = useCallback(async (showErrors?: boolean) => {
    if (IS_DEMO_MODE) {
      if (!isDemoAdminAuthenticated()) {
        setAuthenticated(false);
        return;
      }
      setDocuments(getDemoDocuments());
      setOverview(getDemoOverview());
      setAuthenticated(true);
      return;
    }

    const hasExistingAuth = authenticated || Boolean(showErrors);
    setLoading(true);
    try {
      const [docsResponse, overviewResponse] = await Promise.all([
        fetch("/api/admin/documents", { credentials: "include" }),
        fetch("/api/admin/overview", { credentials: "include" }),
      ]);
      if (docsResponse.status === 401) {
        setAuthenticated(false);
        throw new Error("관리자 세션이 만료되었습니다.");
      }
      if (!docsResponse.ok) throw new Error("문서 목록을 불러오지 못했습니다.");
      const docs = (await docsResponse.json()) as { documents?: AdminDocumentItem[] };
      setDocuments(docs.documents ?? []);
      if (overviewResponse.ok) {
        setOverview(((await overviewResponse.json()) as { overview?: AdminOverview }).overview ?? null);
      }
      setAuthenticated(true);
    } catch (error) {
      if (hasExistingAuth) setMessage(error instanceof Error ? error.message : "문서 목록 오류");
    } finally {
      setLoading(false);
    }
  }, [authenticated]);

  useEffect(() => { void refreshDocuments(); }, [refreshDocuments]);
  useEffect(() => {
    if (!authenticated || !documents.some((document) => ACTIVE_STATUSES.has(document.status))) return;
    const timer = window.setInterval(() => void refreshDocuments(), 4000);
    return () => window.clearInterval(timer);
  }, [authenticated, documents, refreshDocuments]);

  const login = async (overrideToken?: string) => {
    const candidate = overrideToken ?? token;
    setLoginError(null);
    if (IS_DEMO_MODE) {
      if (!loginDemoAdmin(candidate)) {
        setLoginError("관리자 인증에 실패했습니다.");
        return;
      }
      setToken("");
      setAuthenticated(true);
      await refreshDocuments(true);
      return;
    }
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: candidate }),
      });
      if (response.status === 429) {
        const { error } = (await response.json()) as { error?: string };
        throw new Error(error ?? "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.");
      }
      if (!response.ok) throw new Error("관리자 인증에 실패했습니다.");
      setToken("");
      setAuthenticated(true);
      await refreshDocuments(true);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "관리자 인증에 실패했습니다.");
    }
  };

  const upload = async () => {
    if (!file || !authenticated) return;
    setMessage(null);
    setPhase("uploading");
    setPercent(0);

    if (IS_DEMO_MODE) {
      setPercent(45);
      await new Promise((resolve) => window.setTimeout(resolve, 140));
      setPercent(90);
      const res = await uploadDemoDocument(file);
      if (!res.ok) {
        setPhase("idle");
        setMessage(res.error);
        return;
      }
      setPhase("refreshing");
      setPercent(100);
      await refreshDocuments();
      setFile(null);
      setPhase("done");
      setMessage("데모 업로드와 브라우저 내 색인이 완료되었습니다. (실제 서버 저장 없음)");
      return;
    }

    const form = new FormData();
    form.append("file", file);
    try {
      const result = await new Promise<{ status: number; body: string }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        xhrRef.current = request;
        request.open("POST", "/api/admin/upload");
        request.withCredentials = true;
        request.upload.onprogress = (event) => {
          if (event.lengthComputable) setPercent(Math.round((event.loaded / event.total) * 100));
        };
        request.onload = () => resolve({ status: request.status, body: request.responseText });
        request.onerror = () => reject(new Error("업로드 네트워크 오류가 발생했습니다."));
        request.onabort = () => reject(new Error("업로드를 취소했습니다."));
        request.send(form);
      });
      xhrRef.current = null;
      if (result.status < 200 || result.status >= 300) {
        let error = "업로드에 실패했습니다.";
        try { error = (JSON.parse(result.body) as { error?: string }).error ?? error; } catch { /* non-json */ }
        throw new Error(error);
      }
      setPhase("refreshing");
      setPercent(100);
      await refreshDocuments();
      setFile(null);
      setPhase("done");
      setMessage("업로드와 문서 처리가 완료되었습니다.");
    } catch (error) {
      xhrRef.current = null;
      setPhase("idle");
      setMessage(error instanceof Error ? error.message : "업로드에 실패했습니다.");
      await refreshDocuments();
    }
  };

  const chooseFile = (candidate: File | null) => {
    if (!candidate) return;
    const validation = validateUploadFile(candidate);
    if (!validation.ok) {
      setFile(null);
      setMessage(
        validation.code === "unsupported_format"
          ? "지원하지 않는 파일 형식입니다."
          : "파일은 25MB 이하만 업로드할 수 있습니다.",
      );
      return;
    }
    setMessage(null);
    setFile(candidate);
  };

  const documentAction = async (id: string, action: "reprocess" | "delete") => {
    if (action === "delete" && !window.confirm("이 문서와 색인 데이터를 삭제할까요?")) return;
    if (IS_DEMO_MODE) {
      const ok = action === "delete" ? deleteDemoDocument(id) : reprocessDemoDocument(id);
      if (!ok) {
        setMessage(action === "delete" ? "삭제에 실패했습니다." : "재처리에 실패했습니다.");
        return;
      }
      await refreshDocuments();
      return;
    }
    try {
      const response = await fetch(`/api/admin/documents/${id}${action === "reprocess" ? "/reprocess" : ""}`, {
        method: action === "delete" ? "DELETE" : "POST",
        credentials: "include",
      });
      if (!response.ok) {
        setMessage(action === "delete" ? "삭제에 실패했습니다." : "재처리에 실패했습니다.");
        return;
      }
      await refreshDocuments();
    } catch {
      setMessage(action === "delete" ? "삭제 중 네트워크 오류가 발생했습니다." : "재처리 중 네트워크 오류가 발생했습니다.");
    }
  };

  return (
    <section className="mx-auto flex h-full w-full max-w-3xl flex-col overflow-hidden">
      <div className="mb-5 flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">관리자 센터</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">문서 업로드, 처리 상태 확인, 색인 검색을 관리합니다.</p>
        </div>
        <div role="tablist" aria-label="관리자 메뉴" className="inline-flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeSubTab === id}
              onClick={() => setActiveSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                activeSubTab === id
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        {activeSubTab === "search" ? (
          <SearchBar embedded />
        ) : (
          <div className="space-y-6">
            {!authenticated && (
              <AdminLoginCard
                token={token}
                loginError={loginError}
                onTokenChange={setToken}
                onSubmit={(overrideToken) => void login(overrideToken)}
              />
            )}

            <DocumentUploadPanel
              authenticated={authenticated}
              file={file}
              phase={phase}
              percent={percent}
              message={message}
              onChooseFile={chooseFile}
              onUpload={() => void upload()}
              onCancel={() => xhrRef.current?.abort()}
              onReset={() => { setFile(null); setPhase("idle"); setPercent(0); setMessage(null); }}
            />

            {authenticated && (
              <DocumentListSection
                documents={documents}
                overview={overview}
                loading={loading}
                onRefresh={() => void refreshDocuments()}
                onAction={(id, action) => void documentAction(id, action)}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
