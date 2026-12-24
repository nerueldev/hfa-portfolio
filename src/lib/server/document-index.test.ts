import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceDocumentIndex, type ChunkRow, type IndexStore, type ParentRow } from './document-index.ts';

const DOC = 'doc-1';

function rows(version: string, count: number): { parents: ParentRow[]; chunks: ChunkRow[] } {
  const ids = Array.from({ length: count }, (_, i) => i);
  return {
    parents: ids.map((i) => ({ id: `${version}-p${i}`, document_id: DOC, chunk_index: i, content: version, metadata: {} })),
    chunks: ids.map((i) => ({
      id: `${version}-c${i}`, document_id: DOC, parent_id: `${version}-p${i}`,
      chunk_index: i, content: version, page_number: null, embedding: [0],
    })),
  };
}

/** Behaves like the two tables with an old index in them, and throws at the step a test asks for. */
function storeWithOldIndex(failAt?: (step: string, call: number) => boolean) {
  const old = rows('old', 3);
  const parents = new Map(old.parents.map((row) => [row.id, row]));
  const chunks = new Map(old.chunks.map((row) => [row.id, row]));
  const calls: Record<string, number> = {};
  const step = (name: string) => {
    calls[name] = (calls[name] ?? 0) + 1;
    if (failAt?.(name, calls[name])) throw new Error(`${name} failed`);
  };
  const store: IndexStore = {
    async insertParents(batch) {
      step('insertParents');
      for (const row of batch) parents.set(row.id, row);
    },
    async insertChunks(batch) {
      step('insertChunks');
      for (const row of batch) chunks.set(row.id, row);
    },
    async removeAllExcept(_documentId, keep, expected) {
      step('removeAllExcept');
      assert.equal([...chunks.values()].filter((c) => keep.includes(c.parent_id)).length, expected);
      for (const c of [...chunks.values()]) if (!keep.includes(c.parent_id)) chunks.delete(c.id);
      for (const id of [...parents.keys()]) if (!keep.includes(id)) parents.delete(id);
    },
    async removeParents(ids) {
      step('removeParents');
      for (const c of [...chunks.values()]) if (ids.includes(c.parent_id)) chunks.delete(c.id);
      for (const id of ids) parents.delete(id);
    },
  };
  const contents = () => ({
    parents: [...parents.values()].map((r) => r.content),
    chunks: [...chunks.values()].map((r) => r.content),
  });
  return { store, contents };
}

const OLD_INDEX = { parents: ['old', 'old', 'old'], chunks: ['old', 'old', 'old'] };

test('replaceDocumentIndex leaves only the new index', async () => {
  const { store, contents } = storeWithOldIndex();
  const next = rows('new', 120);
  await replaceDocumentIndex(DOC, next.parents, next.chunks, store);
  assert.deepEqual(contents(), { parents: Array(120).fill('new'), chunks: Array(120).fill('new') });
});

const failures: [string, (step: string, call: number) => boolean][] = [
  ['inserting parents', (step) => step === 'insertParents'],
  ['the second batch of chunks', (step, call) => step === 'insertChunks' && call === 2],
  ['the final swap', (step) => step === 'removeAllExcept'],
];
for (const [name, failAt] of failures) {
  test(`replaceDocumentIndex keeps the old index when it fails at ${name}`, async () => {
    const { store, contents } = storeWithOldIndex(failAt);
    const next = rows('new', 120);
    await assert.rejects(replaceDocumentIndex(DOC, next.parents, next.chunks, store), /failed/);
    assert.deepEqual(contents(), OLD_INDEX);
  });
}

test('replaceDocumentIndex reports the first failure even if the cleanup fails too', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { store } = storeWithOldIndex((step) => step === 'insertChunks' || step === 'removeParents');
  const next = rows('new', 2);
  await assert.rejects(replaceDocumentIndex(DOC, next.parents, next.chunks, store), /insertChunks failed/);
});
