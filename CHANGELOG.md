# Changelog

## Unreleased

### 수정
- **출처 카드가 AI가 읽지 못한 문서를 가리키던 문제:** 근거를 이어 붙인 뒤 앞 1,800자만 남겨서, 부모 청크가 길면 2·3번째 문서가 프롬프트에서 사라졌는데도 출처로 표시됐습니다. 이제 근거마다 핵심 문장을 먼저 담고, 프롬프트에 들어간 근거만 `sources`와 trace에 "사용"으로 남깁니다(`src/lib/server/rag-context.ts`). 들어가지 못한 후보는 trace에 `over_budget`(분량 초과)으로 표시합니다.

- **재색인에 실패하면 문서가 검색에서 사라지던 문제:** 옛 청크를 먼저 지우던 순서를 바꿔, 새 청크가 모두 들어간 뒤에만 옛 청크를 지웁니다(`src/lib/server/document-index.ts`). 실패한 문서는 이전 색인으로 계속 검색되고 관리자 화면에 "재처리 실패 · 이전 내용 사용 중"으로 표시됩니다. **배포 전에 `20261223000100_swap_document_chunks.sql`을 먼저 적용해야 합니다.**
- **데모가 "강아지 키워도 되나요?"에 답하지 않던 문제:** 반려동물과 층간소음이 한 FAQ에 묶여 있어 목줄과 소음 규칙만 나왔습니다. 주제별로 나누고 사육 가능 여부를 정한 가상 규정을 추가했습니다. 평가셋은 25문항이 됐습니다.

### 보안
- **DB 접근 제한:** Supabase는 테이블과 함수를 공개용 역할(`anon`, `authenticated`)에도 열어 둡니다. 모든 테이블에 RLS를 켜고 두 역할의 권한을 회수했습니다. 기존 DB에는 `20261223000000_lock_down_public_access.sql`만 추가로 적용하면 됩니다.
- **요청 횟수 제한:** 로그인 없이 부를 수 있는 채팅·검색과 관리자 로그인에 주소별 한도를 넣었습니다(`src/lib/server/rate-limit.ts`). 넘으면 `429`와 `Retry-After`를 돌려줍니다.

## 7.0.0

기존 기능과 디자인 체계는 유지하고, **답변 근거를 사용자가 검증할 수 있게 만드는 기능**과 **검색 품질 측정**을 추가한 릴리즈입니다. 결정의 이유는 `docs/DESIGN_NOTES.md`, 평가 방법과 결과는 `docs/EVAL.md`에 있습니다.

### 새 기능
- **근거 추적 패널:** 답변마다 "검색 과정 보기"에서 질문 분류, 키워드, 유사도 하한·상대 마진·컷오프, 후보별 점수와 사용/탈락 사유, 검색·생성 소요 시간을 보여 줍니다(`RetrievalTrace`, `src/lib/trace.ts`, `RetrievalTracePanel`). 실서비스와 데모가 같은 구조를 씁니다.
- **본문 인용:** 컨텍스트 번호를 `sources` 순서와 맞추고 모델에 `[n]` 표기를 지시합니다. UI는 `[n]`을 출처 카드로 이동·강조하는 칩으로 바꾸고, 인용된 출처를 구분해 표시합니다(`src/lib/citations.ts`).
- **SSE 스트리밍:** `/api/chat`에 `stream: true`를 보내면 `meta → delta → done` 이벤트로 응답합니다. 출처를 첫 토큰보다 먼저 보내고, Groq 모델 폴백은 첫 토큰 이전에만 수행합니다(`generateStream`, `src/lib/sse.ts`). 데모는 결정적 답변을 스트리밍처럼 재생합니다.
- **오프라인 평가:** `npm run eval`이 24문항으로 라우팅 정확도, Hit@1/3, MRR, 오거절률, 무근거 질문 거절률을 계산합니다. `--target live`로 실행 중인 서버도 평가할 수 있고, CI에서 매번 실행합니다.

