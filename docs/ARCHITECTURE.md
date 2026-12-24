# Architecture

Housing FAQ Assistant (HFA) is a Next.js App Router application backed by Supabase PostgreSQL (`pgvector`) and Supabase Storage.

## Pages (`src/app/`)

- `/` — redirects/entry to dashboard
- `/chat` — RAG chat UI (`ChatInterface`, `MessageCard`, `MessageInput`, `RetrievalTracePanel`)
- `/search` — standalone semantic search (`SearchBar`)
- `/call` — public demo contact info (`ContactCard`)
- `/admin` — authenticated document management (`AdminDashboard` + `src/components/admin/*`)

Dashboard routes share `src/app/(dashboard)/layout.tsx` (`DashboardShell`, `Sidebar`, `Header`, `MobileNavigation`).

## API Endpoints (`src/app/api/`)

### Public
`/api/chat` and `/api/search` allow 30 requests per minute per client, `/api/admin/login` 10 per 15 minutes (`src/lib/server/rate-limit.ts`, in-process). Over the limit: `429` with `Retry-After`.

- `GET /api/health` — DB and env readiness check
- `POST /api/chat` — question routing → local embedding + Supabase vector search & FAQ keyword search (`src/lib/server/rag.ts`) → Groq grounded answer generation with `[n]` citations
  - Response (default JSON): `{ answer, answerMode, sources[], trace? }`. `trace` is additive (`RetrievalTrace`, `src/lib/trace.ts`); `RAG_TRACE_ENABLED=false` omits it.
  - With `{ stream: true }` and a RAG answer: `text/event-stream` with `meta { answerMode, sources, trace }` → `delta { text }`* → `done { trace }` or `error { error }`. Greeting / external / no-evidence answers stay JSON.
- `GET /api/search?q=...` — local embedding + Supabase vector search (`src/lib/server/rag.ts`)

### Administrator
- `POST /api/admin/login` — exchanges `ADMIN_API_TOKEN` (constant-time SHA-256 comparison) for a signed `HttpOnly` session cookie (`hfa_admin_session`)
- `GET /api/admin/overview` — document status counts
- `GET /api/admin/documents` — document list with metadata and status
- `POST /api/admin/upload` — validates upload (`src/lib/file-type.ts`), stores in private `documents` bucket, runs ingestion
- `POST /api/admin/documents/:id/reprocess` — re-runs ingestion for an existing document
- `DELETE /api/admin/documents/:id` — deletes chunks, document row, and stored file

All `/api/admin/*` routes except login require a valid session (`isAuthorizedAdminRequest`). In production, requests are rejected if `ADMIN_API_TOKEN` is unset.

## Server Pipeline (`src/lib/`)

1. **Ingestion (`src/lib/server/ingestion.ts`)**: downloads file from Supabase Storage → dispatches parser (`src/lib/ingestion/parse.ts`, with Gemini Vision OCR fallback for scanned PDFs) → parent/child chunking (`src/lib/chunking_ext.ts`) → 384-dim embeddings (`src/lib/ai/gemini.ts` → `local_embedding.ts` by default) → inserts the new `parent_chunks` and `document_chunks`, then deletes the old ones in one transaction (`src/lib/server/document-index.ts`, `swap_document_chunks` RPC). If a step fails, a document that was already `READY` stays `READY` on its previous index with `error_message` set.
2. **Retrieval & Chat (`src/lib/server/rag.ts`)**: runs `vector_search` RPC + `faqs` keyword search (`rankFaqs`), splits chunks with `partitionByRelevance` (absolute floor + relative margin, `src/lib/retrieval.ts`), packs the evidence into a 1,800-char context (`src/lib/server/rag-context.ts`; `sources` and the trace are built only from what fit), builds the grounded prompt, and calls Groq (`generate` / `generateStream`, `src/lib/ai/groq.ts`). Every decision is recorded in a `RetrievalTrace`.
3. **Citations (`src/lib/citations.ts`)**: turns in-range `[n]` markers into `#cite-n` links rendered as chips that focus the matching source card.
4. **SSE (`src/lib/sse.ts`)**: one encoder/incremental parser shared by the API route, the Groq streaming client and the browser.
5. **Evaluation (`src/lib/eval/`, `scripts/eval.ts`)**: `npm run eval` scores routing, Hit@k, MRR and refusals on the demo corpus or a live server (`docs/EVAL.md`).
