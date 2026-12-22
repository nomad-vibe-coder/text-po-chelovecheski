import { describe, expect, it } from 'vitest';
import {
  placeProtectedTerms,
  restorePlaceholders,
  allPlaceholdersPresent,
  extractPlaceholders,
} from '../src/application/pipeline/placeholders';

describe('placeProtectedTerms', () => {
  it('не меняет текст, если терминов нет', () => {
    const { text, mapping } = placeProtectedTerms('простой текст', []);
    expect(text).toBe('простой текст');
    expect(mapping).toHaveLength(0);
  });

  it('заменяет термины на плейсхолдеры', () => {
    const { text, mapping } = placeProtectedTerms('Иван Петров написал письмо Ивану Петрову', ['Иван Петров']);
    expect(text).not.toContain('Иван Петров');
    expect(text).toContain('⟦T1⟧');
    expect(mapping).toHaveLength(1);
    expect(mapping[0].value).toBe('Иван Петров');
  });

  it('не заменяет части слов', () => {
    const { text } = placeProtectedTerms('перелистивание листа', ['лист']);
    // «лист» внутри «перелистивание» не трогаем
    expect(text).toContain('перелистивание');
    expect(text).toContain('листа');
  });

  it('восстанавливает плейсхолдеры', () => {
    const { text, mapping } = placeProtectedTerms('Встреча с ООО «Ромашка».', ['ООО «Ромашка»']);
    const { restored, issues } = restorePlaceholders(text, mapping);
    expect(restored).toContain('ООО «Ромашка»');
    expect(issues).toHaveLength(0);
  });

  it('сообщает о потерянных плейсхолдерах', () => {
    const { mapping } = placeProtectedTerms('текст содержит термин в предложении', ['термин']);
    // «термин» стоит отдельным словом — плейсхолдер должен быть создан
    expect(mapping.length).toBeGreaterThan(0);
    const { restored, issues } = restorePlaceholders('текст уже исправлен', mapping);
    expect(restored).not.toContain('термин');
    expect(issues.length).toBeGreaterThan(0);
  });

  it('защищает несколько терминов последовательно', () => {
    const { text, mapping } = placeProtectedTerms('Иван и Мария идут к Ивану', ['Иван', 'Мария']);
    expect(mapping).toHaveLength(2);
    expect(allPlaceholdersPresent(text, mapping)).toBe(true);
  });

  it('извлекает плейсхолдеры из текста', () => {
    const placeholders = extractPlaceholders('⟦T1⟧ и ⟦T2⟧ и снова ⟦T1⟧');
    expect(placeholders).toHaveLength(2);
  });

  it('работает с сущностями разной длины (длинные первыми)', () => {
    const { text, mapping } = placeProtectedTerms('ООО «Ромашка» и Ромашка', ['ООО «Ромашка»', 'Ромашка']);
    // Длинная сущность заменена целиком
    expect(text).toContain('⟦T1⟧');
    // Короткая — тоже, если отдельное слово
    expect(mapping.length).toBeGreaterThanOrEqual(1);
  });
});
