/**
 * Разбор и валидация ответа модели по контракту (Приложение A промпта).
 * Ответ — валидный JSON, допускается обёртка в ```json ... ``` блок.
 */

import type { Change, ChangeCategory, ModelResponse } from '../../domain/models';

export interface ParseResult {
  ok: boolean;
  response?: ModelResponse;
  /** Человекочитаемые ошибки (для корректирующего запроса). */
  errors: string[];
}

const VALID_CATEGORIES: ChangeCategory[] = [
  'orthography',
  'punctuation',
  'style',
  'tone',
  'clarity',
  'structure',
  'other',
];

const VALID_MODES = ['fix_errors', 'rewrite'];

/** Снимает markdown-обёртку ```json ... ``` и лишний текст вокруг JSON. */
export function extractJson(raw: string): string {
  let s = raw.trim();
  // Убираем ```json ... ```
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  else {
    // Иногда модель отвечает "вот результат: {...}" — берём первую {...} конструкцию.
    const open = s.indexOf('{');
    if (open > 0) {
      const close = s.lastIndexOf('}');
      if (close > open) s = s.slice(open, close + 1);
    }
  }
  return s.trim();
}

/** Валидирует parsed JSON по схеме контракта. */
export function validateResponse(parsed: unknown): ParseResult {
  const errors: string[] = [];
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, errors: ['Ответ модели — не объект JSON'] };
  }
  const p = parsed as Record<string, unknown>;

  if (typeof p.mode !== 'string' || !VALID_MODES.includes(p.mode)) {
    errors.push(`Поле mode должно быть одним из: ${VALID_MODES.join(', ')}`);
  }
  if (typeof p.text !== 'string' || p.text.trim().length === 0) {
    errors.push('Поле text обязательно и не должно быть пустым');
  }
  if (p.changes !== undefined && !Array.isArray(p.changes)) {
    errors.push('Поле changes должно быть массивом');
  } else if (Array.isArray(p.changes)) {
    for (const c of p.changes) {
      if (typeof c !== 'object' || c === null) {
        errors.push('Элемент changes должен быть объектом');
        continue;
      }
      const cc = c as Record<string, unknown>;
      if (typeof cc.category !== 'string' || !VALID_CATEGORIES.includes(cc.category as ChangeCategory)) {
        errors.push(`Категория changes должна быть одной из: ${VALID_CATEGORIES.join(', ')}`);
      }
      if (typeof cc.before !== 'string' || typeof cc.after !== 'string') {
        errors.push('Каждая правка должна содержать строки before и after');
      }
      if (typeof cc.reason !== 'string' || cc.reason.trim().length === 0) {
        errors.push('Каждая правка должна содержать непустое пояснение reason');
      }
    }
  }
  if (p.notes !== undefined && !Array.isArray(p.notes)) errors.push('Поле notes должно быть массивом');
  if (p.warnings !== undefined && !Array.isArray(p.warnings)) errors.push('Поле warnings должно быть массивом');

  if (errors.length > 0) return { ok: false, errors };

  const response: ModelResponse = {
    mode: p.mode as ModelResponse['mode'],
    text: (p.text as string).trim(),
    changes: (Array.isArray(p.changes) ? p.changes : []) as Change[],
    notes: (Array.isArray(p.notes) ? p.notes : []) as string[],
    warnings: (Array.isArray(p.warnings) ? p.warnings : []) as string[],
  };
  return { ok: true, response, errors: [] };
}

/** Полный разбор: извлечение JSON → парсинг → валидация. */
export function parseModelResponse(raw: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJson(raw));
  } catch {
    return {
      ok: false,
      errors: ['Ответ модели не является валидным JSON. Ожидалась структура по контракту.'],
    };
  }
  return validateResponse(parsed);
}

export const VALID_CATEGORIES_EXPORTED = VALID_CATEGORIES;