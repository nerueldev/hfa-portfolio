import { splitChildChunks, splitParentChunks } from '@/lib/chunking_ext';
import { validateUploadFile } from '@/lib/file-type';
import { extractKeywords, scoreFaq } from '@/lib/retrieval';
import { classifyQuestion, isGreetingOnly, type AnswerMode } from '@/lib/routing';
import type { AdminDocumentItem, AdminOverview, SearchResult, Source } from '@/lib/types';
import {
  faqToSource,
  INITIAL_DEMO_CHUNKS,
  INITIAL_DEMO_DOCUMENTS,
  INITIAL_DEMO_FAQS,
  type DemoChunkEntry,
} from './fixtures';

export type DemoChatResponse = {
  answer: string;
  answerMode: AnswerMode;
  sources: Source[];
};

const DEMO_NOTICE =
  '\n\n---\n*※ 인터랙티브 데모 안내: 이 답변은 실제 LLM·DB를 호출하지 않고 브라우저 내 가상 아파트 규약 데이터로 생성된 체험 응답입니다.*';

let demoDocuments: AdminDocumentItem[] = INITIAL_DEMO_DOCUMENTS.map((d) => ({ ...d }));
let demoChunks: DemoChunkEntry[] = INITIAL_DEMO_CHUNKS.map((c) => ({ ...c }));
let demoAuthenticated = false;

export function resetDemoState() {
  demoDocuments = INITIAL_DEMO_DOCUMENTS.map((d) => ({ ...d }));
  demoChunks = INITIAL_DEMO_CHUNKS.map((c) => ({ ...c }));
  demoAuthenticated = false;
}

function scoreChunk(chunk: DemoChunkEntry, keywords: string[]): number {
  return keywords.reduce((sum, k) => {
    const titleHit = chunk.sectionTitle.includes(k) || chunk.documentName.includes(k) ? 2 : 0;
    const bodyHit = `${chunk.excerpt} ${chunk.keywords}`.includes(k) ? 1 : 0;
    return sum + titleHit + bodyHit;
  }, 0);
}

/** Deterministic in-browser search over synthetic chunks and visitor-uploaded demo docs. */
export function runDemoSearch(query: string): SearchResult[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const keywords = extractKeywords(trimmed);
  const terms = keywords.length > 0 ? keywords : [trimmed];

  const ranked = demoChunks
    .map((chunk) => ({ chunk, rawScore: scoreChunk(chunk, terms) }))
    .filter(({ rawScore }) => rawScore > 0)
    .sort((a, b) => b.rawScore - a.rawScore)
    .slice(0, 6);

  const maxScore = ranked[0]?.rawScore ?? 1;
  return ranked.map(({ chunk, rawScore }) => ({
    id: chunk.id,
    documentId: chunk.documentId,
    documentName: chunk.documentName,
    chunkId: chunk.id,
    pageNumber: chunk.pageNumber,
    sectionTitle: chunk.sectionTitle,
    excerpt: chunk.excerpt,
    score: Number((0.78 + (rawScore / Math.max(maxScore, 1)) * 0.16).toFixed(2)),
  }));
}

/** Deterministic in-browser chat using the real routing & keyword-scoring logic. */
export function runDemoChat(message: string): DemoChatResponse {
  const route = classifyQuestion(message);
  if (route === 'UNSUPPORTED_EXTERNAL') {
    return {
      answer: '현재 연결된 주택관리 문서 및 AI 지식으로는 실시간 외부 정보(날씨, 주가 등)를 확인할 수 없습니다.',
      answerMode: 'external_required',
      sources: [],
    };
  }

  if (route === 'GENERAL_ALLOWED' && isGreetingOnly(message)) {
    return {
      answer:
        '안녕하세요! 주택관리 전문 AI 도우미(인터랙티브 데모)입니다. 관리비, 주차 등록, 누수, 전입신고, 반려동물 등 가상 아파트 규약에 대해 질문해 보세요.',
      answerMode: 'general',
      sources: [],
    };
  }

  const keywords = extractKeywords(message);
  const faqMatches = keywords.length
    ? INITIAL_DEMO_FAQS
        .map((faq) => ({ faq, score: scoreFaq(faq, keywords) }))
        .filter(({ score }) => score >= 1)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2)
        .map(({ faq }) => faq)
    : [];

  const chunkMatches = runDemoSearch(message).slice(0, 3);

  if (faqMatches.length === 0 && chunkMatches.length === 0) {
    return {
      answer:
        '현재 데모에 등록된 가상 주택관리 규약 및 FAQ에서 질문과 일치하는 정보를 찾지 못했습니다. "관리비", "주차 등록", "누수", "전입신고", "반려동물" 등으로 질문해 보시거나 관리자 탭에서 TXT 문서를 직접 업로드해 체험해 보세요.',
      answerMode: 'rag',
      sources: [],
    };
  }

  const primaryAnswer =
    faqMatches[0]?.answer ??
    `등록된 문서 **${chunkMatches[0].documentName}**에서 관련 내용을 찾았습니다:\n\n${chunkMatches[0].excerpt}`;

  const sources: Source[] = [
    ...faqMatches.map(faqToSource),
    ...chunkMatches.map((m) => ({
      documentId: m.documentId,
      documentName: m.documentName,
      chunkId: m.chunkId,
      score: m.score,
      pageNumber: m.pageNumber,
      sectionTitle: m.sectionTitle,
      excerpt: m.excerpt,
    })),
  ];

  return {
    answer: `${primaryAnswer}${DEMO_NOTICE}`,
    answerMode: 'rag',
    sources,
  };
}

