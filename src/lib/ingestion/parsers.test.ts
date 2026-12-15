import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { parseDocx } from './docx.ts';
import { parseHwpx } from './hwpx.ts';
import { parsePdf } from './pdf.ts';
import { parsePptx } from './pptx.ts';
import { parseTxt } from './txt.ts';
import { parseXlsx } from './xlsx.ts';
import { decodeXmlEntities, extractTagText, extractXmlText } from './xml.ts';

test('parseTxt handles UTF-8 encoded text', async () => {
  const text = '안녕하세요. 관리비 납부 안내입니다.';
  const encoded = new TextEncoder().encode(text);
  const result = await parseTxt(encoded.buffer);
  assert.equal(result, text);
});

test('decodeXmlEntities decodes special entities properly', () => {
  const xml = '&lt;div&gt;&#xAC00;&#xB098;&#xB2E4; &amp; &quot;테스트&quot;&apos;&lt;/div&gt;';
  const decoded = decodeXmlEntities(xml);
  assert.equal(decoded, '<div>가나다 & "테스트"\'</div>');
});

test('extractTagText and extractXmlText work correctly with Korean content', () => {
  const xml = '<root><hp:t>관리비 납부 안내</hp:t><hp:t>매월 말일</hp:t></root>';
  const tags = extractTagText(xml, 'hp:t');
  assert.deepEqual(tags, ['관리비 납부 안내', '매월 말일']);

  const text = extractXmlText(xml);
  assert.ok(text.includes('관리비 납부 안내'));
  assert.ok(text.includes('매월 말일'));
});

test('parseDocx preserves paragraph separation', async () => {
  const zip = new JSZip();
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>첫 번째 문단입니다.</w:t></w:r></w:p>
        <w:p><w:r><w:t>두 번째 문단입니다.</w:t></w:r></w:p>
      </w:body>
    </w:document>`;
  zip.file('word/document.xml', sampleXml);
  const buffer = await zip.generateAsync({ type: 'arraybuffer' });

  const result = await parseDocx(buffer);
  assert.equal(result, '첫 번째 문단입니다.\n두 번째 문단입니다.');
});

test('parsePptx sorts slides numerically and extracts paragraphs', async () => {
  const zip = new JSZip();
  zip.file('ppt/slides/slide2.xml', `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>슬라이드 2 내용</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
  zip.file('ppt/slides/slide1.xml', `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>슬라이드 1 제목</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
  const buffer = await zip.generateAsync({ type: 'arraybuffer' });

  const result = await parsePptx(buffer);
  assert.ok(result.startsWith('슬라이드 1 제목'));
  assert.ok(result.endsWith('슬라이드 2 내용'));
});

test('parseXlsx extracts shared, inline, sparse, and multi-sheet cell values', async () => {
  const zip = new JSZip();
  zip.file('xl/workbook.xml', '<workbook xmlns:r="urn:relationships"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Flags" sheetId="2" r:id="rId2"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>');
  zip.file('xl/sharedStrings.xml', '<sst><si><t>Shared title</t></si></sst>');
  zip.file('xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Third, item</t></is></c></row><row r="2"><c r="B2"><v>42</v></c></row></sheetData></worksheet>');
  zip.file('xl/worksheets/sheet2.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="b"><v>1</v></c></row></sheetData></worksheet>');
  const buffer = await zip.generateAsync({ type: 'arraybuffer' });

  const result = await parseXlsx(buffer);
  assert.equal(result, '[시트: Summary]\nShared title,,"Third, item"\n,42\n\n[시트: Flags]\nTRUE');
});

test('parseHwpx extracts sections in order and ignores metadata noise', async () => {
  const zip = new JSZip();
  zip.file('Contents/section0.xml', `<hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"><hp:p><hp:run><hp:t>한글 문서 0섹션 내용</hp:t></hp:run></hp:p></hs:sec>`);
  zip.file('version.xml', `<version>1.0.0 (ignore metadata)</version>`);
  const buffer = await zip.generateAsync({ type: 'arraybuffer' });

  const result = await parseHwpx(buffer);
  assert.ok(result.includes('한글 문서 0섹션 내용'));
  assert.ok(!result.includes('ignore metadata'));
});

test('parsePdf gracefully handles corrupted PDF data', async () => {
  const invalidBuffer = new Uint8Array([0, 1, 2, 3, 4]).buffer;
  const result = await parsePdf(invalidBuffer);
  assert.deepEqual(result, {});
});

test('parsePdf extracts text from a valid one-page PDF', async () => {
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  const stream = 'BT /F1 18 Tf 30 150 Td (Portfolio PDF extraction works.) Tj ET';
  objects.push(`5 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += object;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const result = await parsePdf(new TextEncoder().encode(pdf).buffer);
  assert.match(result[1] ?? '', /Portfolio PDF extraction works\./);
});
