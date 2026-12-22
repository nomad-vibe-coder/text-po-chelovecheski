/**
 * Импорт текста из файлов TXT, DOCX, PDF.
 * Определение формата по расширению и содержимому; понятные ошибки.
 */

import type { ImportedFile, ProcessingError } from '../../domain/models';
import { processingError } from '../../domain/models';

export type FileFormat = 'txt' | 'docx' | 'pdf' | 'unknown';

const TEXT_EXTENSIONS = new Set(['txt', 'md', 'text', 'rtf', 'log', 'cfg', 'ini', 'csv']);
const DOCX_EXTENSIONS = new Set(['docx']);
const PDF_EXTENSIONS = new Set(['pdf']);

/** Определяет формат по имени файла (расширению). */
export function detectFormat(fileName: string): FileFormat {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (DOCX_EXTENSIONS.has(ext)) return 'docx';
  if (PDF_EXTENSIONS.has(ext)) return 'pdf';
  if (TEXT_EXTENSIONS.has(ext)) return 'txt';
  return 'unknown';
}

/** Определяет формат по сигнатуре (магическим байтам). */
export function detectFormatByContent(bytes: Uint8Array): FileFormat | null {
  // PDF: %PDF-
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return 'pdf';
  }
  // DOCX: ZIP с [Content_Types].xml — проверяем первые байты PK
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return 'docx';
  }
  // UTF-16 с BOM ("text-like")
  if (
    (bytes[0] === 0xff && bytes[1] === 0xfe) ||
    (bytes[0] === 0xfe && bytes[1] === 0xff)
  ) {
    return 'txt';
  }
  return null;
}

/** Декодирует TXT: UTF-8 (с BOM), UTF-16, windows-1251 (fallback). */
export function decodeTextFile(bytes: Uint8Array, _fileName = ''): string {
  // UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  // UTF-16 LE BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  // UTF-16 BE BOM
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  // UTF-8 (проверяем валидность)
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    return decoder.decode(bytes);
  } catch {
    // Fallback: windows-1251 (кириллица в распространённых кодировках)
    return decodeWin1251(bytes);
  }
}

/** Декодирование в windows-1251 через TextDecoder, если поддерживается. */
function decodeWin1251(bytes: Uint8Array): string {
  try {
    return new TextDecoder('windows-1251').decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/** Извлекает текст из DOCX (через mammoth). Ленивый импорт — тяжёлый модуль. */
export async function parseDocx(bytes: Uint8Array): Promise<string> {
  const mammoth = await import('mammoth/mammoth.browser.js');
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const result = await mammoth.extractRawText({ arrayBuffer: buf });
  return result.value;
}

/** Извлекает текст из PDF (через pdfjs-dist). */
export async function parsePdf(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const pages: string[] = [];
  const maxPages = Math.min(doc.numPages, 500); // защита от гигантских PDF
  for (let i = 1; i <= maxPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((it) => {
        if (typeof it === 'object' && it !== null && 'str' in it && typeof (it as { str: unknown }).str === 'string') {
          return (it as { str: string }).str;
        }
        return '';
      })
      .join(' ');
    pages.push(text);
  }
  await doc.destroy();
  return pages.join('\n\n');
}

/** Полный импорт файла: определяет формат, извлекает текст. */
export async function importFile(name: string, bytes: Uint8Array): Promise<ImportedFile> {
  const byName = detectFormat(name);
  if (byName === 'unknown') {
    throw processingError(
      'unsupported_format',
      'Формат не поддерживается. Допустимы TXT, DOCX, PDF.',
    );
  }

  // Формат по содержимому для проверки.
  const byContent = detectFormatByContent(bytes);
  // Формат имени уже не unknown; по содержимому уточняем только неизвестные случаи.
  const effective: FileFormat = byContent && byName === 'txt' && byContent !== 'txt'
    ? byContent
    : byName;

  try {
    if (effective === 'txt') {
      const text = decodeTextFile(bytes, name);
      if (text.trim().length === 0) {
        throw processingError('corrupted_file', 'Файл пустой или не содержит текста.');
      }
      return { name, size: bytes.length, text: text.trim(), mime: 'text/plain' };
    }

    if (effective === 'docx') {
      const text = await parseDocx(bytes);
      if (text.trim().length === 0) {
        throw processingError('corrupted_file', 'В файле DOCX нет текста.');
      }
      return { name, size: bytes.length, text: text.trim(), mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    }

    if (effective === 'pdf') {
      const text = await parsePdf(bytes);
      if (text.trim().length === 0) {
        throw processingError('corrupted_file', 'В файле PDF нет текста (возможно, это сканы без OCR).');
      }
      return { name, size: bytes.length, text: text.trim(), mime: 'application/pdf' };
    }

    throw processingError(
      'unsupported_format',
      'Формат не поддерживается. Допустимы TXT, DOCX, PDF.',
    );
  } catch (e) {
    if ((e as ProcessingError).code) throw e;
    throw processingError(
      'corrupted_file',
      `Файл повреждён или не читается: ${(e as Error).message}`,
      'Выберите другой файл.',
    );
  }
}