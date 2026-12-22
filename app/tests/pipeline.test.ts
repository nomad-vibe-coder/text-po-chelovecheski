import { describe, expect, it } from 'vitest';
import { extractAnchors, extractTerms, verifyAnchors } from '../src/application/pipeline/anchors';
import { parseModelResponse } from '../src/application/pipeline/responseParser';

describe('extractAnchors', () => {
  it('извлекает числа, даты, ссылки, аббревиатуры и имена', () => {
    const text =
      'Иван Петров подписал договор № 1234 12.05.2026. Сайт https://example.com/docs, организация ООО, сумма 1 234 567,89 руб.';
    const anchors = extractAnchors(text);
    const values = anchors.map((a) => a.value);
    expect(values).toContain('1234');
    expect(values).toContain('12.05.2026');
    expect(values).toContain('https://example.com/docs');
    expect(values.some((v) => v.includes('ООО'))).toBe(true);
    // «Иван Петров» — оба слова в одном якоре имени
    expect(values.some((v) => v.includes('Иван') && v.includes('Петров'))).toBe(true);
  });

  it('проверяет сохранность якорей', () => {
    const original = 'Цена 1500 руб. с 01.03.2026 по ссылке https://shop.ru/item';
    const anchors = extractAnchors(original);
    const lost = verifyAnchors(original, 'Цена 1500 руб. с 01.03.2026 по https://shop.ru/item', anchors);
    expect(lost).toHaveLength(0);

    const lost2 = verifyAnchors(original, 'Цена изменилась', anchors);
    expect(lost2.length).toBeGreaterThan(0);
  });

  it('находит повторяющиеся термины', () => {
    const terms = extractTerms('реконструкция объекта, реконструкция здания, реконструкция схемы');
    expect(terms).toContain('реконструкция');
  });
});

describe('parseModelResponse', () => {
  const valid = JSON.stringify({
    mode: 'fix_errors',
    text: 'Исправленный текст.',
    changes: [{ category: 'punctuation', before: 'текст', after: 'текст.', reason: 'добавлена точка' }],
    notes: [],
    warnings: [],
  });

  it('парсит валидный JSON', () => {
    const res = parseModelResponse(valid);
    expect(res.ok).toBe(true);
    expect(res.response?.mode).toBe('fix_errors');
    expect(res.response?.text).toBe('Исправленный текст.');
  });

  it('снимает markdown-обёртку', () => {
    const res = parseModelResponse('```json\n' + valid + '\n```');
    expect(res.ok).toBe(true);
  });

  it('отклоняет не-JSON', () => {
    const res = parseModelResponse('это не json');
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it('отклоняет ответ с пустым text', () => {
    const res = parseModelResponse(JSON.stringify({ mode: 'rewrite', text: '', changes: [] }));
    expect(res.ok).toBe(false);
  });

  it('отклоняет неверный mode', () => {
    const res = parseModelResponse(JSON.stringify({ mode: 'other', text: 'x', changes: [] }));
    expect(res.ok).toBe(false);
  });

  it('отклоняет неверную категорию changes', () => {
    const res = parseModelResponse(
      JSON.stringify({ mode: 'rewrite', text: 'x', changes: [{ category: 'bad', before: 'a', after: 'b', reason: 'r' }] }),
    );
    expect(res.ok).toBe(false);
  });
});
