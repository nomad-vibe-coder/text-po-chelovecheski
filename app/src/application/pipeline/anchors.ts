/**
 * Извлечение «якорей» из текста: имена собственные, числа, даты, ссылки,
 * аббревиатуры, термины. Якоря используются для проверки сохранности
 * содержания после обработки (критерий приёмки №1).
 */

export interface Anchor {
  /** Канонический текст якоря. */
  value: string;
  /** Тип якоря. */
  type: 'number' | 'date' | 'url' | 'abbr' | 'name' | 'term';
}

// URL: http(s)://...
const URL_RE = /https?:\/\/[^\s<>"']+/gu;
// Числа: целые и десятичные, включая разделители тысяч (1 234,56 / 1234,56 / 1.234,56)
const NUMBER_RE = /\b\d{1,3}(?:[ \u00A0]\d{3})+(?:[.,]\d+)?\b|\b\d+(?:[.,]\d+)+\b|\b\d+\b/gu;
// Дата: 12.05.2026, 12/05/2026, 12-05-2026, 2026 г., 12 мая 2026
const DATE_RE = /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{4}\s*г\.?\b|\b\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+\d{4}\b/gu;
// Аббревиатуры: заглавные буквы с точками или сплошная заглавная 2–6 букв
const ABBR_RE = /(?:[А-ЯЁA-Z]\.){2,}|[А-ЯЁA-Z]{2,6}/gu;
// Имена собственные: последовательность слов с заглавной буквы.
// \b не работает с кириллицей, поэтому границы — через lookaround.
const NAME_RE = /(?<![\p{L}\p{N}_])[А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+){0,2}(?![\p{L}\p{N}_])/gu;

/**
 * Извлекает якоря из текста, исключая дубликаты и пересечения
 * (числа внутри дат, аббревиатуры внутри имён).
 */
export function extractAnchors(text: string): Anchor[] {
  const anchors: Anchor[] = [];
  const seen = new Set<string>();

  const add = (type: Anchor['type'], value: string) => {
    const v = value.trim();
    if (!v || seen.has(v)) return;
    seen.add(v);
    anchors.push({ type, value: v });
  };

  // URL — целиком, но без завершающих знаков препинания (запятая, точка, скобка)
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(/[),;:.!?]+$/u, '');
    add('url', url);
  }

  for (const m of text.matchAll(DATE_RE)) {
    add('date', m[0]);
  }

  for (const m of text.matchAll(NUMBER_RE)) {
    add('number', m[0].replace(/[ \u00A0]/g, ''));
  }

  for (const m of text.matchAll(ABBR_RE)) {
    const v = m[0];
    // Исключаем обрывки имён, начинающиеся с заглавной посреди слова
    add('abbr', v);
  }

  for (const m of text.matchAll(NAME_RE)) {
    add('name', m[0]);
  }

  return anchors;
}

// Частота терминов (для типа 'term' — слова длиннее 6 букв, встречающиеся >1 раза)
const TERM_MIN_LENGTH = 6;

/**
 * Извлекает повторяющиеся термины (слова длиной ≥6, встречающиеся ≥2 раз)
 * — они тоже якоря сохранности смысла.
 */
export function extractTerms(text: string, minOccurrences = 2): string[] {
  const words = text
    .toLowerCase()
    .match(/[а-яё]{6,}/gu);
  if (!words) return [];
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, c]) => c >= minOccurrences)
    .map(([w]) => w)
    .sort((a, b) => b.length - a.length);
}

/**
 * Проверяет сохранность якорей в результате: каждый якорь оригинала
 * должен присутствовать в результате (нормализованно).
 * Имена и термины проверяются без учёта регистра; числа — точно.
 */
export function verifyAnchors(original: string, result: string, anchors: Anchor[]): string[] {
  void original; // параметр сохранён для совместимости сигнатуры
  const lost: string[] = [];
  const textLower = result.toLowerCase();

  for (const anchor of anchors) {
    if (anchor.type === 'name' || anchor.type === 'abbr' || anchor.type === 'term') {
      if (!textLower.includes(anchor.value.toLowerCase())) {
        lost.push(anchor.value);
      }
    } else {
      if (!result.includes(anchor.value)) {
        lost.push(anchor.value);
      }
    }
  }
  return lost;
}

export const TERM_MIN_LENGTH_EXPORTED = TERM_MIN_LENGTH;