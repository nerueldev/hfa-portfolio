import { supabaseAdmin } from '@/lib/supabase/server';
import { isAdminSession, verifyAdminSession } from '@/lib/server/admin-session';
import { processDocumentIngestion } from '@/lib/server/ingestion';
import { validateUploadFile } from '@/lib/file-type';
import type { AdminDocumentItem, AdminOverview } from '@/lib/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidDocumentId(id: string): boolean {
  return UUID_RE.test(id);
}

export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (cleaned || 'document').slice(0, 255);
}

export type ServiceResult = {
  status: number;
  body: Record<string, unknown>;
};

export async function isAuthorizedAdminRequest(request: Request): Promise<boolean> {
  const secret = process.env.ADMIN_API_TOKEN;
  // Without a configured token, admin access is only open in local development.
  if (!secret) return process.env.NODE_ENV !== 'production';

  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer session:')) {
    return verifyAdminSession(authHeader.slice('Bearer session:'.length).trim(), secret);
  }

  return isAdminSession(request, secret);
}

async function verifyProcessedDocument(docId: string, includeDocIdOnError: boolean): Promise<ServiceResult | null> {
  const { data: processedDocument, error: statusErr } = await supabaseAdmin
    .from('documents')
    .select('status, error_message')
    .eq('id', docId)
    .single();

  if (statusErr || !processedDocument) {
    return {
      status: 500,
      body: includeDocIdOnError
        ? { error: 'Could not verify document processing status', documentId: docId }
        : { error: 'Could not verify document processing status' },
    };
  }

  // READY with an error means re-indexing failed and the previous index is still being served.
  if (processedDocument.status !== 'READY' || processedDocument.error_message) {
    return {
      status: 422,
      body: {
        error: processedDocument.error_message ?? 'Document processing failed',
        documentId: docId,
        status: processedDocument.status,
      },
    };
  }

  return null;
}

export async function getAdminOverview(): Promise<ServiceResult> {
  const { data: docs, error } = await supabaseAdmin.from('documents').select('status');
  if (error) return { status: 500, body: { error: error.message } };

  const overview: AdminOverview = {
    totalDocuments: docs?.length ?? 0,
    readyDocuments: docs?.filter((d) => d.status === 'READY').length ?? 0,
    errorDocuments: docs?.filter((d) => d.status === 'ERROR').length ?? 0,
  };

  return { status: 200, body: { overview } };
}

export async function listAdminDocuments(): Promise<ServiceResult> {
  const { data, error } = await supabaseAdmin
    .from('documents')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return { status: 500, body: { error: error.message } };

  const documents: AdminDocumentItem[] = (data ?? []).map((doc) => ({
    id: doc.id,
    filename: doc.filename,
    file_type: doc.mime_type ?? doc.filename.split('.').pop()?.toUpperCase() ?? null,
    status: doc.status,
    ocr_used: Boolean(doc.metadata?.ocr_used),
    chunk_count: doc.metadata?.chunk_count ?? 0,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
    error_message: doc.error_message ?? null,
  }));

  return { status: 200, body: { documents } };
}

export async function uploadAdminDocument(file: File | null): Promise<ServiceResult> {
  if (!file) {
    return { status: 400, body: { error: 'No file provided' } };
  }

  const validation = validateUploadFile(file);
  if (!validation.ok) {
    const error = validation.code === 'unsupported_format'
      ? 'Unsupported file format'
      : 'File must be between 1 byte and 25 MB';
    return { status: 400, body: { error } };
  }

  const docId = crypto.randomUUID();
  const storagePath = `${docId}/file.${validation.extension}`;
  const arrayBuffer = await file.arrayBuffer();

  try {
    await supabaseAdmin.storage.createBucket('documents', { public: false });
  } catch {
    // Bucket already exists or cannot be created dynamically.
  }

  const { error: uploadErr } = await supabaseAdmin
    .storage
    .from('documents')
    .upload(storagePath, arrayBuffer, {
      contentType: file.type || 'application/octet-stream',
      upsert: true,
    });

  if (uploadErr) {
    return { status: 500, body: { error: `Storage upload failed: ${uploadErr.message}` } };
  }

  const safeFilename = sanitizeFilename(file.name);
  const { error: dbErr } = await supabaseAdmin.from('documents').insert({
    id: docId,
    filename: safeFilename,
    original_filename: safeFilename,
    mime_type: file.type || null,
    file_size: file.size,
    storage_path: storagePath,
    status: 'UPLOADED',
  });

  if (dbErr) {
    await supabaseAdmin.storage.from('documents').remove([storagePath]).catch(() => undefined);
    return { status: 500, body: { error: `DB insert failed: ${dbErr.message}` } };
  }

  await processDocumentIngestion(docId);
  const failure = await verifyProcessedDocument(docId, true);
  if (failure) return failure;

  return { status: 201, body: { documentId: docId, status: 'READY', queued: false } };
}

export async function reprocessAdminDocument(docId: string): Promise<ServiceResult> {
  if (!isValidDocumentId(docId)) {
    return { status: 400, body: { error: 'Invalid document ID' } };
  }

  const { error } = await supabaseAdmin
    .from('documents')
    .update({ error_message: null })
    .eq('id', docId);
  if (error) return { status: 500, body: { error: error.message } };

  await processDocumentIngestion(docId);
  const failure = await verifyProcessedDocument(docId, false);
  if (failure) return failure;

  return { status: 200, body: { documentId: docId, status: 'READY', reprocessed: true } };
}

export async function deleteAdminDocument(docId: string): Promise<ServiceResult> {
  if (!isValidDocumentId(docId)) {
    return { status: 400, body: { error: 'Invalid document ID' } };
  }

  const { data: doc, error: fetchErr } = await supabaseAdmin
    .from('documents')
    .select('storage_path')
    .eq('id', docId)
    .single();

  if (fetchErr || !doc) {
    return { status: 404, body: { error: fetchErr?.message ?? 'Document not found' } };
  }

  const { error: delErr } = await supabaseAdmin.rpc('delete_document_chunks', { doc_id: docId });
  if (delErr) console.warn('Chunk deletion warning:', delErr.message);

  const { error: deleteErr } = await supabaseAdmin.from('documents').delete().eq('id', docId);
  if (deleteErr) return { status: 500, body: { error: deleteErr.message } };

  const { error: storageErr } = await supabaseAdmin.storage.from('documents').remove([doc.storage_path]);
  if (storageErr) {
    console.error('Storage cleanup failed after document deletion:', storageErr.message);
    return {
      status: 500,
      body: { error: 'Document record was deleted but its stored file could not be removed' },
    };
  }

  return { status: 200, body: { deleted: true } };
}
