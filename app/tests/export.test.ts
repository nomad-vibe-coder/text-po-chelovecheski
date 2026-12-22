import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import { exportTxt, exportDocx, exportPdf, loadDejaVuFont } from '../src/application/export/exporter';

// PDF требует fetch для загрузки шрифта из public/fonts.
// В тестах подменяем fetch локальным файлом шрифта.
import fs from 'node:fs';
import path from 'node:path';

const FONT_PATH = path.resolve(process.cwd(), 'public/fonts/DejaVuSans.ttf');

describe('exportTxt', () => {
  it('создаёт UTF-8 байты', () => {
    const file = exportTxt('Привет, мир!');
    const text = new TextDecoder('utf-8').decode(file.data);
    expect(text).toBe('Привет, мир!');
    expect(file.mime).toContain('text/plain');
  });
});

describe('exportDocx', () => {
  it('создаёт валидный DOCX (ZIP с Content_Types)', async () => {
    const file = await exportDocx('Заголовок', 'Кириллический текст для проверки. Абзац второй.');
    expect(file.mime).toContain('officedocument');
    // DOCX — это ZIP, начинается с PK
    expect(file.data[0]).toBe(0x50);
    expect(file.data[1]).toBe(0x4b);
    // Проверка, что внутри есть document.xml
    const { unzipSync } = await import('fflate');
    const unzipped = unzipSync(new Uint8Array(file.data));
    const xml = new TextDecoder().decode(unzipped['word/document.xml'] as Uint8Array);
    expect(xml).toContain('Кириллический текст');
  });
});

describe('exportPdf', () => {
  beforeAll(() => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('DejaVuSans.ttf')) {
        const bytes = fs.readFileSync(FONT_PATH);
        return new Response(bytes, { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('загружает шрифт DejaVu', async () => {
    const font = await loadDejaVuFont();
    expect(font.length).toBeGreaterThan(100_000);
  });

  it('создаёт валидный PDF с кириллицей', async () => {
    const file = await exportPdf('Отчёт', 'Кириллический отчёт: сумма 1500 руб. с 01.03.2026.');
    expect(file.mime).toBe('application/pdf');
    // PDF начинается с %PDF
    const header = new TextDecoder().decode(file.data.slice(0, 5));
    expect(header).toBe('%PDF-');
  });

  it('созданный PDF читается и содержит кириллицу (проверка через pdfjs)', async () => {
    const file = await exportPdf('Тест', 'Проверка кириллицы в PDF: ёж, юла, якорь. 12345.');
    const pdfjs = await import('pdfjs-dist');
    // В Node-окружении worker подключается как file:// URL
    const workerPath = path.resolve(process.cwd(), 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(`file:///${workerPath.replace(/\\/g, '/')}`).toString();
    const doc = await pdfjs.getDocument({ data: file.data.slice() }).promise;
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    const text = content.items.map((it: { str?: unknown }) => (typeof it === 'object' && it !== null && 'str' in it ? String((it as { str: unknown }).str) : '')).join(' ');
    await doc.destroy();
    expect(text).toContain('ёж');
    expect(text).toContain('якорь');
  });
});
