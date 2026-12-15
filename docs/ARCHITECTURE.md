# Architecture

Housing FAQ Assistant (HFA) is a Next.js App Router application backed by Supabase PostgreSQL (`pgvector`) and Supabase Storage.

## Pages (`src/app/`)

- `/` — redirects/entry to dashboard
- `/chat` — RAG chat UI (`ChatInterface`, `MessageCard`, `MessageInput`)
- `/search` — standalone semantic search (`SearchBar`)
- `/call` — public demo contact info (`ContactCard`)
- `/admin` — authenticated document management (`AdminDashboard` + `src/components/admin/*`)

Dashboard routes share `src/app/(dashboard)/layout.tsx` (`DashboardShell`, `Sidebar`, `Header`, `MobileNavigation`).

## API Endpoints (`src/app/api/`)

### Public
- `GET /api/health` — DB and env readiness check
- `POST /api/chat` — question routing → local embedding + Supabase vector search & FAQ keyword search (`src/lib/server/rag.ts`) → Groq grounded answer generation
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

1. **Ingestion (`src/lib/server/ingestion.ts`)**: downloads file from Supabase Storage → dispatches parser (`src/lib/ingestion/parse.ts`, with Gemini Vision OCR fallback for scanned PDFs) → parent/child chunking (`src/lib/chunking_ext.ts`) → 384-dim embeddings (`src/lib/ai/gemini.ts` → `local_embedding.ts` by default) → upserts `parent_chunks` and `document_chunks`.
2. **Retrieval & Chat (`src/lib/server/rag.ts`)**: runs `vector_search` RPC + `faqs` keyword search, filters by relative score margin (`src/lib/retrieval.ts`), builds grounded prompt, and calls Groq (`src/lib/ai/groq.ts`).
