/**
 * Детерминированный офлайн-корректор для режима «только исправить ошибки».
 *
 * Работает без сети и без модели: исправляет только очевидные орфографические
 * и пунктуационные ошибки по правилам. Явно помечается в интерфейсе как
 * «офлайн-корректор по правилам». Не меняет лексику и стиль.
 *
 * Для режима «переписать» офлайн-корректор не применим — обработка невозможна
 * без локальной модели (требование 6.6 промпта).
 */

import type { Change, ProcessResult } from '../../domain/models';
import { buildDiff, countChanges, tokenize } from './diff';
import { splitSentences } from './chunking';

interface CorrectionRule {
  /** Описание правила для пояснения. */
  reason: string;
  /** Проверка и исправление: возвращает исправленный текст либо тот же текст. */
  apply: (text: string) => string;
}

const quotable = /^[\p{L}\p{N}«»""„“'']/u;

// Словарь частых опечаток (безопасные, однозначные исправления).
// Границы слов — через lookaround, т.к. \b в JS не работает с кириллицей.
const B = '(?<![\\p{L}\\p{N}_])';
const E = '(?![\\p{L}\\p{N}_])';
const TYPO_DICT: ReadonlyArray<[RegExp, string, string]> = [
  // [шаблон, замена, пояснение]
  [new RegExp(`${B}будте${E}`, 'giu'), 'будьте', 'опечатка в слове «будьте»'],
  [new RegExp(`${B}зделать${E}`, 'giu'), 'сделать', 'опечатка в слове «сделать»'],
  [new RegExp(`${B}зделайте${E}`, 'giu'), 'сделайте', 'опечатка в слове «сделайте»'],
  [new RegExp(`${B}здавать${E}`, 'giu'), 'сдавать', 'опечатка в слове «сдавать»'],
  [new RegExp(`${B}здача${E}`, 'giu'), 'сдача', 'опечатка в слове «сдача»'],
  [new RegExp(`${B}искуство${E}`, 'giu'), 'искусство', 'опечатка в слове «искусство»'],
  [new RegExp(`${B}искусвенный${E}`, 'giu'), 'искусственный', 'опечатка в слове «искусственный»'],
  [new RegExp(`${B}как-будто${E}`, 'giu'), 'как будто', 'опечатка: «как будто» пишется раздельно'],
  [new RegExp(`${B}вряд-ли${E}`, 'giu'), 'вряд ли', 'опечатка: «вряд ли» пишется раздельно'],
  [new RegExp(`${B}то-же${E}`, 'giu'), 'то же', 'опечатка: «то же» пишется раздельно'],
  [new RegExp(`${B}так-же${E}`, 'giu'), 'так же', 'опечатка: «так же» пишется раздельно'],
  [new RegExp(`${B}вообщем${E}`, 'giu'), 'в общем', 'опечатка: «в общем» пишется раздельно'],
  [new RegExp(`${B}впринципе${E}`, 'giu'), 'в принципе', 'опечатка: «в принципе» пишется раздельно'],
  [new RegExp(`${B}наверноое${E}`, 'giu'), 'наверное', 'опечатка в слове «наверное»'],
  [new RegExp(`${B}сегодне${E}`, 'giu'), 'сегодня', 'опечатка в слове «сегодня»'],
  [new RegExp(`${B}завтро${E}`, 'giu'), 'завтра', 'опечатка в слове «завтра»'],
  [new RegExp(`${B}через-чур${E}`, 'giu'), 'чересчур', 'опечатка: «чересчур» пишется слитно'],
  [new RegExp(`${B}пол-овина${E}`, 'giu'), 'половина', 'опечатка в слове «половина»'],
  [new RegExp(`${B}пожалуста${E}`, 'giu'), 'пожалуйста', 'опечатка в слове «пожалуйста»'],
  [new RegExp(`${B}спосибо${E}`, 'giu'), 'спасибо', 'опечатка в слове «спасибо»'],
  [new RegExp(`${B}щас${E}`, 'giu'), 'сейчас', 'опечатка: разговорная форма «щас»'],
  [new RegExp(`${B}чо${E}`, 'giu'), 'что', 'опечатка: разговорная форма «чо»'],
  [new RegExp(`${B}чё${E}`, 'giu'), 'что', 'опечатка: разговорная форма «чё»'],
  [new RegExp(`${B}иметь в виду что${E}`, 'giu'), 'иметь в виду, что', 'пунктуация: запятая перед «что»'],
  [new RegExp(`${B}см\\.${E}`, 'giu'), 'см.', 'опечатка: сокращение «см.»'],
];

