# Housing FAQ Assistant (HFA)

[![CI](https://github.com/nerueldev/hfa-portfolio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nerueldev/hfa-portfolio/actions/workflows/ci.yml) ![version](https://img.shields.io/badge/version-v7.0.0-blue) ![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen) [![Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-10b981)](https://nerueldev.github.io/hfa-portfolio/)

**주택관리 규약·안내문(PDF, DOCX, HWPX, XLSX, PPTX, TXT)을 색인하고, 근거 문서와 함께 답변하는 RAG 기반 주택관리 도우미입니다.**
답변마다 어떤 근거를 왜 골랐는지(질문 분류, 후보별 유사도, 탈락 사유)를 화면에서 바로 펼쳐 볼 수 있습니다.

> **인터랙티브 포트폴리오 데모:** https://nerueldev.github.io/hfa-portfolio/ (외부 API 키·DB 없이 브라우저에서 체험 가능)

| 채팅 (본문 인용 + 검색 과정 패널) | 색인 검색 (관리자 탭) |
| --- | --- |
| ![채팅](docs/screenshots/chat.png) | ![색인 검색](docs/screenshots/search.png) |
| **관리자 문서 관리** | **다크 테마** |
| ![관리자](docs/screenshots/admin.png) | ![다크 테마](docs/screenshots/dark.png) |

<p align="center"><img src="docs/screenshots/mobile.png" alt="모바일 화면" width="260"></p>

> 스크린샷은 외부 API 키 없이 Playwright `page.route`로 가상 주거 FAQ fixture를 **SSE 스트림으로** 주입해 촬영한 실제 렌더링 화면입니다. 자세한 내용은 [검증 방식](#11-테스트-및-품질-검증)을 참고하세요.

---

## 내 역할

인턴십 기간에 **기획부터 개발까지 혼자 담당**했고, 이후 공개판 정리도 직접 했습니다.

| 시기 | 한 일 |
| --- | --- |
| `v4.x` 인턴십 (사내 도우미) | 요구사항 정리, 문서 6종 파서와 스캔 PDF OCR 폴백, Parent-Child 청킹·하이브리드 검색, Strict RAG 응답, 관리자 문서 관리 화면, Groq 모델 폴백, Supabase 스키마·배포 |
| `v5.x` 공개판 전환 | 사내 FAQ·운영 설정·접속 정보를 모두 걷어 내고 가상 샘플 데이터로 교체 |
| `v6.0` 리팩터링 | 모듈 분리, 관리자 인증·업로드 검증 등 보안 강화, API 키 없는 인터랙티브 데모와 GitHub Pages 자동 배포, CI |
| `v7.0` 근거 검증 | 근거 추적 패널, `[n]` 본문 인용, SSE 스트리밍, 오프라인 RAG 평가 체계 설계와 이를 통한 버그 수정 |

## 1. 해결하는 문제와 개발 배경

- **문제:** 아파트·공동주택 관리 현장에서는 관리비, 주차, 누수, 입주·퇴거 서류 같은 반복 문의가 잦고, 근거 규정이 PDF·HWPX·엑셀·스캔 문서 등 다양한 포맷에 흩어져 있어 담당자와 입주민 모두 탐색 비용이 큽니다. 게다가 이 분야의 답변은 틀리면 분쟁으로 이어지므로, "그럴듯한 답"보다 "근거가 확인되는 답"이 중요합니다.
- **배경:** 인턴십 기간에 사내 주택관리 실무 문서 기반 RAG 도우미(`v4.x`)를 개발했습니다. 원본 저장소에는 사내 FAQ와 운영 설정이 포함되어 비공개로 유지하고, 실제 데이터와 접속 정보를 모두 제거해 공개 포트폴리오(`v5.x`)로 정리했습니다. `v6.0`에서 모듈 분리와 보안·입력 검증을 강화했고, `v7.0`에서는 **답변의 근거를 사용자가 검증할 수 있게 만드는 것**(근거 추적 패널, 본문 인용, 스트리밍)과 **검색 품질을 숫자로 측정하는 것**(오프라인 평가)에 집중했습니다.

## 2. 핵심 기능과 기술적 차별점

- **근거 추적 패널 (v7):** 답변 아래 "검색 과정 보기"를 펼치면 질문 라우팅 결과, 추출 키워드, 유사도 하한·상대 마진·실제 컷오프, 후보별 점수와 **사용/마진 미달/개수 초과/점수 미달** 상태, 검색·생성 소요 시간이 표시됩니다. 같은 `RetrievalTrace` 구조를 실서비스 API와 브라우저 데모가 공유합니다.
- **본문 인용 `[n]` (v7):** 컨텍스트 번호를 응답 `sources` 순서와 일치시키고 모델에 `[n]` 표기를 지시합니다. UI는 이를 클릭 가능한 칩으로 바꿔 해당 출처 카드로 스크롤·강조하고, 실제로 인용된 출처와 인용되지 않은 출처를 구분해 보여 줍니다.
- **SSE 스트리밍 (v7, opt-in):** `stream: true`일 때 `meta`(출처·trace) → `delta`(토큰) → `done` 순서로 전송해 첫 글자 전에 출처부터 그립니다. 기본 JSON 응답은 그대로라 기존 클라이언트와 호환됩니다. Groq 모델 폴백은 첫 토큰 이전에만 수행합니다.
- **오프라인 RAG 평가 (v7):** `npm run eval`로 라우팅 정확도, Hit@1/3, MRR, 오거절률, 무근거 질문 거절률을 계산합니다(CI 포함). 이 평가로 키워드 추출 버그를 찾아 고쳤습니다([4. 트러블슈팅](#4-설계-결정과-트러블슈팅)).
- **한국 실무 문서 6종 직접 파싱:** `PDF`, `DOCX`, `HWPX`(한글), `XLSX`, `PPTX`, `TXT`를 외부 유료 파서 없이 서버에서 직접 추출합니다. 텍스트가 없는 스캔 PDF에 한해 Gemini Vision OCR 폴백을 수행합니다.
- **Parent-Child 청킹 & 하이브리드 검색:** 350자 자식 청크로 정밀 벡터 검색을 수행하고, 답변 생성에는 `faqs` 키워드 검색 결과와 걸린 문장 주변의 부모 청크 문맥을 합쳐 최대 1,800자를 씁니다.
- **로컬 384차원 임베딩 기본 채택:** `Xenova/multilingual-e5-small`을 서버에서 로컬 실행해 임베딩 API 비용과 레이트 리밋 의존을 제거했습니다(필요 시 Gemini 임베딩 전환 가능).
- **근거 중심(Strict RAG) 응답:** 질문 라우터(`classifyQuestion`)로 실시간 외부 정보(날씨·주가 등)를 차단하고, 유사도 기준과 상대 마진(`partitionByRelevance`)을 통과한 근거가 없을 때는 추측 답변 대신 안내 문구를 반환합니다.

## 3. 평가 결과

`npm run eval` (데모 코퍼스 24문항, 외부 API 불필요). 질문은 FAQ 원문을 그대로 쓰지 않고 바꿔 썼습니다.

| 지표 | v6 | v7 |
| --- | :---: | :---: |
| 질문 라우팅 정확도 | 100% | 100% |
| 근거 검색 Hit@1 / Hit@3 | 75.0% / 100% | 75.0% / 100% |
| MRR | 0.875 | 0.875 |
| 오거절률 (답할 수 있는데 거절) | 0% | 0% |
| **무근거 질문 거절률** (문서에 없는 질문을 거절) | 25% | **50%** |
| **케이스 통과율** | 87.5% | **91.7%** |

- 표는 v7.0.0 기준입니다. 이후 "강아지 키워도 되나요?"를 더해 25문항이 됐고, 지금은 Hit@1 76.5%, MRR 0.882, 통과율 92.0%입니다. 쉬운 문항이 하나 늘어 생긴 차이이며 검색기가 좋아진 것은 아닙니다.
- 이 수치는 데모용 **키워드 검색기** 기준입니다. 실제 e5 임베딩 검색은 `npm run eval -- --target live`로 같은 지표와 응답 지연(p50/p95)을 측정할 수 있습니다.
- 평가셋이 작고 기준값 선택에도 같은 평가셋을 썼으므로 과적합 위험이 있습니다. 방법, 케이스별 결과, 한계는 [docs/EVAL.md](docs/EVAL.md)에 정리했습니다.

## 4. 설계 결정과 트러블슈팅

1. **평가로 찾은 키워드 추출 버그.** 처음 평가에서 문서에 없는 질문 4건 중 3건에 엉뚱한 근거를 붙였습니다. 케이스별 결과를 따라가 보니 "재활용 분리수거 요일이 **언제인가요**?"의 `언제인가요`가 키워드로 남아, 질문이 똑같이 끝나는 관리비 FAQ에 매칭되고 있었습니다. 의문사 어간으로 시작하는 토큰을 제외했습니다. 이 수정은 실서비스 FAQ 검색에도 적용됩니다. 데모 청크의 최소 점수는 네 가지 조합을 같은 평가셋으로 비교해 정했습니다(재현율 손실 없이 무근거 거절률 25% → 50%).
2. **절대 임계값만으로는 무관한 문서가 걸러지지 않음.** `multilingual-e5`는 무관한 문단에도 0.75~0.8 정도의 코사인 유사도를 줍니다. 그래서 절대 하한(기본 0.8)에 더해 **최고점 대비 상대 마진(0.03)** 안에 드는 청크만 사용합니다. v7에서는 탈락한 후보와 실제 컷오프를 trace로 노출해 이 판단을 화면에서 확인할 수 있게 했습니다.
3. **API 호환성을 지키면서 기능 추가.** `trace`는 기존 응답에 필드만 더하는 방식이고, 스트리밍은 요청에 `stream: true`를 줄 때만 켜집니다. 그래서 기존 클라이언트는 수정 없이 동작합니다. 인용 번호가 어긋나지 않도록 컨텍스트, `sources`, trace가 모두 "FAQ 먼저, 그다음 문서 청크" 순서를 따릅니다.
4. **AI가 읽지 못한 문서가 출처로 표시됨.** 근거를 이어 붙인 뒤 앞 1,800자만 남기는데 출처는 자르기 전 목록으로 만들고 있었습니다. 긴 문서 3개로 재현하니 2·3번 카드의 문장은 프롬프트에 없었습니다. 근거마다 핵심 문장을 먼저 담도록 바꾸고, 출처와 trace를 실제로 담긴 목록에서만 만들게 했습니다.
5. **재색인이 실패하면 문서가 검색에서 사라짐.** 옛 청크를 먼저 지우고 새 청크를 넣어서, 중간에 실패하면 문서가 빈 채로 남았습니다. 새 청크를 옆에 다 넣은 뒤 DB 함수 한 번(트랜잭션 하나)으로 옛 청크를 지우도록 순서를 바꿨습니다. 실패하면 새 청크만 치우고, 문서는 이전 내용으로 계속 검색됩니다.

각 결정의 이유와 대안 비교는 [docs/DESIGN_NOTES.md](docs/DESIGN_NOTES.md)에 정리했습니다.

## 5. 아키텍처

### RAG 검색 및 답변 파이프라인

```mermaid
flowchart LR
    U["브라우저 (/chat)"] --> R["질문 라우터<br/>classifyQuestion"]
    R -->|실시간 외부 정보| E["거절 응답 (external_required)"]
    R -->|순수 인사말| G["안내 응답 (general)"]
    R -->|RAG 대상| P["병렬 검색 (src/lib/server/rag.ts)"]
    P --> V["로컬 임베딩 (384d)<br/>+ Supabase vector_search RPC"]
    P --> F["faqs 키워드 검색<br/>rankFaqs"]
    V --> M["partitionByRelevance<br/>(하한 + 상대 마진) → 상위 3개"]
    F --> M
    M -->|근거 없음| N["Strict RAG 무근거 안내"]
    M -->|근거 있음| C["번호 매긴 컨텍스트 [1..n]<br/>+ 인용 지시 프롬프트"]
    C --> L["Groq Chat Completions<br/>JSON 또는 SSE"]
    M -.-> T["RetrievalTrace<br/>(후보·점수·탈락 사유·소요 시간)"]
    T -.-> U
    L --> U
```

### `/api/chat` 응답 (v7)

```text
POST /api/chat { message, history?, category?, stream? }

stream 생략/false → 200 application/json
  { answer, answerMode, sources[], trace? }

stream: true (RAG 답변일 때) → 200 text/event-stream
  event: meta   { answerMode, sources[], trace? }
  event: delta  { text }            ← 토큰 단위 반복
  event: done   { trace? }          ← generationMs 포함
  event: error  { error }
```

인사·외부 정보 차단·근거 없음 응답은 `stream: true`여도 JSON으로 즉시 반환합니다. `RAG_TRACE_ENABLED=false`이면 `trace` 필드를 생략합니다.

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
    F --> G["pgvector 색인<br/>새 청크를 모두 넣은 뒤 옛 청크 삭제"]
    G --> H["상태 READY 갱신"]
```

상세 엔드포인트와 모듈 맵은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 정리되어 있습니다.

## 6. 관리자 기능과 보안 구조

- **인증 및 세션:** `POST /api/admin/login`은 `ADMIN_API_TOKEN`을 SHA-256 해싱 후 `crypto.timingSafeEqual`로 상수 시간 비교하고, HMAC-SHA256 서명 토큰을 `HttpOnly`·`SameSite=Lax` 쿠키로만 발급합니다(응답 본문에 세션 미노출).
- **접근 제어:** 프로덕션에서 `ADMIN_API_TOKEN`이 미설정된 경우 모든 관리자 API 요청을 거부(`401`)합니다.
- **업로드 및 입력 방어:** 클라이언트·서버가 동일한 업로드 정책(`src/lib/file-type.ts`)을 공유하며, 경로 탐색 문자 제거(`sanitizeFilename`), 문서 ID UUID 형식 검증(`isValidDocumentId`), FAQ `ILIKE` 와일드카드 이스케이프, DB 삽입 실패 시 Storage 롤백 정리를 적용했습니다.
- **DB 접근 제한:** 모든 테이블에 RLS를 켜고 정책은 두지 않아, 공개용 `anon` 키로는 테이블과 RPC에 접근할 수 없습니다. 앱은 서버의 `service_role` 키만 쓰므로 동작은 같습니다.
- **요청 횟수 제한:** 한 주소에서 `/api/chat`과 `/api/search`는 각각 1분에 30회, `/api/admin/login`은 15분에 10회까지 받고 넘으면 `429`와 `Retry-After`를 돌려줍니다. 주소는 클라이언트가 지어낼 수 없도록 `x-forwarded-for`의 오른쪽(우리 프록시가 붙인 값)에서 읽습니다.
- **키 격리:** `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `ADMIN_API_TOKEN`은 서버 환경변수로만 사용하며, Gemini OCR 요청도 URL 쿼리가 아닌 `x-goog-api-key` 헤더로 전달합니다.

## 7. 기술 스택 및 선택 이유

| 영역 | 선택 기술 | 선택 이유 |
| --- | --- | --- |
| 웹/API | Next.js 15 App Router, React 19, TypeScript, Tailwind CSS | 프론트엔드와 서버 전용 API 라우트를 단일 타입 안전 코드베이스로 관리 |
| DB/벡터 | Supabase PostgreSQL + `pgvector` (HNSW) | 문서 메타데이터, FAQ, Storage, 벡터 인덱스를 단일 백엔드로 통합 |
| 임베딩 | `@huggingface/transformers` (`Xenova/multilingual-e5-small`) | 한국어 지원 384차원 모델을 무료·로컬 실행해 외부 API 의존 최소화 |
| 답변 생성 | Groq Chat Completions (모델 폴백, SSE 스트리밍) | 낮은 지연 시간으로 근거 기반 한국어 답변 생성, 429 시 후보 모델 순차 폴백 |
| 스트리밍 | 표준 `ReadableStream` + 자체 SSE 파서(`src/lib/sse.ts`) | 의존성 추가 없이 서버·Groq 클라이언트·브라우저가 같은 파서를 공유 |
| 스캔 OCR | Google Gemini Vision API (선택) | 텍스트 레이어가 없는 스캔 PDF 업로드 시에만 조건부 호출 |

## 8. 인터랙티브 포트폴리오 데모 (API 키·DB 불필요)

- **공개 데모 URL:** https://nerueldev.github.io/hfa-portfolio/ (GitHub Pages 자동 배포: `.github/workflows/pages.yml`)
- 외부 API 키, Supabase, 유료 LLM 없이 브라우저에서 바로 채팅(스트리밍·인용·검색 과정 패널)·검색·관리자 업로드/재처리/삭제를 체험할 수 있는 **정적 데모 빌드**를 지원합니다.

| 인터랙티브 데모 채팅 (검색 과정 패널) | 인터랙티브 데모 관리자 |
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
| 답변 생성 | 실제 질문 라우터·키워드 스코어링 기반 결정적 데모 응답 (LLM 미호출, 스트리밍은 재생) | 로컬 384d 임베딩 + Groq Chat Completions (SSE) |
| 검색 과정 패널 | 키워드 점수를 0.78~0.94로 정규화한 의사 유사도 | e5 코사인 유사도, 실제 하한·마진·컷오프, 소요 시간 |
| 문서 업로드 | 브라우저 메모리 내 색인 (`.txt` 업로드 시 즉시 검색 반영, 서버 저장 없음) | 6종 포맷 서버 파싱 + 스캔 PDF Gemini OCR + pgvector 저장 |
| 관리자 인증 | 체험용 데모 로그인(`demo-admin` 또는 원클릭 버튼) | `ADMIN_API_TOKEN` 상수시간 검증 + `HttpOnly` HMAC 세션 쿠키 |
| 외부 API 호출 | 없음 (Pretendard 웹폰트 CDN만 로드) | Supabase, Groq, 조건부 Gemini OCR |

## 9. 구현 범위와 기술적 한계

- **데모 모드와 실제 서비스 분리:** 정적 데모는 외부 API 없이 체험할 수 있도록 브라우저 내 합성 데이터로 동작하며, 모든 답변과 상단 배너에 실제 LLM 추론이 아님을 명시합니다. 실제 DB 연결 시 문서 업로드 후 RAG 검색·채팅이 동작합니다.
- **인용 정확도는 모델에 의존:** 번호 체계는 코드로 보장하지만, 모델이 문장에 올바른 `[n]`을 붙이는지는 프롬프트 지시에 의존합니다. 존재하지 않는 번호는 링크로 바꾸지 않습니다.
- **동기식 인제스천:** 문서 업로드/재처리 시 서버 요청 내에서 파싱·임베딩·색인을 완료합니다. 대용량 문서 다건 동시 처리 시에는 별도 작업 큐(Queue/Worker) 분리가 필요합니다.
- **요청 제한은 프로세스별로 집계:** 서버를 여러 대로 늘리면 대수만큼 한도가 늘어나고, 같은 공유기를 쓰는 사람들은 한도를 나눠 씁니다. 프록시 없이 직접 노출하면 주소를 위조할 수 있습니다. 규모가 커지면 Redis 같은 공용 저장소로 옮겨야 합니다.
- **공개 검색 엔드포인트 특성:** `/api/chat`과 `/api/search`는 비인증 사용자에게 매칭된 문서 발췌문을 반환하고, `trace`는 탈락한 후보의 문서명·점수도 포함합니다. 공개 환경에서는 공개 가능한 문서만 색인하거나 `RAG_TRACE_ENABLED=false`로 trace를 끄세요.

## 10. 로컬 실행 및 설치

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
| `TRUSTED_PROXY_HOPS` | 선택 | 앱 앞에 있는 신뢰하는 프록시 수, 요청 제한의 주소 판별에 사용 (기본 `1`) |
| `RAG_SIMILARITY_THRESHOLD` | 선택 | 벡터 검색 유사도 하한 (기본 `0.8`) |
| `RAG_TRACE_ENABLED` | 선택 | `false`이면 `/api/chat` 응답에서 `trace` 생략 (기본 포함) |

### Supabase 마이그레이션

새 Supabase 프로젝트에 `supabase/migrations/`의 SQL을 파일명 순서대로 1회 적용합니다.

1. `20240901000000_create_tables.sql` — 기본 테이블·트리거·초기 인덱스
2. `20240901000100_create_rpc_functions.sql` — 벡터 검색 및 청크 관리 RPC
3. `20240901000200_migrate_to_gemini_embedding.sql` — 임베딩 차원 변경 이력
4. `20240902000000_improve_vector_search.sql` — 최종 384차원 벡터 및 HNSW 인덱스
5. `20261223000000_lock_down_public_access.sql` — RLS 활성화, 공개 역할의 테이블·함수 권한 회수
6. `20261223000100_swap_document_chunks.sql` — 재색인용 청크 교체 함수 (새 코드보다 먼저 적용)

> **주의:** 이미 데이터가 있는 DB에 전체 SQL을 재실행하지 마세요. 차원 변경 마이그레이션에 `TRUNCATE`가 포함되어 있습니다. 이미 운영 중이라면 아직 적용하지 않은 파일만 순서대로 적용하세요.

## 11. 테스트 및 품질 검증

외부 API 키 없이 로컬과 GitHub Actions(`.github/workflows/ci.yml`)에서 전체 검증을 재현할 수 있습니다.

```bash
npm run lint
npm run typecheck
npm test
npm run eval
npm run build
```

- **단위 테스트 (`npm test`, 68건):** `scripts/run-tests.mjs`가 `src/**/*.test.ts`를 자동 탐색해 실행합니다. 질문 라우팅, 키워드 추출·FAQ 랭킹·상대 유사도 분할, retrieval trace 번호 매김, 인용 링크 변환, SSE 인코딩/증분 파싱(임의 청크 분할), Groq 스트리밍과 429 폴백, Parent-Child 청킹, 6종 문서 파서, RAG 컨텍스트/출처 포맷, 요청 횟수 제한, 재색인 실패 시 이전 색인 유지, 관리자 세션 서명·위조 거부, 업로드 검증, OCR 헤더 전달, 평가 지표 계산을 검증합니다.
- **오프라인 평가 (`npm run eval`):** [3. 평가 결과](#3-평가-결과) 참고. CI에서도 매번 실행합니다.
- **오프라인 프로덕션 빌드:** CI와 동일하게 dummy 환경변수만으로 `npm run build`를 검증합니다.
- **스크린샷 재현:** `npm run screenshots` 실행 시 Playwright가 mock API(채팅은 SSE)로 실서비스 화면 5장을 재생성하고, `out/`에 정적 데모가 있으면 데모 화면 3장도 함께 촬영합니다(최초 1회 `npx playwright install chromium` 필요).

## 라이선스

이 저장소는 포트폴리오 열람용으로 공개합니다. 별도의 오픈소스 라이선스를 부여하지 않으므로 모든 권리는 제작자에게 있습니다. 코드·디자인·문서를 복제·수정·재배포하거나 다른 곳에 쓰려면 먼저 제작자에게 문의해 주세요. 문의: [GitHub @nerueldev](https://github.com/nerueldev)
