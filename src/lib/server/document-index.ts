import { supabaseAdmin } from '@/lib/supabase/server';

export type ParentRow = {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  metadata: Record<string, unknown>;
};

export type ChunkRow = {
  id: string;
  document_id: string;
  parent_id: string;
  chunk_index: number;
  content: string;
  page_number: number | null;
  embedding: number[];
};

/** The database steps `replaceDocumentIndex` needs. Tests pass an in-memory version. */
export type IndexStore = {
  insertParents(rows: ParentRow[]): Promise<void>;
  insertChunks(rows: ChunkRow[]): Promise<void>;
  /** Deletes the document's other chunks in one transaction, or fails without deleting anything. */
  removeAllExcept(documentId: string, keepParentIds: string[], expectedChunks: number): Promise<void>;
  /** Deletes these parents and the chunks under them. */
  removeParents(parentIds: string[]): Promise<void>;
};

const BATCH_SIZE = 50;

function batches<T>(rows: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < rows.length; i += BATCH_SIZE) result.push(rows.slice(i, i + BATCH_SIZE));
  return result;
}

/**
 * Replaces a document's index without a moment where it is empty: the new rows go in next to the
 * old ones, and the old ones are deleted only once every new row is there. If any step fails,
 * the new rows are taken out again and the old index keeps answering.
 */
export async function replaceDocumentIndex(
  documentId: string,
  parents: ParentRow[],
  chunks: ChunkRow[],
  store: IndexStore = supabaseIndexStore,
): Promise<void> {
  const parentIds = parents.map((p) => p.id);
  try {
    for (const batch of batches(parents)) await store.insertParents(batch);
    for (const batch of batches(chunks)) await store.insertChunks(batch);
    await store.removeAllExcept(documentId, parentIds, chunks.length);
  } catch (error) {
    try {
      for (const batch of batches(parentIds)) await store.removeParents(batch);
    } catch (cleanupError) {
      // Leftover rows are removed by the next successful run, so report the original failure.
      console.error(`Index cleanup failed for doc ${documentId}:`, cleanupError);
    }
    throw error;
  }
}

function failOn(step: string, error: { message: string } | null) {
  if (error) throw new Error(`${step}: ${error.message}`);
}

const supabaseIndexStore: IndexStore = {
  async insertParents(rows) {
    const { error } = await supabaseAdmin.from('parent_chunks').insert(rows);
    failOn('Parent chunk insert error', error);
  },

  async insertChunks(rows) {
    const { error } = await supabaseAdmin.from('document_chunks').upsert(rows, { onConflict: 'id' });
    if (!error) return;
    const { error: rpcError } = await supabaseAdmin.rpc('upsert_chunks', {
      doc_id: rows[0].document_id,
      chunks: rows,
    });
    if (rpcError) throw new Error(`Upsert chunks error: ${error.message} (RPC: ${rpcError.message})`);
  },

  async removeAllExcept(documentId, keepParentIds, expectedChunks) {
    const { error } = await supabaseAdmin.rpc('swap_document_chunks', {
      doc_id: documentId,
      keep_parent_ids: keepParentIds,
      expected_chunks: expectedChunks,
    });
    failOn('Index swap error', error);
  },

  async removeParents(parentIds) {
    // Chunks first: deleting a parent only clears the chunk's parent_id.
    const { error: chunkError } = await supabaseAdmin.from('document_chunks').delete().in('parent_id', parentIds);
    failOn('Chunk cleanup error', chunkError);
    const { error: parentError } = await supabaseAdmin.from('parent_chunks').delete().in('id', parentIds);
    failOn('Parent cleanup error', parentError);
  },
};
