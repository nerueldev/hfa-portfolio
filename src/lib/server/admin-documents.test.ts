import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidDocumentId, sanitizeFilename } from './admin-documents.ts';

test('isValidDocumentId accepts canonical UUIDs and rejects malformed IDs', () => {
  assert.equal(isValidDocumentId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidDocumentId('../etc/passwd'), false);
  assert.equal(isValidDocumentId('not-a-uuid'), false);
  assert.equal(isValidDocumentId(''), false);
});

test('sanitizeFilename strips directory traversal and control characters', () => {
  assert.equal(sanitizeFilename('../../secret/관리규약.pdf'), '관리규약.pdf');
  assert.equal(sanitizeFilename('C:\\fakepath\\안내문\u0000.hwpx'), '안내문.hwpx');
  assert.equal(sanitizeFilename('   '), 'document');
});