### 검색 품질 (평가로 찾은 문제)
- 의문사 어간(`언제·얼마·어디·누구·어떻게…`)으로 시작하는 토큰과 구어체 어미(`돼요`, `내야` 등)를 키워드에서 제외했습니다. "…언제인가요?"로 끝나는 질문이 같은 어미의 FAQ에 매칭되던 문제입니다. 실서비스 FAQ 검색에도 적용됩니다.
- 데모 청크의 최소 키워드 점수를 2로 올렸습니다. 무근거 질문 거절률 25% → 50%, 케이스 통과율 87.5% → 91.7%, Hit@3는 100%로 유지했습니다.
- 상대 유사도 컷오프를 반올림해, 경계값과 정확히 같은 후보가 부동소수점 오차로 탈락하지 않게 했습니다.

### API (하위 호환)
- `/api/chat` 응답에 `trace` 필드를 추가했습니다. `RAG_TRACE_ENABLED=false`로 생략할 수 있습니다.
- `stream` 요청 필드를 추가했습니다. 생략하면 기존과 같은 JSON 응답입니다.

### 수정
- 사이드바 버전이 `v5.0.3`으로 고정돼 있던 문제를 고쳤습니다. 빌드 시 `package.json` 버전을 주입합니다.
- 모바일에서 "검색 과정 보기" 라벨이 줄바꿈되지 않게 했습니다.

### 스크린샷·도구
- `npm run screenshots`가 채팅 mock을 SSE로 보내 실제 스트리밍 경로를 거쳐 촬영하고, 입장 애니메이션이 끝난 뒤 찍습니다(이전 데모 스크린샷은 애니메이션 도중이라 흐리게 찍혔습니다). `out/`에 정적 데모가 있으면 데모 화면도 함께 촬영합니다.
- 스크린샷 스크립트가 종료할 때 `next-server` 자식 프로세스까지 정리합니다.

### 테스트
- 단위 테스트 35건 → 50건. SSE 인코딩/증분 파싱, Groq 스트리밍·429 폴백, trace 번호 매김, 인용 변환 경계 조건, FAQ 랭킹, 상대 유사도 분할, 평가 지표 계산을 추가했습니다.

### 문서
- README에 평가 결과, 설계 결정과 트러블슈팅, `/api/chat` 응답 형식을 추가하고, `docs/DESIGN_NOTES.md`, `docs/EVAL.md`, `docs/eval-demo.md`를 추가했습니다.

## 6.0.0

`v6.0.0-alpha.1` ~ `v6.0.0-rc.2`의 아키텍처 리팩터링, 보안·의존성 강화, 인터랙티브 정적 데모, GitHub Pages 자동 배포를 포함한 정식 릴리즈입니다.

### 주요 변경
- **모듈화 및 AI 컨텍스트 최적화:** `AdminDashboard`·`/api/admin`·`/api/chat`·`/api/search`·`ingestion` 책임 분리, 데드 코드/미사용 패키지 제거, 기능별 테스트 코로케이션(35건), 루트 `AGENTS.md` 및 `docs/ARCHITECTURE.md` 추가.
- **보안 및 의존성:** Gemini OCR `x-goog-api-key` 헤더 전환 및 25초 타임아웃, 관리자 UUID 검증·파일명 정규화·Storage 롤백, FAQ `ILIKE` 이스케이프, `next` `15.5.29` 및 `zod` `^4.6.7` 업그레이드(프로덕션 취약점 0건).
- **인터랙티브 포트폴리오 데모:** 외부 API/DB 없이 동작하는 클라이언트 데모 모드(`NEXT_PUBLIC_DEMO_MODE=true`), 정적 export(`npm run build:demo`), GitHub Pages 자동 배포 워크플로(`.github/workflows/pages.yml`), README 데모 링크 및 아키텍처 문서 정비.

## 6.0.0-rc.2

