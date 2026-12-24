import { supabaseAdmin } from '@/lib/supabase/server';
import { embedBatch } from '@/lib/ai/gemini';
import { splitParentChunks, splitChildChunks } from '@/lib/chunking_ext';
import { extractDocumentText } from '@/lib/ingestion/parse';
import { replaceDocumentIndex } from '@/lib/server/document-index';

export async function processDocumentIngestion(documentId: string): Promise<void> {
  const updateDocument = async (fields: Record<string, unknown>) => {
    await supabaseAdmin
      .from('documents')
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq('id', documentId);
  };
  // Search only reads READY documents, so one that already has a working index stays READY even if
  // re-indexing fails. Unknown until the row is read; a failure before that leaves the status alone.
  let hasWorkingIndex: boolean | undefined;

  try {
    const { data: doc, error: docErr } = await supabaseAdmin
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (docErr || !doc) {
      throw new Error(`Document not found: ${docErr?.message ?? documentId}`);
    }
    hasWorkingIndex = doc.status === 'READY';

    const { data: fileBlob, error: storageErr } = await supabaseAdmin
      .storage
      .from('documents')
      .download(doc.storage_path);

    if (storageErr || !fileBlob) {
      throw new Error(`Failed to download file from storage: ${storageErr?.message ?? 'Empty blob'}`);
    }

    if (!hasWorkingIndex) await updateDocument({ status: 'PROCESSING', error_message: null });
    const buffer = await fileBlob.arrayBuffer();
    const fileExt = doc.storage_path.split('.').pop()?.toLowerCase() ?? '';
    const { text: extractedText, ocrUsed } = await extractDocumentText(fileExt, buffer);

    const parents = splitParentChunks(extractedText);
    const children = splitChildChunks(parents);
    if (!parents.length || !children.length) {
      throw new Error('Chunking produced 0 chunks');
    }

    const allEmbeddings = await embedBatch(children.map((c) => c.content));

    const parentRows = parents.map((p) => ({
      id: p.id,
      document_id: documentId,
      chunk_index: p.chunkIndex,
      content: p.content,
      metadata: { page_number: p.pageNumber, section_title: doc.filename },
    }));
    const chunkRows = children.map((c, idx) => ({
      id: c.id,
      document_id: documentId,
      parent_id: c.parentId,
      chunk_index: c.chunkIndex,
      content: c.content,
      page_number: c.pageNumber,
      embedding: allEmbeddings[idx],
    }));
    await replaceDocumentIndex(documentId, parentRows, chunkRows);

    await updateDocument({
      status: 'READY',
      error_message: null,
      metadata: { ocr_used: ocrUsed, chunk_count: children.length },
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`Ingestion error for doc ${documentId}:`, errorMsg);
    await updateDocument({
      ...(hasWorkingIndex === false && { status: 'ERROR' }),
      error_message: errorMsg.slice(0, 1000),
    });
  }
}
