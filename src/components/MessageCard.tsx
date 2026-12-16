import { useMemo, useRef, useState } from "react";
import { Bot, Check, Copy, FileText, RotateCcw } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { citedSourceIndices, linkCitations, parseCitationHref } from "@/lib/citations";
import type { ChatMessage } from "@/lib/types";
import { RetrievalTracePanel } from "./RetrievalTracePanel";

interface MessageCardProps {
  message: ChatMessage;
  onRegenerate: () => void;
}

export function MessageCard({ message, onRegenerate }: MessageCardProps) {
  const [copied, setCopied] = useState(false);
  const [activeSource, setActiveSource] = useState<number | null>(null);
  const highlightTimer = useRef<number | undefined>(undefined);
  const sourceCount = message.sources?.length ?? 0;
  const linkedContent = useMemo(() => linkCitations(message.content, sourceCount), [message.content, sourceCount]);
  const cited = useMemo(() => new Set(citedSourceIndices(message.content, sourceCount)), [message.content, sourceCount]);

  function focusSource(index: number) {
    document.getElementById(`${message.id}-source-${index}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setActiveSource(index);
    window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setActiveSource(null), 1600);
  }

  const markdownComponents: Components = {
    a({ href, children, ...props }) {
      const index = parseCitationHref(href);
      if (index === null) return <a href={href} target="_blank" rel="noreferrer" {...props}>{children}</a>;
      const source = message.sources?.[index - 1];
      return (
        <button
          type="button"
          onClick={() => focusSource(index)}
          title={source ? `${source.documentName}${source.sectionTitle ? ` · ${source.sectionTitle}` : ""}` : undefined}
          aria-label={`출처 ${index}번 보기`}
          className="mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-px items-center justify-center rounded bg-primary/10 px-1 align-middle text-[11px] font-semibold leading-none text-primary no-underline transition-colors hover:bg-primary hover:text-white dark:bg-emerald-500/15 dark:text-emerald-400 dark:hover:bg-emerald-500 dark:hover:text-zinc-950"
        >
          {index}
        </button>
      );
    },
  };

  async function copyMessage() {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(message.content);
      else {
        const textarea = document.createElement("textarea");
        textarea.value = message.content; textarea.style.position = "fixed"; textarea.style.opacity = "0";
        document.body.appendChild(textarea); textarea.select(); document.execCommand("copy"); textarea.remove();
      }
      setCopied(true); window.setTimeout(() => setCopied(false), 1800);
    } catch { setCopied(false); }
  }

  if (message.role === "user") {
    return (
      <article className="flex justify-end animate-fade-up">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2.5 text-[15px] leading-relaxed text-white dark:bg-zinc-800 sm:max-w-[75%]">
          <span className="sr-only">나: </span>
          {message.content}
        </div>
      </article>
    );
  }

  return (
    <article className="flex items-start gap-3 animate-fade-up">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary dark:bg-emerald-500/15 dark:text-emerald-400">
        <Bot size={17} />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="prose max-w-none text-[15px] text-zinc-800 dark:text-zinc-100">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{linkedContent}</ReactMarkdown>
          {message.streaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary/70 align-middle" aria-hidden />}
        </div>

        {message.sources && message.sources.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">참고한 문서</p>
            <ol className="grid gap-2 sm:grid-cols-2">
              {message.sources.map((source, index) => (
                <li
                  key={`${source.chunkId}-${index}`}
                  id={`${message.id}-source-${index + 1}`}
                  className={`scroll-mt-4 rounded-lg border bg-white p-3 text-xs transition-all duration-300 dark:bg-zinc-900 ${
                    activeSource === index + 1
                      ? "border-primary ring-2 ring-primary/25 dark:border-emerald-500 dark:ring-emerald-500/25"
                      : "border-zinc-200 dark:border-zinc-800"
                  }`}
                >
                  <p className="flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-200">
                    <span className={`grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded px-1 text-[11px] font-semibold ${
                      cited.has(index + 1) ? "bg-primary/10 text-primary dark:bg-emerald-500/15 dark:text-emerald-400" : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}>{index + 1}</span>
                    <FileText size={13} className="shrink-0 text-primary dark:text-emerald-400" />
                    <span className="truncate">{source.documentName}{source.pageNumber ? ` · ${source.pageNumber}쪽` : ""}</span>
                  </p>
                  {source.excerpt && <p className="mt-1.5 line-clamp-2 leading-relaxed text-zinc-500 dark:text-zinc-400">{source.excerpt}</p>}
                </li>
              ))}
            </ol>
          </div>
        )}

        {message.trace && !message.streaming && <RetrievalTracePanel trace={message.trace} onCitationClick={focusSource} />}

        <div className="mt-3 flex flex-wrap items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => void copyMessage()}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
            {copied ? "복사됨" : "복사"}
          </button>
          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <RotateCcw size={14} />
            다시 생성
          </button>
        </div>
      </div>
    </article>
  );
}
