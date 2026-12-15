# Housing FAQ Assistant (HFA)

[![CI](https://github.com/nerueldev/hfa-portfolio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nerueldev/hfa-portfolio/actions/workflows/ci.yml) ![version](https://img.shields.io/badge/version-v6.0.0-blue) ![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen) [![Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-10b981)](https://nerueldev.github.io/hfa-portfolio/)

**주택관리 규약·안내문(PDF, DOCX, HWPX, XLSX, PPTX, TXT)을 색인하고, 근거 문서와 함께 답변하는 RAG 기반 주택관리 도우미입니다.**

> **인터랙티브 포트폴리오 데모:** https://nerueldev.github.io/hfa-portfolio/ (외부 API 키·DB 없이 브라우저에서 체험 가능)

| 채팅 (RAG + 출처) | 색인 검색 (관리자 탭) |
| --- | --- |
| ![채팅](docs/screenshots/chat.png) | ![색인 검색](docs/screenshots/search.png) |
| **관리자 문서 관리** | **다크 테마** |
| ![관리자](docs/screenshots/admin.png) | ![다크 테마](docs/screenshots/dark.png) |

<p align="center"><img src="docs/screenshots/mobile.png" alt="모바일 화면" width="260"></p>

> 스크린샷은 외부 API 키 없이 Playwright `page.route`로 가상 주거 FAQ fixture 응답을 주입해 촬영한 실제 렌더링 화면입니다. 자세한 내용은 [검증 방식](#테스트-및-품질-검증)을 참고하세요.

---

## 1. 해결하는 문제와 개발 배경

- **문제:** 아파트·공동주택 관리 현장에서는 관리비, 주차, 누수, 입주·퇴거 서류 같은 반복 문의가 잦고, 근거 규정이 PDF·HWPX·엑셀·스캔 문서 등 다양한 포맷에 흩어져 있어 담당자와 입주민 모두 탐색 비용이 큽니다.
- **배경:** 인턴십 기간에 사내 주택관리 실무 문서 기반 RAG 도우미(`v4.x`)를 개발했습니다. 원본 저장소에는 사내 FAQ와 운영 설정이 포함되어 비공개로 유지하고, 실제 데이터와 접속 정보를 모두 제거해 공개 포트폴리오(`v5.x`)로 정리했습니다. `v6.0`에서는 모듈 책임 분리, 보안·입력 검증 강화, 기능별 테스트 코로케이션, AI 코딩 에이전트 컨텍스트 최적화(`AGENTS.md`)까지 마무리했습니다.

## 2. 핵심 기능과 기술적 차별점

- **한국 실무 문서 6종 직접 파싱:** `PDF`, `DOCX`, `HWPX`(한글), `XLSX`, `PPTX`, `TXT`를 외부 유료 파서 없이 서버에서 직접 추출합니다. 텍스트가 없는 스캔 PDF에 한해 Gemini Vision OCR 폴백을 수행합니다.
- **Parent-Child 청킹 & 하이브리드 검색:** 350자 자식 청크로 정밀 벡터 검색을 수행하고, 답변 생성에는 최대 1,800자 부모 청크 문맥과 `faqs` 키워드 검색 결과를 함께 결합합니다.
- **로컬 384차원 임베딩 기본 채택:** `Xenova/multilingual-e5-small`을 서버에서 로컬 실행해 임베딩 API 비용과 레이트 리밋 의존을 제거했습니다(필요 시 Gemini 임베딩 전환 가능).
- **근거 중심(Strict RAG) 응답:** 질문 라우터(`classifyQuestion`)로 실시간 외부 정보(날씨·주가 등)를 차단하고, 유사도 기준과 상대 마진(`filterByRelevance`)을 통과한 근거가 없을 때는 추측 답변 대신 안내 문구를 반환합니다.

## 3. 아키텍처

### RAG 검색 및 답변 파이프라인

```mermaid
flowchart LR
    U["브라우저 (/chat, /search)"] --> R["질문 라우터<br/>classifyQuestion"]
    R -->|실시간 외부 정보| E["거절 응답 (external_required)"]
    R -->|순수 인사말| G["안내 응답 (general)"]
    R -->|RAG 대상| P["병렬 검색 (src/lib/server/rag.ts)"]
    P --> V["로컬 임베딩 (384d)<br/>+ Supabase vector_search RPC"]
    P --> F["Supabase faqs 키워드 검색"]
    V --> M["상대 유사도 필터 + 컨텍스트 조합"]
    F --> M
    M -->|근거 없음| N["Strict RAG 무근거 안내"]
    M -->|근거 있음| L["Groq Chat Completions<br/>+ 출처(sources) 반환"]
```

### 문서 인제스천 및 OCR 파이프라인

```mermaid
flowchart LR
    A["관리자 업로드<br/>POST /api/admin/upload"] --> B["확장자·용량(25MB) 검증<br/>파일명 정규화"]
    B --> C["Supabase Storage 저장<br/>+ documents 레코드 생성"]
    C --> D["포맷별 텍스트 추출<br/>src/lib/ingestion/parse.ts"]
    D -->|스캔 PDF 텍스트 없음| O["Gemini Vision OCR 폴백<br/>(x-goog-api-key, 25s timeout)"]
    D --> E["Parent/Child 청킹<br/>src/lib/chunking_ext.ts"]
    O --> E
    E --> F["로컬 384d 배치 임베딩"]
    F --> G["pgvector 색인<br/>parent_chunks & document_chunks"]
    G --> H["상태 READY 갱신"]
```

상세 엔드포인트와 모듈 맵은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 및 [AGENTS.md](AGENTS.md)에 정리되어 있습니다.

## 4. 관리자 기능과 보안 구조

- **인증 및 세션:** `POST /api/admin/login`은 `ADMIN_API_TOKEN`을 SHA-256 해싱 후 `crypto.timingSafeEqual`로 상수 시간 비교하고, HMAC-SHA256 서명 토큰을 `HttpOnly`·`SameSite=Lax` 쿠키로만 발급합니다(응답 본문에 세션 미노출).
- **접근 제어:** 프로덕션에서 `ADMIN_API_TOKEN`이 미설정된 경우 모든 관리자 API 요청을 거부(`401`)합니다.
- **업로드 및 입력 방어:** 클라이언트·서버가 동일한 업로드 정책(`src/lib/file-type.ts`)을 공유하며, 경로 탐색 문자 제거(`sanitizeFilename`), 문서 ID UUID 형식 검증(`isValidDocumentId`), FAQ `ILIKE` 와일드카드 이스케이프, DB 삽입 실패 시 Storage 롤백 정리를 적용했습니다.
- **키 격리:** `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ADMIN_API_TOKEN`은 서버 환경변수로만 사용하며, Gemini OCR 요청도 URL 쿼리가 아닌 `x-goog-api-key` 헤더로 전달합니다.

## 5. 기술 스택 및 선택 이유

| 영역 | 선택 기술 | 선택 이유 |
| --- | --- | --- |
| 웹/API | Next.js 15 App Router, React 19, TypeScript, Tailwind CSS | 프론트엔드와 서버 전용 API 라우트를 단일 타입 안전 코드베이스로 관리 |
| DB/벡터 | Supabase PostgreSQL + `pgvector` (HNSW) | 문서 메타데이터, FAQ, Storage, 벡터 인덱스를 단일 백엔드로 통합 |
| 임베딩 | `@huggingface/transformers` (`Xenova/multilingual-e5-small`) | 한국어 지원 384차원 모델을 무료·로컬 실행해 외부 API 의존 최소화 |
| 답변 생성 | Groq Chat Completions (모델 폴백 지원) | 낮은 지연 시간으로 근거 기반 한국어 답변 생성, 429 시 후보 모델 순차 폴백 |
| 스캔 OCR | Google Gemini Vision API (선택) | 텍스트 레이어가 없는 스캔 PDF 업로드 시에만 조건부 호출 |

## 6. 인터랙티브 포트폴리오 데모 (API 키·DB 불필요)

- **공개 데모 URL:** https://nerueldev.github.io/hfa-portfolio/ (GitHub Pages 자동 배포: `.github/workflows/pages.yml`)
- 외부 API 키, Supabase, 유료 LLM 없이 브라우저에서 바로 채팅·검색·관리자 업로드/재처리/삭제를 체험할 수 있는 **정적 데모 빌드**를 지원합니다.

| 인터랙티브 데모 채팅 | 인터랙티브 데모 관리자 |
| --- | --- |
| ![데모 채팅](docs/screenshots/demo-chat.png) | ![데모 관리자](docs/screenshots/demo-admin.png) |

### 정적 데모 빌드 및 GitHub Pages 호스팅

```powershell
# 루트 경로(로컬 정적 서버 미리보기용)
npm run build:demo

# GitHub Pages 서브경로 배포용 (예: https://<user>.github.io/hfa-portfolio/)
$env:NEXT_PUBLIC_BASE_PATH="/hfa-portfolio"; npm run build:demo
```

`npm run build:demo`는 `scripts/build-demo.mjs`를 통해 정적 export(`out/` + `.nojekyll`)를 생성하며, 실제 서비스의 `src/app/api/*` 라우트는 빌드 종료 후 자동으로 원복됩니다.

### 데모 모드와 실제 서비스의 차이

| 항목 | 데모 모드 (`NEXT_PUBLIC_DEMO_MODE=true`) | 실제 서비스 모드 (기본값) |
| --- | --- | --- |
| 데이터 소스 | 브라우저 내 가상 아파트 규약 fixture (`src/lib/demo/`) | Supabase PostgreSQL + `pgvector` + Storage |
| 답변 생성 | 실제 질문 라우터·키워드 스코어링 기반 결정적 데모 응답 (LLM 미호출) | 로컬 384d 임베딩 + Groq Chat Completions |
| 문서 업로드 | 브라우저 메모리 내 색인 (`.txt` 업로드 시 즉시 검색 반영, 서버 저장 없음) | 6종 포맷 서버 파싱 + 스캔 PDF Gemini OCR + pgvector 저장 |
| 관리자 인증 | 체험용 데모 로그인(`demo-admin` 또는 원클릭 버튼) | `ADMIN_API_TOKEN` 상수시간 검증 + `HttpOnly` HMAC 세션 쿠키 |
| 외부 API 호출 | 없음 (`apiRequests = 0`, Pretendard 웹폰트 CDN만 로드) | Supabase, Groq, 조건부 Gemini OCR |

## 7. 구현 범위와 기술적 한계

- **데모 모드와 실제 서비스 분리:** 정적 데모는 외부 API 없이 체험할 수 있도록 브라우저 내 합성 데이터로 동작하며, 모든 답변과 상단 배너에 실제 LLM 추론이 아님을 명시합니다. 실제 DB 연결 시 문서 업로드 후 RAG 검색·채팅이 동작합니다.
- **동기식 인제스천:** 문서 업로드/재처리 시 서버 요청 내에서 파싱·임베딩·색인을 완료합니다. 대용량 문서 다건 동시 처리 시에는 별도 작업 큐(Queue/Worker) 분리가 필요합니다.
- **공개 검색 엔드포인트 특성:** `/api/chat`과 `/api/search`는 비인증 사용자에게 매칭된 문서 발췌문을 반환하므로, 공개 환경에서는 공개 가능한 문서만 색인해야 합니다.

## 8. 로컬 실행 및 설치

Node.js 22 이상이 필요합니다.

```powershell
npm ci
Copy-Item .env.example .env.local
# .env.local에 Supabase, Groq, ADMIN_API_TOKEN 입력
npm run dev
```

### 환경변수 (`.env.example` 기준)

| 변수 | 필수 | 용도 |
| --- | :---: | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | 필수 | Supabase 프로젝트 URL |
| `SUPABASE_SERVICE_ROLE_KEY` | 필수 | 서버 전용 DB·Storage 접근 키 |
| `GROQ_API_KEY` | 필수 | Groq 답변 생성 |
| `ADMIN_API_TOKEN` | 필수 | 관리자 로그인 토큰 |
| `GROQ_CHAT_MODEL` | 선택 | 기본 모델 오버라이드 |
| `GEMINI_API_KEY` / `GEMINI_OCR_MODEL` | 선택 | 스캔 PDF OCR 폴백 |
| `RAG_SIMILARITY_THRESHOLD` | 선택 | 벡터 검색 유사도 하한 (기본 `0.8`) |

### Supabase 마이그레이션

새 Supabase 프로젝트에 `supabase/migrations/`의 SQL을 파일명 순서대로 1회 적용합니다.

1. `20240901000000_create_tables.sql` — 기본 테이블·트리거·초기 인덱스
2. `20240901000100_create_rpc_functions.sql` — 벡터 검색 및 청크 관리 RPC
3. `20240901000200_migrate_to_gemini_embedding.sql` — 임베딩 차원 변경 이력
4. `20240902000000_improve_vector_search.sql` — 최종 384차원 벡터 및 HNSW 인덱스

> **주의:** 이미 데이터가 있는 DB에 전체 SQL을 재실행하지 마세요. 차원 변경 마이그레이션에 `TRUNCATE`가 포함되어 있습니다.

## 9. 테스트 및 품질 검증

외부 API 키 없이 로컬과 GitHub Actions(`.github/workflows/ci.yml`)에서 전체 검증을 재현할 수 있습니다.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

- **단위 테스트 (`npm test`):** `scripts/run-tests.mjs`가 `src/**/*.test.ts`를 자동 탐색해 실행합니다. 질문 라우팅, 검색 키워드/유사도 필터, Parent-Child 청킹, 6종 문서 파서(PDF/DOCX/HWPX/XLSX/PPTX/TXT/XML), RAG 컨텍스트/출처 포맷, 관리자 세션 서명·위조 거부, 업로드 검증·파일명 정규화·UUID 검증, OCR 헤더 전달을 검증합니다.
- **오프라인 프로덕션 빌드:** CI와 동일하게 dummy 환경변수만으로 `npm run build`를 검증합니다.
- **스크린샷 재현:** `npm run screenshots` 실행 시 Playwright가 fixture mock API로 5개 화면(`docs/screenshots/*.png`)을 재생성합니다(최초 1회 `npx playwright install chromium` 필요).

## 라이선스

이 저장소는 포트폴리오 열람용으로 공개합니다. 별도의 오픈소스 라이선스를 부여하지 않으므로 모든 권리는 제작자에게 있습니다. 코드·디자인·문서를 복제·수정·재배포하거나 다른 곳에 쓰려면 먼저 제작자에게 문의해 주세요. 문의: [GitHub @neruel](https://github.com/neruel)
