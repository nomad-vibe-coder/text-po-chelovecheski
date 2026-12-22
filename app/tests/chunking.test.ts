import { describe, expect, it } from 'vitest';
import { chunkText, splitSentences, joinChunks } from '../src/application/pipeline/chunking';

describe('splitSentences', () => {
  it('не разбивает текст на части без точек', () => {
    expect(splitSentences('привет мир')).toEqual(['привет мир']);
  });

  it('разбивает по точкам, восклицательным и вопросительным знакам', () => {
    const s = 'Первое предложение. Второе! Третье? Четвёртое…';
    const parts = splitSentences(s);
    expect(parts).toHaveLength(4);
    expect(parts.join(' ')).toBe(s);
  });

  it('не разбивает по сокращениям и инициалам', () => {
    const s = 'т. е. это пример. И. Иванов написал письмо г. Москва.';
    const parts = splitSentences(s);
    // «т. е.» и «И.» и «г.» не должны быть границами — максимум 2 предложения
    expect(parts.join(' ')).toBe(s);
    expect(parts.length).toBeLessThanOrEqual(2);
  });
});

describe('chunkText', () => {
  it('возвращает одну часть для короткого текста', () => {
    const chunks = chunkText('короткий текст', 100);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].index).toBe(1);
    expect(chunks[0].context).toBe('');
  });

  it('делит длинный текст без потерь на стыках', () => {
    const text = Array.from({ length: 40 }, (_, i) => `Абзац номер ${i + 1}. Содержит несколько предложений. Второе предложение абзаца.`).join('\n\n');
    const chunks = chunkText(text, 300);
    expect(chunks.length).toBeGreaterThan(1);
    // Склейка частей сохраняет всё содержание (нормализация пробелов допустима)
    const joined = joinChunks(chunks);
    const norm = (s: string) => s.replace(/\s+/g, ' ');
    expect(norm(joined)).toBe(norm(text));
    // Все абзацы на месте
    for (let i = 1; i <= 40; i++) {
      expect(joined).toContain(`Абзац номер ${i}.`);
    }
  });

  it('не разрывает слова на стыках', () => {
    const text = 'слово '.repeat(200).trim();
    const chunks = chunkText(text, 60);
    expect(chunks.length).toBeGreaterThan(1);
    const words = text.split(' ');
    for (const chunk of chunks) {
      const trimmed = chunk.text.trim();
      // Каждая часть начинается и заканчивается целым словом
      expect(trimmed.endsWith('слово')).toBe(true);
      expect(trimmed.startsWith('слово')).toBe(true);
      // Слова не разрезаны: содержимое частей — целые слова из исходного текста
      const chunkWords = trimmed.split(/\s+/);
      expect(chunkWords.every((w) => words.includes(w))).toBe(true);
    }
  });

  it('сохраняет порядок частей', () => {
    const text = Array.from({ length: 30 }, (_, i) => `Предложение ${i + 1}.`).join(' ');
    const chunks = chunkText(text, 100);
    const indexes = chunks.map((c) => c.index);
    expect(indexes).toEqual(Array.from({ length: chunks.length }, (_, i) => i + 1));
    // Первое слово в первой части — начало текста
    expect(chunks[0].text.startsWith('Предложение 1.')).toBe(true);
  });

  it('даёт контекст предыдущей части для следующих частей', () => {
    const text = Array.from({ length: 30 }, (_, i) => `Предложение номер ${i + 1}.`).join(' ');
    const chunks = chunkText(text, 100);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].context.length).toBeGreaterThan(0);
    }
    expect(chunks[0].context).toBe('');
  });

  it('не роняет текст при очень длинном предложении', () => {
    const longWord = 'супердлинноеслово'.repeat(50);
    const text = `Начало. ${longWord} Конец.`;
    const chunks = chunkText(text, 200);
    const joined = joinChunks(chunks);
    // Все символы сохранились
    expect(joined.replace(/\s+/g, ' ').includes(longWord)).toBe(true);
  });

  it('корректно обрабатывает пустой текст', () => {
    const chunks = chunkText('', 100);
    expect(chunks.length).toBeGreaterThanOrEqual(1);
  });

  it('кричит при невалидном размере части', () => {
    expect(() => chunkText('текст', 0)).toThrow();
  });
});