### 인터랙티브 포트폴리오 데모
- 외부 API 키·Supabase·유료 LLM 없이 체험할 수 있는 클라이언트 데모 엔진(`src/lib/demo/config.ts`, `fixtures.ts`, `engine.ts`)을 추가했습니다.
- `NEXT_PUBLIC_DEMO_MODE=true` 활성화 시 기존 UI(`DashboardShell`, `ChatInterface`, `SearchBar`, `AdminDashboard`)를 그대로 재사용해 AI 상담, 출처 표시, 색인 검색, 관리자 데모 로그인·문서 업로드(`.txt` 실시간 색인)·재처리·삭제를 브라우저에서 체험할 수 있습니다.
- 데모 모드 상단 배너와 응답 하단 안내 문구로 실제 LLM/DB 추론이 아님을 명확히 구분했습니다.
- GitHub Pages 정적 호스팅을 위한 `npm run build:demo`(`scripts/build-demo.mjs`, `out/` + `.nojekyll`)를 추가하고 실제 서비스 API 라우트는 변경 없이 보존했습니다.

### 보안 및 검증
- `zod`를 `^4.6.7`로 업그레이드해 프로덕션 의존성 취약점(`npm audit --omit=dev`)을 **0건**으로 해소했습니다.
- Git 전체 이력(9개 커밋) 민감정보 스캔 결과 실제 API 키·비밀정보 노출 0건을 확인했습니다.
- 데모 엔진 단위 테스트 3건을 추가(총 35건 통과)하고, Playwright 브라우저로 정적 데모의 채팅·검색·관리자·모바일 반응형·외부 API 미호출(`apiRequests=0`)을 검증하고 데모 스크린샷(`docs/screenshots/demo-*.png`)을 생성했습니다.

## 6.0.0-rc.1

