import type { AnswerMode } from './routing';
import type { RetrievalTrace } from './trace';

export type Source = {
  documentId: string;
  documentName: string;
  chunkId: string;
  score?: number | null;
  pageNumber?: number | null;
  sectionTitle?: string | null;
  excerpt?: string | null;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  confidence?: '높음' | '보통' | '낮음';
  answerMode?: AnswerMode;
  trace?: RetrievalTrace;
  /** True while SSE deltas are still arriving. */
  streaming?: boolean;
};

export type SearchResult = {
  id: string;
  documentId: string;
  documentName: string;
  chunkId: string;
  score: number | null;
  pageNumber?: number | null;
  sectionTitle?: string | null;
  excerpt?: string | null;
  category?: string | null;
};

export type AdminDocumentItem = {
  id: string;
  filename: string;
  file_type: string | null;
  status: string;
  ocr_used: number | boolean;
  chunk_count: number;
  created_at: string;
  updated_at: string;
  error_message: string | null;
};

export type AdminOverview = {
  totalDocuments: number;
  readyDocuments: number;
  errorDocuments: number;
};
