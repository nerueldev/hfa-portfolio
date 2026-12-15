import { supabaseAdmin } from '@/lib/supabase/server';
import { embedBatch } from '@/lib/ai/gemini';
import { splitParentChunks, splitChildChunks } from '@/lib/chunking_ext';
import { extractDocumentText } from '@/lib/ingestion/parse';

export async function processDocumentIngestion(documentId: string): Promise<void> {
  const setStatus = async (status: string, errorMessage: string | null = null) => {
    await supabaseAdmin
      .from('documents')
      .update({ status, error_message: errorMessage, updated_at: new Date().toISOString() })
      .eq('id', documentId);
  };

  try {
    const { data: doc, error: docErr } = await supabaseAdmin
      .from('documents')
      .select('*')
      .eq('id', documentId)
      .single();

    if (docErr || !doc) {
      throw new Error(`Document not found: ${docErr?.message ?? documentId}`);
    }

    const { data: fileBlob, error: storageErr } = await supabaseAdmin
      .storage
      .from('documents')
      .download(doc.storage_path);

    if (storageErr || !fileBlob) {
      throw new Error(`Failed to download file from storage: ${storageErr?.message ?? 'Empty blob'}`);
    }

    await setStatus('PROCESSING');
    const buffer = await fileBlob.arrayBuffer();
    const fileExt = doc.storage_path.split('.').pop()?.toLowerCase() ?? '';
    const { text: extractedText, ocrUsed } = await extractDocumentText(fileExt, buffer);

    const parents = splitParentChunks(extractedText);
    const children = splitChildChunks(parents);
    if (!parents.length || !children.length) {
      throw new Error('Chunking produced 0 chunks');
    }

    const allEmbeddings = await embedBatch(children.map((c) => c.content));

    await supabaseAdmin.rpc('delete_document_chunks', { doc_id: documentId });

    const parentRows = parents.map((p) => ({
      id: p.id,
      document_id: documentId,
      chunk_index: p.chunkIndex,
      content: p.content,
      metadata: { page_number: p.pageNumber, section_title: doc.filename },
    }));
    const { error: pErr } = await supabaseAdmin.from('parent_chunks').insert(parentRows);
    if (pErr) throw new Error(`Parent chunk insert error: ${pErr.message}`);

    const chunkPayloads = children.map((c, idx) => ({
      id: c.id,
      document_id: documentId,
      parent_id: c.parentId,
      chunk_index: c.chunkIndex,
      content: c.content,
      page_number: c.pageNumber,
      embedding: allEmbeddings[idx],
    }));

    for (let i = 0; i < chunkPayloads.length; i += 50) {
      const chunkBatch = chunkPayloads.slice(i, i + 50);
      const { error: upsertErr } = await supabaseAdmin
        .from('document_chunks')
        .upsert(chunkBatch, { onConflict: 'id' });

      if (upsertErr) {
        const { error: rpcErr } = await supabaseAdmin.rpc('upsert_chunks', {
          doc_id: documentId,
          chunks: chunkBatch,
        });
        if (rpcErr) throw new Error(`Upsert chunks error: ${upsertErr.message} (RPC: ${rpcErr.message})`);
      }
    }

    await setStatus('READY');
    await supabaseAdmin
      .from('documents')
      .update({
        metadata: { ocr_used: ocrUsed, chunk_count: children.length },
        updated_at: new Date().toISOString(),
      })
      .eq('id', documentId);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`Ingestion error for doc ${documentId}:`, errorMsg);
    await setStatus('ERROR', errorMsg.slice(0, 1000));
  }
}
