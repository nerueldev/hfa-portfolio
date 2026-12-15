export const ALLOWED_UPLOAD_EXTENSIONS = new Set(['pdf', 'docx', 'xlsx', 'pptx', 'txt', 'hwpx']);
export const UPLOAD_ACCEPT_ATTR = '.pdf,.docx,.xlsx,.pptx,.txt,.hwpx';
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const mimeLabels: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'application/hwp+zip': 'HWPX',
  'application/haansofthwpx': 'HWPX',
  'application/vnd.hancom.hwpx': 'HWPX',
  'text/plain': 'TXT',
};

export function getFileExtension(filename: string): string {
  return filename.includes('.') ? (filename.split('.').pop()?.trim().toLowerCase() ?? '') : '';
}

export type UploadValidationResult =
  | { ok: true; extension: string }
  | { ok: false; code: 'unsupported_format' | 'invalid_size' };

export function validateUploadFile(file: { name: string; size: number }): UploadValidationResult {
  const extension = getFileExtension(file.name);
  if (!extension || !ALLOWED_UPLOAD_EXTENSIONS.has(extension)) {
    return { ok: false, code: 'unsupported_format' };
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, code: 'invalid_size' };
  }
  return { ok: true, extension };
}

/** Converts a stored MIME type into a short label such as PDF or DOCX for display. */
export function formatFileType(fileType: string | null | undefined, filename?: string): string {
  const value = fileType?.trim() ?? '';
  const known = mimeLabels[value.toLowerCase()];
  if (known) return known;
  // Values without a slash are already short labels (e.g. the server's extension fallback).
  if (value && !value.includes('/')) return value.toUpperCase();
  const extension = filename ? getFileExtension(filename) : '';
  return extension ? extension.toUpperCase() : '파일';
}