export function isDemoAdminAuthenticated(): boolean {
  return demoAuthenticated;
}

export function loginDemoAdmin(token: string): boolean {
  if (!token.trim()) return false;
  demoAuthenticated = true;
  return true;
}

export function getDemoDocuments(): AdminDocumentItem[] {
  return demoDocuments.map((d) => ({ ...d }));
}

export function getDemoOverview(): AdminOverview {
  return {
    totalDocuments: demoDocuments.length,
    readyDocuments: demoDocuments.filter((d) => d.status === 'READY').length,
    errorDocuments: demoDocuments.filter((d) => d.status === 'ERROR').length,
  };
}

export async function uploadDemoDocument(file: {
  name: string;
  size: number;
  type?: string;
  text?: () => Promise<string>;
}): Promise<{ ok: true; document: AdminDocumentItem } | { ok: false; error: string }> {
  const validation = validateUploadFile(file);
  if (!validation.ok) {
    return {
      ok: false,
      error:
        validation.code === 'unsupported_format'
          ? '지원하지 않는 파일 형식입니다.'
          : '파일은 25MB 이하만 업로드할 수 있습니다.',
    };
  }

  const now = new Date().toISOString();
  const docId = `demo-upload-${Date.now()}`;
  let chunkCount = 4;

  // If the visitor uploads a TXT file, chunk it in-browser so it is immediately searchable!
  if (validation.extension === 'txt' && file.text) {
    try {
      const content = (await file.text()).trim();
      if (content) {
        const parents = splitParentChunks(content);
        const children = splitChildChunks(parents);
        chunkCount = Math.max(children.length, 1);
        const addedChunks: DemoChunkEntry[] = children.slice(0, 20).map((c, idx) => ({
          id: `${docId}-c-${idx}`,
          documentId: docId,
          documentName: file.name,
          pageNumber: 1,
          sectionTitle: `${file.name} #${idx + 1}`,
          excerpt: c.content,
          keywords: extractKeywords(c.content).join(' '),
        }));
        demoChunks = [...addedChunks, ...demoChunks];
      }
    } catch {
      // Fall back to synthetic chunk count if reading fails.
    }
  } else {
    demoChunks = [
      {
        id: `${docId}-c-0`,
        documentId: docId,
        documentName: file.name,
        pageNumber: 1,
        sectionTitle: `${file.name} (데모 색인)`,
        excerpt: `[데모 색인 샘플] ${file.name} 문서가 브라우저 내 데모 저장소에 등록되었습니다. 실제 서비스에서는 서버 파서와 로컬 384차원 임베딩으로 색인됩니다.`,
        keywords: extractKeywords(file.name).join(' '),
      },
      ...demoChunks,
    ];
  }

  const newDoc: AdminDocumentItem = {
    id: docId,
    filename: file.name,
    file_type: file.type || validation.extension.toUpperCase(),
    status: 'READY',
    ocr_used: false,
    chunk_count: chunkCount,
    created_at: now,
    updated_at: now,
    error_message: null,
  };

  demoDocuments = [newDoc, ...demoDocuments];
  return { ok: true, document: newDoc };
}

export function reprocessDemoDocument(docId: string): boolean {
  const target = demoDocuments.find((d) => d.id === docId);
  if (!target) return false;
  const now = new Date().toISOString();
  demoDocuments = demoDocuments.map((d) =>
    d.id === docId
      ? { ...d, status: 'READY', chunk_count: Math.max(d.chunk_count, 6), error_message: null, updated_at: now }
      : d,
  );
  return true;
}

export function deleteDemoDocument(docId: string): boolean {
  const before = demoDocuments.length;
  demoDocuments = demoDocuments.filter((d) => d.id !== docId);
  demoChunks = demoChunks.filter((c) => c.documentId !== docId);
  return demoDocuments.length < before;
}