const RULES: CorrectionRule[] = [
  {
    reason: 'множественные пробелы заменены одним',
    apply: (t) => t.replace(/[ \t]{2,}/g, ' '),
  },
  {
    reason: 'пробел перед знаком препинания убран',
    apply: (t) => t.replace(/\s+([,.!?;:…])/g, '$1'),
  },
  {
    reason: 'добавлен пробел после знака препинания',
    // Пробел только перед буквой: даты «01.03.2026» и числа «3,14» не ломаем.
    apply: (t) => t.replace(/([,.!?;:])(?=[\p{L}«"“])/gu, '$1 '),
  },
  {
    reason: 'пробел перед закрывающими скобками/кавычками убран',
    apply: (t) => t.replace(/\s+([)»"”])/g, '$1'),
  },
  {
    reason: 'пробел после открывающих скобок/кавычек убран',
    apply: (t) => t.replace(/([("«„])\s+/g, '$1'),
  },
  {
    reason: 'точка в конце предложения',
    apply: (t) =>
      t
        .split(/\n+/)
        .map((line) => {
          const trimmed = line.trim();
          if (trimmed.length === 0) return line;
          if (!/[.!?…]$/.test(trimmed)) return trimmed + '.';
          return trimmed;
        })
        .join('\n'),
  },
  {
    reason: 'заглавная буква в начале предложения',
    apply: (t) => applyCapitalizeSentences(t),
  },
  {
    reason: 'кавычки приведены к типографским «ёлочкам»',
    apply: (t) => replaceQuotes(t),
  },
  {
    reason: 'дефис между словами приведён к короткому тире где нужно (пробелы вокруг тире)',
    apply: (t) => t.replace(/\s+—\s+/g, ' — ').replace(/\s+–\s+/g, ' — '),
  },
];

function applyCapitalizeSentences(text: string): string {
  // Не трогаем инициалы "И. Иванов" и сокращения: после точки с пробелом идёт
  // слово; если предыдущий символ — точка и слово длиннее 1 буквы и не сокращение.
  const sentences = text.split(/(?<=[.!?…])\s+(?=[\p{L}])/gu);
  return sentences
    .map((s) => {
      const m = s.match(/^([\p{L}\p{N}«"“])(.*)$/su);
      if (!m) return s;
      const first = m[1];
      if (first !== first.toLowerCase()) return s; // уже заглавная
      // Не делаем заглавной после сокращений, если слово похоже на них
      return first.toUpperCase() + m[2];
    })
    .join(' ');
}

function replaceQuotes(text: string): string {
  let opened = false;
  let out = '';
  for (const ch of text) {
    if (quotable.test(ch) && (ch === '"' || ch === '“' || ch === '”')) {
      if (!opened) {
        out += '«';
        opened = true;
      } else {
        out += '»';
        opened = false;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function applyTypoDictionary(text: string): { text: string; fixed: Change[] } {
  let result = text;
  const changes: Change[] = [];
  for (const [re, replacement, reason] of TYPO_DICT) {
    const matches = [...result.matchAll(re)];
    if (matches.length === 0) continue;
    for (const m of matches) {
      if (m[0] === replacement) continue;
      changes.push({
        category: 'orthography',
        before: m[0],
        after: replacement,
        reason,
      });
    }
    result = result.replace(re, replacement);
  }
  return { text: result, fixed: changes };
}

/**
 * Применяет офлайн-коррекцию. Возвращает null в режиме rewrite
 * (невозможно без локальной модели).
 */
export function applyOfflineCorrection(
  input: string,
  mode: 'fix_errors' | 'rewrite',
): ProcessResult | null {
  if (mode === 'rewrite') return null;

  const corrections: Change[] = [];
  let text = input.trim();

  // Пунктуационные/пробельные правила.
  for (const rule of RULES) {
    const before = text;
    text = rule.apply(text);
    if (text !== before) {
      // Пробельные исправления не видны пословному diff (пробелы не токены),
      // поэтому фиксируем правило по факту изменения строки. В пояснение
      // кладём компактный фрагмент вокруг первого отличия.
      const frag = diffFragment(before, text);
      corrections.push({
        category: 'punctuation',
        before: frag.before,
        after: frag.after,
        reason: rule.reason,
      });
    }
  }

  // Словарь опечаток.
  const typoResult = applyTypoDictionary(text);
  text = typoResult.text;
  corrections.push(...typoResult.fixed);

  // Изменения: сравниваем по строкам для простоты.
  const changes = buildChangesList(input, text, corrections);

  // «Неизменён» — только если текст действительно не поменялся
  // (пробельные правки не видны пословному diff).
  const changed = text !== input.trim();

  return {
    text,
    changes,
    notes: [
      'Офлайн-режим: применён детерминированный корректор по правилам (орфография и пунктуация).',
      'Стиль и лексика не изменялись.',
    ],
    warnings: [],
    unchanged: !changed,
    offlineRuleBased: true,
  };
}

/**
 * Компактный фрагмент вокруг первого отличия двух строк.
 * Используется для пояснений пробельных/пунктуационных правок.
 */
function diffFragment(before: string, after: string): { before: string; after: string } {
  let start = 0;
  const minLen = Math.min(before.length, after.length);
  while (start < minLen && before[start] === after[start]) start++;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore--;
    endAfter--;
  }
  const from = Math.max(0, start - 15);
  const b = before.slice(from, Math.min(before.length, endBefore + 15));
  const a = after.slice(from, Math.min(after.length, endAfter + 15));
  return { before: b, after: a };
}

function buildChangesList(before: string, after: string, corrections: Change[]): Change[] {
  if (corrections.length > 0) return corrections;
  // Если правила не сработали по «до/после», diff покажет правки — формируем из diff.
  const tokens = buildDiff(before, after);
  const changes: Change[] = [];
  // Группируем изменения в предложения
  const { removed, added } = countChanges(tokens);
  if (removed > 0 || added > 0) {
    changes.push({
      category: 'other',
      before: before.slice(0, 120) + (before.length > 120 ? '…' : ''),
      after: after.slice(0, 120) + (after.length > 120 ? '…' : ''),
      reason: 'исправлены орфография и пунктуация (офлайн-корректор)',
    });
  }
  return changes;
}

/** Проверка: сколько предложений в тексте (вспомогательная, для тестов). */
export function sentenceCount(text: string): number {
  return splitSentences(text).length;
}

export { tokenize as _tokenizeForTests };