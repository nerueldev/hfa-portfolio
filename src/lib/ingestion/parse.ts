import { parseDocx } from './docx';
import { parseHwpx } from './hwpx';
import { performPdfOcr } from './ocr';
import { parsePdf } from './pdf';
import { parsePptx } from './pptx';
import { parseTxt } from './txt';
import { parseXlsx } from './xlsx';

export type ExtractedDocument = {
  text: string;
  ocrUsed: boolean;
};

/** Dispatches document binary parsing by extension, with Gemini OCR fallback for scanned PDFs. */
export async function extractDocumentText(fileExt: string, buffer: ArrayBuffer): Promise<ExtractedDocument> {
  let extractedText = '';

  switch (fileExt) {
    case 'pdf': {
      const pagesMap = await parsePdf(buffer);
      extractedText = Object.values(pagesMap).join('\n');
      break;
    }
    case 'docx':
      extractedText = await parseDocx(buffer);
      break;
    case 'hwpx':
      extractedText = await parseHwpx(buffer);
      break;
    case 'xlsx':
      extractedText = await parseXlsx(buffer);
      break;
    case 'pptx':
      extractedText = await parsePptx(buffer);
      break;
    case 'txt':
      extractedText = await parseTxt(buffer);
      break;
    default:
      throw new Error(`Unsupported file format: .${fileExt}`);
  }

  let ocrUsed = false;

  if (!extractedText.trim() && fileExt === 'pdf') {
    console.log('No text extracted from PDF. Triggering Gemini Flash Vision OCR fallback...');
    const ocrResult = await performPdfOcr(buffer);
    if (ocrResult.text.trim()) {
      extractedText = ocrResult.text.trim();
      ocrUsed = ocrResult.ocrUsed;
    }
  }

  if (!extractedText.trim()) {
    throw new Error('스캔 이미지 PDF 텍스트 추출에 실패했습니다. 텍스트 추출이 가능한 PDF/DOCX/HWPX/TXT 파일을 업로드해 주세요.');
  }

  return { text: extractedText.trim(), ocrUsed };
}
