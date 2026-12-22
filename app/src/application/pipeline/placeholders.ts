/**
 * Защита терминов и имён от изменений: замена устойчивыми плейсхолдерами
 * ⟦T1⟧, ⟦T2⟧ перед отправкой модели и восстановление после обработки.
 */

export const PLACEHOLDER_OPEN = '⟦';
export const PLACEHOLDER_CLOSE = '⟧';

export interface PlaceholderMapping {
  /** Плейсхолдер, например ⟦T1⟧. */
  placeholder: string;
  /** Оригинальное значение. */
  value: string;
}

/**
 * Заменяет помеченные сущности на плейсхолдеры.
 * Защищает от частичных вхождений: сначала самые длинные, поиск на границах слов.
 */
export function placeProtectedTerms(
  text: string,
  terms: string[],
): { text: string; mapping: PlaceholderMapping[] } {
  const mapping: PlaceholderMapping[] = [];
  if (terms.length === 0) return { text, mapping };

  // Сортируем по убыванию длины, чтобы более длинные совпадения имели приоритет.
  const sorted = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length > 0))].sort(
    (a, b) => b.length - a.length,
  );

  let result = text;
  let counter = 0;

  for (const term of sorted) {
    const placeholder = `${PLACEHOLDER_OPEN}T${++counter}${PLACEHOLDER_CLOSE}`;
    let next: string;
    do {
      next = replaceTerm(result, term, placeholder);
      result = next;
    } while (result.includes(placeholder) && countOccurrences(result, placeholder) > 0 && ++counter < 1000 && next !== result);
    // Если термин в итоге был применён хотя бы раз — фиксируем маппинг.
    if (result.includes(placeholder)) {
      mapping.push({ placeholder, value: term });
    }
  }

  return { text: result, mapping };
}

function countOccurrences(text: string, needle: string): number {
  let count = 0;
  let idx = text.indexOf(needle);
  while (idx !== -1) {
    count++;
    idx = text.indexOf(needle, idx + needle.length);
  }
  return count;
}

function replaceTerm(text: string, term: string, placeholder: string): string {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Ищем с границами слов: перед и после не должно быть буквенно-цифровых символов
  // (для русских и латинских букв, цифр, подчёркивания).
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'gu');
  return text.replace(re, placeholder);
}

/**
 * Восстанавливает плейсхолдеры в тексте результата.
 * Если плейсхолдер пропал или изменён — возвращает ошибку.
 */
export function restorePlaceholders(
  text: string,
  mapping: PlaceholderMapping[],
): { restored: string; issues: string[] } {
  let restored = text;
  const issues: string[] = [];
  for (const { placeholder, value } of mapping) {
    if (restored.includes(placeholder)) {
      restored = restored.split(placeholder).join(value);
    } else {
      issues.push(`Плейсхолдер ${placeholder} («${truncate(value, 40)}») отсутствует в результате`);
    }
  }
  return { restored, issues };
}

/** Проверяет, что все плейсхолдеры присутствуют в тексте (до восстановления). */
export function allPlaceholdersPresent(text: string, mapping: PlaceholderMapping[]): boolean {
  return mapping.every((m) => text.includes(m.placeholder));
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + '…' : s;
}

/** Извлекает из текста список плейсхолдеров (для тестов и отладки). */
export function extractPlaceholders(text: string): string[] {
  const re = /⟦T\d+⟧/g;
  const found = text.match(re);
  return found ? [...new Set(found)] : [];
}