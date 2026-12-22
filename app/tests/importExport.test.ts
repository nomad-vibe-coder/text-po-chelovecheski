import { describe, expect, it } from 'vitest';
import {
  detectFormat,
  detectFormatByContent,
  decodeTextFile,
  importFile,
} from '../src/application/import/importer';
import { safeFileName, buildExportFileName } from '../src/application/export/exporter';

describe('detectFormat', () => {
  it('определяет формат по расширению', () => {
    expect(detectFormat('file.txt')).toBe('txt');
    expect(detectFormat('file.docx')).toBe('docx');
    expect(detectFormat('file.pdf')).toBe('pdf');
    expect(detectFormat('file.mp3')).toBe('unknown');
  });

  it('регистронезависим', () => {
    expect(detectFormat('FILE.DOCX')).toBe('docx');
    expect(detectFormat('File.Pdf')).toBe('pdf');
  });
});

describe('detectFormatByContent', () => {
  it('определяет PDF по сигнатуре', () => {
    const bytes = new TextEncoder().encode('%PDF-1.7 rest');
    expect(detectFormatByContent(bytes)).toBe('pdf');
  });

  it('определяет DOCX по PK (ZIP)', () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
    expect(detectFormatByContent(bytes)).toBe('docx');
  });

  it('определяет UTF-16 BOM', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x41, 0x00]);
    expect(detectFormatByContent(bytes)).toBe('txt');
  });
});

describe('decodeTextFile', () => {
  it('декодирует UTF-8 с BOM', () => {
    const buf = new TextEncoder().encode('Привет, мир!');
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...buf]);
    expect(decodeTextFile(withBom)).toBe('Привет, мир!');
  });

  it('декодирует UTF-16 LE', () => {
    // «Привет» в UTF-16LE с BOM
    const text = 'Привет';
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes[0] = 0xff;
    bytes[1] = 0xfe;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      bytes[2 + i * 2] = code & 0xff;
      bytes[2 + i * 2 + 1] = (code >> 8) & 0xff;
    }
    expect(decodeTextFile(bytes)).toBe('Привет');
  });

  it('декодирует обычный UTF-8', () => {
    const bytes = new TextEncoder().encode('текст');
    expect(decodeTextFile(bytes)).toBe('текст');
  });
});

describe('importFile', () => {
  it('импортирует TXT', async () => {
    const bytes = new TextEncoder().encode('Это текстовый файл.\nВторая строка.');
    const imported = await importFile('file.txt', bytes);
    expect(imported.text).toContain('Это текстовый файл');
    expect(imported.mime).toBe('text/plain');
  });

  it('отклоняет неподдерживаемый формат', async () => {
    const bytes = new TextEncoder().encode('data');
    await expect(importFile('file.mp3', bytes)).rejects.toMatchObject({ code: 'unsupported_format' });
  });

  it('понимает повреждённый PDF как ошибку', async () => {
    const bytes = new TextEncoder().encode('%PDF-1.7 broken not really pdf');
    await expect(importFile('file.pdf', bytes)).rejects.toMatchObject({ code: 'corrupted_file' });
  });
});

describe('safeFileName / buildExportFileName', () => {
  it('экранирует недопустимые символы', () => {
    expect(safeFileName('отчёт: "итог" / 2026?', 'fallback')).not.toMatch(/[<>:"/\\|?*\u0000-\u001F]/);
  });

  it('даёт fallback для пустого имени', () => {
    expect(safeFileName('   ', 'fallback')).toBe('fallback');
  });

  it('строит имя файла по формату', () => {
    expect(buildExportFileName('отчёт.txt', 'docx')).toBe('отчёт.docx');
    expect(buildExportFileName('отчёт.txt', 'pdf', 'версия 2')).toBe('отчёт_версия_2.pdf');
  });
});
