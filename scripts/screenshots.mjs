// Captures README screenshots against a local production build.
// All API calls are intercepted with fictional housing FAQ fixtures, so no Supabase/Groq keys are used.
// The chat mock answers over SSE, so the screenshots exercise the real streaming client path.
// If a static demo export exists in out/ (npm run build:demo), demo-*.png are captured from it too.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const PORT = 3100;
const DEMO_PORT = 3210;
const BASE = `http://localhost:${PORT}`;
const OUT = 'docs/screenshots';
const nextBin = 'node_modules/next/dist/bin/next';
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'dummy-service-role-key',
  GROQ_API_KEY: 'dummy-groq-key',
  GEMINI_API_KEY: 'dummy-gemini-key',
  ADMIN_API_TOKEN: 'test-admin-token',
};

const chatFixture = {
  answer:
    '관리비는 매월 25일까지 납부하시면 됩니다. 관리규약 제12조에 따라 납부 기한이 지나면 미납 금액에 연체료가 부과됩니다 [1].\n\n자동이체를 신청하면 매월 25일에 등록한 계좌에서 자동으로 출금되며, 관리사무소 방문 또는 입주민 포털에서 신청할 수 있습니다 [1, 2].',
  answerMode: 'rag',
  sources: [
    { documentId: 'faq-3', documentName: '주택관리 FAQ (관리비)', chunkId: 'faq-3', pageNumber: null, sectionTitle: '관리비 납부일은 언제인가요?', excerpt: '관리비는 매월 25일까지 납부합니다. 자동이체는 관리사무소 방문 또는 입주민 포털의 [관리비] 메뉴에서 신청할 수 있습니다.' },
    { documentId: 'doc-1', documentName: '가상아파트 관리규약.pdf', chunkId: 'c-1', pageNumber: 7, sectionTitle: '제12조 관리비 납부', excerpt: '관리비는 매월 25일까지 관리주체가 지정한 계좌로 납부한다. 기한 내 납부하지 않은 경우 연체료를 부과한다.' },
  ],
  trace: {
    mode: 'live',
    route: 'RAG_REQUIRED',
    outcome: 'answered',
    keywords: ['관리비', '납부일'],
    threshold: 0.8,
    margin: 0.03,
    cutoff: 0.861,
    candidates: [
      { id: 'faq-3', kind: 'faq', label: '주택관리 FAQ (관리비)', detail: '관리비 납부일은 언제인가요?', score: 6, status: 'used', citation: 1 },
      { id: 'faq-9', kind: 'faq', label: '주택관리 FAQ (관리비)', detail: '관리비 고지서는 언제 나오나요?', score: 1, status: 'below_min_score' },
      { id: 'c-1', kind: 'chunk', label: '가상아파트 관리규약.pdf', detail: '제12조 관리비 납부', score: 0.891, status: 'used', citation: 2 },
      { id: 'c-4', kind: 'chunk', label: '가상아파트 관리규약.pdf', detail: '제31조 주차장 이용', score: 0.842, status: 'below_margin' },
      { id: 'c-9', kind: 'chunk', label: '2026 하반기 시설 점검 일정.xlsx', detail: '전입 및 시설 점검 안내', score: 0.818, status: 'below_margin' },
    ],
    timings: { retrievalMs: 184, generationMs: 1320 },
  },
};

/** Encode the chat fixture as the /api/chat SSE protocol: meta → delta* → done. */
function chatFixtureSse() {
  const event = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
  const { answer, trace, ...meta } = chatFixture;
  const deltas = answer.match(/[\s\S]{1,12}/g).map((text) => event('delta', { text }));
  return event('meta', { answerMode: meta.answerMode, sources: meta.sources, trace }) + deltas.join('') + event('done', { trace });
}

const searchFixture = {
  results: [
    { id: 's-1', documentId: 'doc-2', documentName: '가상아파트 주차장 운영 안내.pdf', chunkId: 's-1', pageNumber: 2, sectionTitle: '입주민 차량 등록', excerpt: '입주민 차량은 세대당 1대까지 무료 등록할 수 있습니다. 차량 등록증과 신분증을 지참하여 관리사무소에 신청하면 당일 등록됩니다.', score: 0.91 },
    { id: 's-2', documentId: 'doc-2', documentName: '가상아파트 주차장 운영 안내.pdf', chunkId: 's-2', pageNumber: 3, sectionTitle: '방문 차량', excerpt: '방문 차량은 경비실 또는 입주민 포털에서 사전 등록하면 최대 24시간 주차할 수 있습니다.', score: 0.86 },
    { id: 's-3', documentId: 'doc-1', documentName: '가상아파트 관리규약.pdf', chunkId: 's-3', pageNumber: 15, sectionTitle: '제31조 주차장 이용', excerpt: '두 번째 차량부터는 월 주차 요금을 관리비와 함께 부과한다. 요금은 입주자대표회의에서 정한다.', score: 0.83 },
  ],
};

