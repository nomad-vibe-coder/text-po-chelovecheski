import { describe, expect, it } from 'vitest';
import { applyOfflineCorrection } from '../src/application/pipeline/offlineCorrector';
import { validateContent } from '../src/application/pipeline/validation';

describe('applyOfflineCorrection', () => {
  it('возвращает null для режима rewrite (нет локальной модели)', () => {
    const result = applyOfflineCorrection('текст', 'rewrite');
    expect(result).toBeNull();
  });

  it('исправляет двойные пробелы', () => {
    const result = applyOfflineCorrection('Текст  с   двойными   пробелами.', 'fix_errors');
    expect(result?.text).toBe('Текст с двойными пробелами.');
    expect(result?.offlineRuleBased).toBe(true);
  });

  it('убирает пробел перед запятой', () => {
    const result = applyOfflineCorrection('Привет ,мир.', 'fix_errors');
    expect(result?.text).toBe('Привет, мир.');
  });

  it('не изменяет корректный текст', () => {
    const result = applyOfflineCorrection('Это корректный текст с запятой, и точкой.', 'fix_errors');
    expect(result?.text).toBe('Это корректный текст с запятой, и точкой.');
    expect(result?.unchanged).toBe(true);
  });

  it('исправляет частые опечатки', () => {
    const result = applyOfflineCorrection('Пожалуста зделайте это.', 'fix_errors');
    expect(result?.text.toLowerCase()).toContain('пожалуйста');
    expect(result?.text.toLowerCase()).toContain('сделайте');
  });

  it('добавляет точку в конце предложения', () => {
    const result = applyOfflineCorrection('текст без точки', 'fix_errors');
    expect(result?.text.endsWith('.')).toBe(true);
  });

  it('не ломает смысл: числа и имена сохраняются', () => {
    const original = 'Иван Петров купил 5 товаров по цене 1499 руб. 01.03.2026';
    const result = applyOfflineCorrection(original + '  ', 'fix_errors');
    expect(result && validateContent(original, result.text, 'fix_errors', []).ok).toBe(true);
  });

  it('возвращает список изменений', () => {
    const result = applyOfflineCorrection('Привет  ,мир', 'fix_errors');
    expect(result?.changes.length).toBeGreaterThan(0);
  });
});

describe('validateContent', () => {
  it('пропускает текст с сохранёнными якорями', () => {
    const original = 'Контракт № 123 от 01.01.2026 и Иван Иванов';
    const result = 'Контракт № 123 от 01.01.2026 и Иван Иванов';
    const report = validateContent(original, result, 'rewrite', []);
    expect(report.ok).toBe(true);
  });

  it('находит потерянные числа', () => {
    const report = validateContent('Цена 1500 рублей', 'Цена изменилась', 'rewrite', []);
    expect(report.ok).toBe(false);
    expect(report.lostAnchors).toContain('1500');
  });

  it('находит потерянные защищённые сущности', () => {
    const report = validateContent('ООО «Ромашка» и текст', 'фирма и текст', 'rewrite', ['ООО «Ромашка»']);
    expect(report.ok).toBe(false);
    expect(report.lostAnchors.some((a) => a.includes('ООО «Ромашка»'))).toBe(true);
  });

  it('в режиме fix_errors не ругается на малые исправления', () => {
    const report = validateContent('привет,как дела', 'Привет, как дела.', 'fix_errors', []);
    // Небольшие исправления орфографии/пунктуации допустимы
    expect(report.errors.length).toBeLessThanOrEqual(1);
  });
});
