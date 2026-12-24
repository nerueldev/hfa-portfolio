# AGENTS.md — Housing FAQ Assistant (HFA)

Next.js 15 App Router + React 19 + TypeScript + Tailwind CSS + Supabase (`pgvector`) RAG application for housing management documents. Local 384-dim embeddings (`Xenova/multilingual-e5-small`) run by default; Groq generates grounded answers; Gemini Vision OCR is optional fallback for scanned PDFs.

## Skip / Do Not Read in Normal Tasks

Avoid scanning or loading these paths unless the task specifically targets them:

- `node_modules/`, `.next/`, `out/` — installed packages, Next.js build artifacts, and static demo exports
- `package-lock.json` — lockfile (~330 KB); check `package.json` instead
- `docs/screenshots/` — binary PNG screenshots
- `supabase/migrations/` — only read when modifying DB schema or RPC functions
- `scripts/screenshots.mjs` — only read when updating Playwright screenshot capture

## Feature Navigation Map (Read Only What You Need)

| Feature / Concern | Primary Entry Points | Unit Tests |
| --- | --- | --- |
| **Chat UI** | `src/components/ChatInterface.tsx`, `src/components/MessageCard.tsx`, `src/components/MessageInput.tsx`, `src/components/RetrievalTracePanel.tsx` | — |
| **Chat API & RAG** | `src/app/api/chat/route.ts`, `src/lib/server/rag.ts`, `src/lib/server/rag-context.ts`, `src/lib/routing.ts`, `src/lib/retrieval.ts`, `src/lib/trace.ts` | `src/lib/routing.test.ts`, `src/lib/retrieval.test.ts`, `src/lib/server/rag.test.ts`, `src/lib/server/rag-context.test.ts`, `src/lib/trace.test.ts` |
| **Citations & Streaming** | `src/lib/citations.ts`, `src/lib/sse.ts`, `src/lib/ai/groq.ts` (`generateStream`) | `src/lib/citations.test.ts`, `src/lib/sse.test.ts`, `src/lib/ai/groq.test.ts` |
| **Offline Evaluation** | `src/lib/eval/{dataset,metrics}.ts`, `scripts/eval.ts`, `docs/EVAL.md` | `src/lib/eval/metrics.test.ts` |
| **Semantic Search** | `src/app/api/search/route.ts`, `src/lib/server/rag.ts`, `src/components/SearchBar.tsx` | `src/lib/retrieval.test.ts`, `src/lib/server/rag.test.ts` |
| **Admin Auth & Session** | `src/app/api/admin/login/route.ts`, `src/lib/server/admin-session.ts`, `src/lib/server/admin-documents.ts` (`isAuthorizedAdminRequest`) | `src/lib/server/admin-session.test.ts` |
| **Admin API (Upload / CRUD)** | `src/app/api/admin/[...path]/route.ts`, `src/lib/server/admin-documents.ts`, `src/lib/file-type.ts` | `src/lib/file-type.test.ts`, `src/lib/server/admin-documents.test.ts` |
| **Admin UI** | `src/components/AdminDashboard.tsx`, `src/components/admin/{AdminLoginCard,DocumentUploadPanel,DocumentListSection}.tsx` | — |
| **Document Ingestion & Parsers** | `src/lib/server/ingestion.ts`, `src/lib/server/document-index.ts`, `src/lib/ingestion/parse.ts`, `src/lib/ingestion/{pdf,docx,hwpx,xlsx,pptx,txt,xml,ocr}.ts`, `src/lib/chunking_ext.ts` | `src/lib/server/document-index.test.ts`, `src/lib/ingestion/parsers.test.ts`, `src/lib/ingestion/ocr.test.ts`, `src/lib/chunking_ext.test.ts` |
| **Embeddings & LLM** | `src/lib/ai/gemini.ts`, `src/lib/ai/local_embedding.ts`, `src/lib/ai/groq.ts` | `src/lib/ai/groq.test.ts` |
| **Shared Types & File Policy** | `src/lib/types.ts`, `src/lib/file-type.ts`, `src/lib/supabase/server.ts` | `src/lib/file-type.test.ts` |
| **App Shell & Navigation** | `src/app/(dashboard)/layout.tsx`, `src/components/{DashboardShell,Sidebar,Header,MobileNavigation,navigation}.ts*` | — |
| **Interactive Demo Mode** | `src/lib/demo/config.ts`, `src/lib/demo/fixtures.ts`, `src/lib/demo/engine.ts`, `scripts/build-demo.mjs` | `src/lib/demo/engine.test.ts` |
| **Rate Limiting** | `src/lib/server/rate-limit.ts` (used by chat, search and admin login routes) | `src/lib/server/rate-limit.test.ts` |
| **Health Check** | `src/app/api/health/route.ts` | — |

See `docs/ARCHITECTURE.md` for a concise overview of endpoints and data flow.

## Verification Commands

All verification runs offline without live external API keys (matching `.github/workflows/ci.yml`):

```bash
npm run lint
npm run typecheck
npm test
npm run eval
npm run build
```

For `npm run build` in an environment without `.env.local`, inject dummy env vars:
`NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321`, `SUPABASE_SERVICE_ROLE_KEY=dummy`, `GROQ_API_KEY=dummy`, `GEMINI_API_KEY=dummy`, `ADMIN_API_TOKEN=test-admin-token`.

## Invariants & Guardrails

- **API contracts**: `/api/chat` JSON stays the default; `trace` is additive and SSE is opt-in via `stream: true`. Keep `/api/health`, `/api/chat`, `/api/search`, `/api/admin/login`, and `/api/admin/{overview,documents,upload,documents/:id/reprocess,documents/:id}` request/response shapes backwards-compatible.
- **Security**: Never expose `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, or `ADMIN_API_TOKEN` to the client. Admin sessions must stay HttpOnly cookie-only (never returned in JSON bodies) and use constant-time verification.
- **Database access**: every table has RLS on with no policies, so only `service_role` can read or write. A migration that adds a table or function must enable RLS and revoke `PUBLIC, anon, authenticated` too.
- **Upload policy**: Edit `src/lib/file-type.ts` (`ALLOWED_UPLOAD_EXTENSIONS`, `MAX_UPLOAD_BYTES`, `validateUploadFile`) so client and server validation remain synchronized.
- **Citation order**: context numbering, `sources` and `trace` citations must all stay FAQ-first then chunks, or `[n]` chips point at the wrong card. Build `sources` and `used` statuses only from what `buildRagContext` returns, never from the list passed in.
- **Retrieval tuning**: run `npm run eval` before and after changing keywords, thresholds or scoring, and update `docs/EVAL.md`.
- **Testing**: Colocate `*.test.ts` next to the module under `src/`. `scripts/run-tests.mjs` auto-discovers all `src/**/*.test.ts` files.