const now = '2026-09-20T09:00:00.000Z';
const documents = [
  { id: 'doc-1', filename: '가상아파트 관리규약.pdf', file_type: 'application/pdf', status: 'READY', ocr_used: false, chunk_count: 48, created_at: now, updated_at: now, error_message: null },
  { id: 'doc-2', filename: '가상아파트 주차장 운영 안내.pdf', file_type: 'application/pdf', status: 'READY', ocr_used: false, chunk_count: 12, created_at: now, updated_at: now, error_message: null },
  { id: 'doc-3', filename: '2026 하반기 시설 점검 일정.xlsx', file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', status: 'EMBEDDING', ocr_used: false, chunk_count: 0, created_at: now, updated_at: now, error_message: null },
  { id: 'doc-4', filename: '스캔본 입주 안내문.pdf', file_type: 'application/pdf', status: 'ERROR', ocr_used: true, chunk_count: 0, created_at: now, updated_at: now, error_message: 'OCR 결과에서 텍스트를 찾지 못했습니다.' },
];

async function mockApis(page) {
  await page.route('**/api/chat', (route) =>
    route.fulfill({ status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' }, body: chatFixtureSse() }));
  await page.route('**/api/search?*', (route) => route.fulfill({ json: searchFixture }));
  await page.route('**/api/admin/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/overview')) return route.fulfill({ json: { overview: { totalDocuments: 4, readyDocuments: 2, errorDocuments: 1 } } });
    if (path.endsWith('/documents')) return route.fulfill({ json: { documents } });
    return route.fulfill({ json: { ok: true } });
  });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      await fetch(`${BASE}/chat`);
      return;
    } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('Next.js server did not start');
}

async function shootChat(page, base, file, { question = '관리비 납부일은 언제인가요?', openTrace = false, revealTrace = false } = {}) {
  await page.goto(`${base}/chat/`);
  await page.getByLabel('채팅 입력').fill(question);
  await page.getByLabel('메시지 전송').click();
  // The trace panel only renders once streaming has finished.
  await page.getByText('검색 과정 보기').first().waitFor();
  if (openTrace) await page.getByText('검색 과정 보기').first().click();
  if (revealTrace) await page.locator('details[open] ol li').last().scrollIntoViewIfNeeded();
  // Let the fade-up entrance animation finish so nothing is captured half-transparent.
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${file}` });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain' };

function serveStatic(dir, port) {
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(dir, pathname));
    if (!file.startsWith(normalize(dir))) { res.writeHead(403).end(); return; }
    if (pathname.endsWith('/')) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

async function shootDemo(browser) {
  if (!existsSync('out/index.html')) {
    console.log('Skipping demo screenshots: run `npm run build:demo` first (root base path).');
    return;
  }
  const server = await serveStatic('out', DEMO_PORT);
  const base = `http://localhost:${DEMO_PORT}`;
  try {
    const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light', locale: 'ko-KR' });
    await desktop.addInitScript(() => localStorage.setItem('theme', 'light'));
    const page = await desktop.newPage();
    await shootChat(page, base, 'demo-chat.png', { question: '관리비 언제까지 내야 돼요?', openTrace: true, revealTrace: true });

    await page.goto(`${base}/admin/`);
    await page.getByRole('button', { name: '데모 로그인' }).click();
    await page.getByText('업로드한 문서').waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/demo-admin.png` });
    await desktop.close();

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'light', locale: 'ko-KR' });
    await mobile.addInitScript(() => localStorage.setItem('theme', 'light'));
    await shootChat(await mobile.newPage(), base, 'demo-mobile.png', { question: '엘리베이터에 강아지 데리고 타도 되나요?' });
    await mobile.close();
  } finally {
    server.close();
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  if (process.env.SKIP_BUILD !== '1') {
    const build = spawnSync(process.execPath, [nextBin, 'build'], { stdio: 'inherit', env });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }

  // Own process group so the next-server child is stopped too (server.kill() alone can orphan it).
  const server = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT)], { stdio: 'ignore', env, detached: true });
  const browser = await chromium.launch();
  try {
    await waitForServer();
    const desktop = { viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'ko-KR' };

    const light = await browser.newContext(desktop);
    await light.addInitScript(() => localStorage.setItem('theme', 'light'));
    const page = await light.newPage();
    await mockApis(page);

    await shootChat(page, BASE, 'chat.png', { openTrace: true });

    // Search is reached from the admin "색인 검색" tab, not a sidebar menu.
    await page.goto(`${BASE}/admin`);
    await page.getByRole('tab', { name: '색인 검색' }).click();
    await page.getByLabel('검색어').fill('주차 등록');
    await page.getByLabel('검색어').press('Enter');
    await page.getByText('검색 결과 3건').waitFor();
    await page.screenshot({ path: `${OUT}/search.png` });

    await page.goto(`${BASE}/admin`);
    await page.getByText('업로드한 문서').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/admin.png` });
    await light.close();

    const dark = await browser.newContext({ ...desktop, colorScheme: 'dark' });
    await dark.addInitScript(() => localStorage.setItem('theme', 'dark'));
    const darkPage = await dark.newPage();
    await mockApis(darkPage);
    await shootChat(darkPage, BASE, 'dark.png');
    await dark.close();

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'light', locale: 'ko-KR' });
    await mobile.addInitScript(() => localStorage.setItem('theme', 'light'));
    const mobilePage = await mobile.newPage();
    await mockApis(mobilePage);
    await shootChat(mobilePage, BASE, 'mobile.png');
    await mobile.close();

    await shootDemo(browser);
  } finally {
    await browser.close();
    try { process.kill(-server.pid); } catch { server.kill(); }
  }
  console.log(`Screenshots saved to ${OUT}/`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
