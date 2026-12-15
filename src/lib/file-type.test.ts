import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFileType, MAX_UPLOAD_BYTES, validateUploadFile } from './file-type.ts';

test('formatFileType maps known MIME types to short labels', () => {
  assert.equal(formatFileType('application/pdf', 'a.pdf'), 'PDF');
  assert.equal(formatFileType('application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 'DOCX');
  assert.equal(formatFileType('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'XLSX');
  assert.equal(formatFileType('application/vnd.openxmlformats-officedocument.presentationml.presentation'), 'PPTX');
  assert.equal(formatFileType('application/hwp+zip', 'a.hwpx'), 'HWPX');
  assert.equal(formatFileType('text/plain'), 'TXT');
});

test('formatFileType falls back to the extension, then to a generic label', () => {
  assert.equal(formatFileType('application/octet-stream', '안내문.hwpx'), 'HWPX');
  assert.equal(formatFileType(null, 'notes.txt'), 'TXT');
  assert.equal(formatFileType('pdf', 'x'), 'PDF');
  assert.equal(formatFileType('', 'README'), '파일');
  assert.equal(formatFileType(undefined), '파일');
});

test('validateUploadFile enforces allowed extensions and size bounds', () => {
  assert.deepEqual(validateUploadFile({ name: '규약.PDF', size: 1024 }), { ok: true, extension: 'pdf' });
  assert.deepEqual(validateUploadFile({ name: '안내.hwpx', size: MAX_UPLOAD_BYTES }), { ok: true, extension: 'hwpx' });
  assert.deepEqual(validateUploadFile({ name: 'malware.exe', size: 100 }), { ok: false, code: 'unsupported_format' });
  assert.deepEqual(validateUploadFile({ name: 'empty.pdf', size: 0 }), { ok: false, code: 'invalid_size' });
  assert.deepEqual(validateUploadFile({ name: 'huge.pdf', size: MAX_UPLOAD_BYTES + 1 }), { ok: false, code: 'invalid_size' });
});
