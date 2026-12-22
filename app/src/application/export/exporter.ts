/**
 * Экспорт результата в TXT, DOCX, PDF.
 * Работает без сети. Кириллица в PDF — через встроенный шрифт DejaVu Sans.
 */

import type { ExportedFile } from '../../domain/models';

export type ExportFormat = 'txt' | 'docx' | 'pdf';

/** Экранирует имя файла от недопустимых символов. */
export function safeFileName(name: string, fallback = 'result'): string {
  const invalid = /[<>:"/\\|?*\u0000-\u001F]/g;
  let clean = name.replace(invalid, '_').trim();
  clean = clean.replace(/\s+/g, '_');
  if (clean.length === 0) clean = fallback;
  if (clean.length > 80) clean = clean.slice(0, 80);
  return clean;
}

/** Формирует имя файла из исходного: "отчёт.txt" -> "отчёт{_вид}.docx". */
export function buildExportFileName(
  baseName: string,
  format: ExportFormat,
  suffix = '',
): string {
  const base = safeFileName(baseName.endsWith('.txt') || baseName.endsWith('.docx') || baseName.endsWith('.pdf')
    ? baseName.replace(/\.(txt|docx|pdf)$/i, '')
    : baseName);
  const ext = format === 'txt' ? 'txt' : format === 'docx' ? 'docx' : 'pdf';
  return suffix ? `${base}_${safeFileName(suffix)}.${ext}` : `${base}.${ext}`;
}

// ---- TXT ----

export function exportTxt(text: string): ExportedFile {
  const data = new TextEncoder().encode(text);
  return { fileName: '', mime: 'text/plain;charset=utf-8', data };
}

// ---- DOCX ----

const FONT_DOC = 'Times New Roman';

export async function exportDocx(
  title: string,
  text: string,
  options?: { changes?: string; notes?: string; includeSource?: boolean },
): Promise<ExportedFile> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');

  const paragraphs: InstanceType<typeof Paragraph>[] = [];

  if (options?.includeSource) {
    paragraphs.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({ text: 'Исходный текст', font: FONT_DOC })],
      }),
    );
  }

  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: trimmed, font: FONT_DOC, size: 24 })],
          spacing: { after: 120 },
        }),
      );
    }
    paragraphs.push(new Paragraph({ children: [], spacing: { after: 200 } }));
  }

  if (options?.changes) {
    paragraphs.push(
      new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: 'Изменения', font: FONT_DOC })] }),
    );
    for (const line of options.changes.split('\n').filter(Boolean)) {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: line, font: FONT_DOC, size: 22 })],
          spacing: { after: 80 },
        }),
      );
    }
  }

  if (options?.notes) {
    paragraphs.push(
      new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: 'Пояснения', font: FONT_DOC })] }),
    );
    for (const line of options.notes.split('\n').filter(Boolean)) {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: line, font: FONT_DOC, size: 22 })],
          spacing: { after: 80 },
        }),
      );
    }
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: FONT_DOC, size: 24 },
        },
      },
    },
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: title || 'Текст по-человечески', font: FONT_DOC })],
          }),
          ...paragraphs,
        ],
      },
    ],
  });

  // Packer.toBuffer — промис, работает в Node и браузере; toBlob — fallback.
  const buf = typeof Packer.toBuffer === 'function' ? await Packer.toBuffer(doc) : null;
  let data: Uint8Array;
  if (buf) {
    data = buf instanceof Uint8Array ? new Uint8Array(buf) : new Uint8Array(buf as unknown as ArrayBuffer);
  } else {
    const blob = await Packer.toBlob(doc);
    data = new Uint8Array(await blob.arrayBuffer());
  }
  return {
    fileName: '',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    data,
  };
}

// ---- PDF ----

/** Загружает и кэширует шрифт DejaVu (кириллица). */
let fontCache: Uint8Array | null = null;

export async function loadDejaVuFont(): Promise<Uint8Array> {
  if (fontCache) return fontCache;
  // Шрифт лежит в public/fonts и копируется в корень dist как есть.
  // Резолвим относительно текущего адреса страницы (работает в web и Capacitor).
  const base = typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
  const url = new URL('fonts/DejaVuSans.ttf', base);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Не удалось загрузить шрифт PDF (${res.status})`);
  const buf = await res.arrayBuffer();
  fontCache = new Uint8Array(buf);
  return fontCache;
}

export async function exportPdf(
  title: string,
  text: string,
  options?: { changes?: string },
): Promise<ExportedFile> {
  const pdfLib = await import('pdf-lib');
  const { PDFDocument, rgb } = pdfLib;

  const doc = await PDFDocument.create();

  // Регистрируем fontkit (метод инстанса) для встраивания кастомного TTF-шрифта.
  const { default: fontkit } = await import('@pdf-lib/fontkit');
  doc.registerFontkit(fontkit);

  // Встраиваем шрифт с кириллицей.
  const fontBytes = await loadDejaVuFont();
  const font = await doc.embedFont(fontBytes, { subset: true });

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 56;
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 14;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawTitle = (t: string) => {
    ensureSpace(28);
    page.drawText(t, {
      x: margin,
      y,
      size: 16,
      font,
      color: rgb(0.1, 0.11, 0.15),
    });
    y -= 24;
  };

  const drawParagraph = (para: string) => {
    // Перенос строк
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const word of words) {
      const candidate = line ? line + ' ' + word : word;
      const width = font.widthOfTextAtSize(candidate, 11);
      if (width > maxWidth && line) {
        ensureSpace(lineHeight);
        page.drawText(line, { x: margin, y, size: 11, font, color: rgb(0.1, 0.11, 0.15) });
        y -= lineHeight;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: margin, y, size: 11, font, color: rgb(0.1, 0.11, 0.15) });
      y -= lineHeight;
    }
    y -= 6;
  };

  drawTitle(title || 'Текст по-человечески');

  for (const block of text.split(/\n{2,}/)) {
    drawParagraph(block.trim());
  }

  if (options?.changes) {
    ensureSpace(24);
    y -= 12;
    drawTitle('Изменения');
    for (const line of options.changes.split('\n').filter(Boolean)) {
      drawParagraph(line);
    }
  }

  const bytes = await doc.save();
  return {
    fileName: '',
    mime: 'application/pdf',
    data: new Uint8Array(bytes),
  };
}

/** Единая точка экспорта: собирает файл по формату. */
export async function exportResult(
  format: ExportFormat,
  baseFileName: string,
  payload: {
    title: string;
    text: string;
    explainedText?: string;
    editsList?: string;
    notes?: string;
  },
): Promise<ExportedFile> {
  if (format === 'txt') {
    const f = exportTxt(payload.text);
    return { ...f, fileName: buildExportFileName(baseFileName, 'txt') };
  }
  if (format === 'docx') {
    const f = await exportDocx(payload.title, payload.text, {
      changes: payload.editsList,
      notes: payload.notes,
    });
    return { ...f, fileName: buildExportFileName(baseFileName, 'docx') };
  }
  const f = await exportPdf(payload.title, payload.text, { changes: payload.editsList });
  return { ...f, fileName: buildExportFileName(baseFileName, 'pdf') };
}