### 보안 및 안정성
- Gemini Vision OCR(`src/lib/ingestion/ocr.ts`)이 API 키를 URL 쿼리 대신 `x-goog-api-key` 헤더로 전달하고, 25초 타임아웃(`AbortController`)을 적용하도록 개선했습니다.
- 관리자 API(`src/lib/server/admin-documents.ts`)에 문서 ID UUID 형식 검증(`isValidDocumentId`), 업로드 파일명 경로/제어문자 정규화(`sanitizeFilename`), DB 삽입 실패 시 Storage 롤백 정리를 추가했습니다.
- FAQ 키워드 검색(`src/lib/server/rag.ts`)에 `ILIKE` 와일드카드(`%`, `_`, `\`) 이스케이프를 적용했습니다.
- `npm audit fix`(비파괴 범위)로 `next`, `sharp`, `source-map-js`, `cross-spawn` 등의 취약점을 해결했습니다(프로덕션 Critical 1건 → 0건, 전체 18건 → 7건).

### UI/UX 및 문서
- 파일 업로드 입력 초기화 처리로 동일 파일 재선택 시에도 `onChange`가 안정적으로 동작하도록 개선했습니다.
- 포트폴리오용 `README.md`를 전면 정비(문제·배경, Mermaid 아키텍처 다이어그램 2종, 보안 구조, 기술 선택 이유, 구현 범위·한계, 재현·검증 절차)하고 CI 배지 저장소 경로를 수정했습니다.
- OCR 헤더 전달 및 관리자 입력 검증 단위 테스트 3건을 추가했습니다(총 32건).

## 6.0.0-alpha.1

### 구조 및 리팩터링
- `AdminDashboard`를 인증(`AdminLoginCard`), 업로드(`DocumentUploadPanel`), 문서 목록(`DocumentListSection`) 컴포넌트로 분리했습니다.
- `/api/admin/[...path]` 라우트에서 인증·문서 CRUD·상태 검증 로직을 `src/lib/server/admin-documents.ts`로 분리했습니다.
- `/api/chat`과 `/api/search`의 벡터 검색·FAQ 조회·프롬프트/출처 구성을 타입 안전한 `src/lib/server/rag.ts`로 통합했습니다.
- `src/lib/server/ingestion.ts`에서 포맷별 문서 파싱 및 스캔 PDF OCR 분기를 `src/lib/ingestion/parse.ts`로 분리했습니다.
- 클라이언트·서버 업로드 확장자 및 용량(25MB) 검증을 `src/lib/file-type.ts`로 단일화하고, 중복 헬퍼(`isGreetingOnly`, `getGeminiApiKeys`)와 타입을 정리했습니다.
- 미사용 UI 컴포넌트 4개(`Avatar`, `Badge`, `InputField`, `SectionHeader`), 미사용 함수(`embedDocument`), 미사용 패키지(`clsx`, `tailwind-merge`, `dotenv`)를 제거했습니다.

### 테스트 및 AI 컨텍스트 최적화
- 단일 `src/lib/routing.test.ts`에 몰려 있던 테스트를 기능별 코로케이션 테스트(`routing`, `retrieval`, `chunking_ext`, `admin-session`, `parsers`, `rag`, `file-type`)로 분리하고 5건의 단위 테스트를 추가했습니다(총 29건).
- 루트 `AGENTS.md`와 통합 아키텍처 문서 `docs/ARCHITECTURE.md`를 추가하고, `src/analysis/*.md`를 정리했습니다.

## 5.0.3

### 화면
- 관리자 문서 목록의 파일 형식을 MIME 문자열 대신 PDF·DOCX·HWPX·PPTX·XLSX·TXT 같은 짧은 표기로 보여 줍니다. 알 수 없는 형식은 확장자 대문자, 확장자도 없으면 "파일"로 표시합니다.
- `/search`에 직접 들어가면 헤더 제목이 비어 있던 문제를 고쳤습니다. 헤더가 사이드바 메뉴에서만 제목을 찾던 것이 원인이었습니다.
- 스크린샷 전체를 다시 촬영했습니다.

### 런타임·CI
- 요구 Node.js 버전을 22 이상으로 올리고(`engines`), CI를 Node 22에서 실행합니다.
- `actions/checkout`, `actions/setup-node`를 v7로 올렸습니다.

### 저장소
- MIT 라이선스를 추가하고 README에 표기했습니다. (이후 포트폴리오 열람 전용 고지로 변경되었습니다. 현재 조건은 README의 라이선스 항목을 따릅니다.)
- GitHub 저장소 설명과 토픽을 설정했습니다.

### 테스트
- 파일 형식 표기 변환 테스트를 추가했습니다.

## 5.0.2

### 보안
- 관리자 로그인 응답 본문에서 세션 값을 제거했습니다. 세션은 HttpOnly 쿠키로만 전달합니다.
- 관리자 토큰 비교를 SHA-256 해시 후 `crypto.timingSafeEqual`로 수행하는 상수 시간 비교로 변경했습니다.
- 관리자 대시보드가 `Authorization: Bearer session:` 헤더 대신 쿠키(`credentials: "include"`)로만 인증합니다.

### 테스트
- `npm test`가 tsx로 `src/**/*.test.ts`를 실제로 실행하도록 변경했습니다(Node 20 지원).

### 설정
- `.env.example`을 README의 모든 환경변수를 담은 빈 값 템플릿으로 정리했습니다.
- `.gitignore`가 `.env.example`을 제외한 모든 `.env*` 파일을 무시합니다.

### CI
- GitHub Actions 워크플로를 추가했습니다(Node 20, lint → typecheck → test → build, dummy env, `contents: read`).
- `actions/checkout`, `actions/setup-node`를 v5로 올려 Actions 런타임의 Node 20 사용 중단 경고를 없앴습니다.

### 스크린샷
- Playwright 기반 `npm run screenshots`를 추가하고, mock fixture로 촬영한 채팅·색인 검색(관리자 탭)·관리자·모바일·다크 테마 화면을 `docs/screenshots/`에 포함했습니다.

### 문서
- README에 CI 배지, 버전, 스크린샷 표, 검증 방식 섹션을 추가하고 `/search` 경로 설명을 실제 메뉴 구성에 맞췄습니다.
