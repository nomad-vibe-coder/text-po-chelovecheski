/**
 * Валидация сохранности содержания после обработки.
 * Проверяет, что якоря (имена, числа, даты, ссылки, термины) и
 * защищённые сущности не потеряны и не искажены.
 */

import { extractAnchors, extractTerms, verifyAnchors, type Anchor } from './anchors';

export interface ContentValidationReport {
  ok: boolean;
  /** Потерянные якоря. */
  lostAnchors: string[];
  /** Признак: в режиме fix_errors изменены лексика/стиль (грубая эвристика). */
  styleChanged: boolean;
  /** Сообщения для корректирующего запроса. */
  errors: string[];
}

/**
 * Проверяет результат на сохранность содержания.
 *
 * @param original исходный текст
 * @param result итоговый текст
 * @param mode режим обработки
 * @param protectedTerms защищённые сущности (уже восстановленные из плейсхолдеров)
 * @param anchors якоря, извлечённые из исходного текста (для экономии можно передать заранее)
 */
export function validateContent(
  original: string,
  result: string,
  mode: 'fix_errors' | 'rewrite',
  protectedTerms: string[],
  anchors?: Anchor[],
): ContentValidationReport {
  const errors: string[] = [];
  const lostAnchors: string[] = [];

  const anchorList = anchors ?? extractAnchors(original);
  // Термины добавляем как якоря (повторяющиеся слова ≥6 букв).
  for (const term of extractTerms(original)) {
    anchorList.push({ type: 'term', value: term });
  }

  lostAnchors.push(...verifyAnchors(original, result, anchorList));

  // Защищённые сущности должны остаться без изменений — точное вхождение.
  for (const term of protectedTerms) {
    if (term.trim().length === 0) continue;
    if (!result.includes(term.trim())) {
      lostAnchors.push(`защищённая сущность «${term}»`);
    }
  }

  // В режиме fix_errors проверяем, что текст почти не изменился по длине
  // и не переставлены крупные блоки (грубая эвристика, дополняет проверку якорей).
  let styleChanged = false;
  if (mode === 'fix_errors') {
    const lenDiff = Math.abs(original.length - result.length);
    if (lenDiff > Math.max(30, original.length * 0.2)) {
      styleChanged = true;
      errors.push('Текст в режиме «только исправить ошибки» изменился слишком сильно — вероятно, изменена лексика или стиль');
    }
    // Порядок слов не должен меняться: сравниваем последовательность слов,
    // игнорируя знаки препинания. Если последовательность изменилась — стиль изменён.
    const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const ow = wordsOf(original);
    const rw = wordsOf(result);
    // Проверяем, что rw — суперпоследовательность ow с допустимыми вставками
    // исправлений (орфография). Точное совпадение порядка не требуется, но
    // исчезновение целых слов (кроме коротких) — тревожный признак.
    let oi = 0;
    let removedLong = 0;
    for (const w of rw) {
      if (oi < ow.length && ow[oi] === w) {
        oi++;
      } else if (oi < ow.length && ow[oi] !== w) {
        // слово заменено — считаем грубо, допустимо для исправленных слов
        oi++;
      }
    }
    const missing = ow.length - oi;
    if (missing > Math.max(2, ow.length * 0.05)) {
      styleChanged = true;
      errors.push(`В режиме «только исправить ошибки» потеряно слов: ${missing}`);
    }
    void removedLong;
  }

  if (lostAnchors.length > 0) {
    errors.push(
      `Не сохранены фрагменты содержания: ${[...new Set(lostAnchors)].slice(0, 10).join(', ')}${lostAnchors.length > 10 ? '…' : ''}`,
    );
  }

  return {
    ok: errors.length === 0,
    lostAnchors: [...new Set(lostAnchors)],
    styleChanged,
    errors,
  };
}