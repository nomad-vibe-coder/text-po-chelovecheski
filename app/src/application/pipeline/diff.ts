/**
 * Пословное сравнение «до/после» (diff) с подсветкой изменений.
 *
 * Алгоритм: LCS по словам (токенам). Пробелы и переносы строк не считаются
 * отдельными токенами и не подсвечиваются. Удалённые токены помечаются
 * removed, добавленные — added, неизменные — equal.
 */

export type DiffTag = 'equal' | 'removed' | 'added';

export interface DiffToken {
  tag: DiffTag;
  /** Текст токена (слово или знак препинания). */
  text: string;
  /** Нужен ли пробел перед токеном (управление склейкой). */
  spaceBefore: boolean;
}

export interface DiffBlock {
  /** Строка «до» (токены removed+equal) и «после» (added+equal). */
  before: DiffToken[];
  after: DiffToken[];
}

/**
 * Разбивает текст на токены: слова и знаки препинания.
 * Пробелы и переносы строк не включаются в токены — они кодируются в spaceBefore.
 */
export function tokenize(text: string): { tokens: string[]; spaces: boolean[] } {
  // Нормализуем переводы строк в \n.
  const t = text.replace(/\r\n?/g, '\n');
  const tokens: string[] = [];
  const spaces: boolean[] = [];
  let i = 0;
  let pendingSpace = false;
  while (i < t.length) {
    const ch = t[i];
    if (/\s/.test(ch)) {
      pendingSpace = true;
      i++;
      continue;
    }
    // Слово или знак препинания
    const match = /[\p{L}\p{N}_]+/u.exec(t.slice(i));
    if (match && match.index === 0) {
      tokens.push(match[0]);
      spaces.push(pendingSpace);
      pendingSpace = false;
      i += match[0].length;
    } else {
      // Одиночный символ (знак препинания и т.п.)
      tokens.push(ch);
      spaces.push(pendingSpace);
      pendingSpace = false;
      i++;
    }
  }
  return { tokens, spaces };
}

/** LCS-матрица с восстановлением пути — возвращает последовательность тегов. */
export function lcsTags(a: string[], b: string[]): DiffTag[] {
  const n = a.length;
  const m = b.length;
  if (n === 0) return Array.from({ length: m }, () => 'added' as DiffTag);
  if (m === 0) return Array.from({ length: n }, () => 'removed' as DiffTag);

  // Оптимизация для длинных текстов: если строки равны — всё equal.
  if (n === m && a.every((x, i) => x === b[i])) {
    return Array.from({ length: n }, () => 'equal' as DiffTag);
  }

  // dp[i][j] — длина LCS для a[0..i) и b[0..j)
  const dp: Uint32Array[] = new Array(n + 1);
  for (let i = 0; i <= n; i++) dp[i] = new Uint32Array(m + 1);

  for (let i = 1; i <= n; i++) {
    const prev = dp[i - 1];
    const cur = dp[i];
    for (let j = 1; j <= m; j++) {
      if (a[i - 1] === b[j - 1]) {
        cur[j] = prev[j - 1] + 1;
      } else {
        cur[j] = prev[j] > cur[j - 1] ? prev[j] : cur[j - 1];
      }
    }
  }

  // Восстановление пути
  const result: DiffTag[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      result.push('equal');
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      result.push('removed');
      i--;
    } else {
      result.push('added');
      j--;
    }
  }
  while (i > 0) {
    result.push('removed');
    i--;
  }
  while (j > 0) {
    result.push('added');
    j--;
  }
  return result.reverse();
}

/**
 * Строит diff между исходным и итоговым текстом.
 * Возвращает блоки, пригодные для рендеринга (строки/абзацы с маркерами).
 */
export function buildDiff(before: string, after: string): DiffToken[] {
  const a = tokenize(before);
  const b = tokenize(after);
  const tags = lcsTags(a.tokens, b.tokens);

  // Сопоставляем теги с токенами: тег может относиться к слову из a (removed/equal)
  // или из b (added/equal). Восстанавливаем пары для рендеринга.
  const result: DiffToken[] = [];
  let ai = 0;
  let bi = 0;

  // Строим "сетку" выравнивания: для каждого токена b выбираем соответствующий токен a.
  // Проще: проходим по тегам в порядке и для equal продвигаем оба, для removed — a, для added — b.
  for (const tag of tags) {
    if (tag === 'equal') {
      result.push({ tag, text: b.tokens[bi], spaceBefore: b.spaces[bi] });
      ai++;
      bi++;
    } else if (tag === 'removed') {
      result.push({ tag, text: a.tokens[ai], spaceBefore: a.spaces[ai] });
      ai++;
    } else {
      result.push({ tag, text: b.tokens[bi], spaceBefore: b.spaces[bi] });
      bi++;
    }
  }
  return result;
}

/** Разбивает diff-токены на строки для поабзацного рендеринга. */
export function splitDiffByLines(tokens: DiffToken[]): DiffToken[][] {
  const lines: DiffToken[][] = [];
  let current: DiffToken[] = [];
  for (const tok of tokens) {
    if (tok.text.includes('\n')) {
      // Токен с переносом — разбиваем
      const parts = tok.text.split('\n');
      for (let p = 0; p < parts.length; p++) {
        if (parts[p].length > 0 || p === 0) {
          current.push({ ...tok, text: parts[p] });
        }
        if (p < parts.length - 1) {
          lines.push(current);
          current = [];
        }
      }
    } else {
      current.push(tok);
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

/** Подсчёт количества изменённых слов. */
export function countChanges(tokens: DiffToken[]): { removed: number; added: number; total: number } {
  let removed = 0;
  let added = 0;
  for (const t of tokens) {
    if (t.tag === 'removed') removed++;
    else if (t.tag === 'added') added++;
  }
  return { removed, added, total: removed + added };
}

/** Сериализация diff в текст (для экспорта списка правок без потерь). */
export function diffToText(tokens: DiffToken[]): string {
  let out = '';
  let prevSpace = false;
  for (const t of tokens) {
    const space = t.spaceBefore && out.length > 0 && !prevSpace;
    if (space) out += ' ';
    out += t.text;
    prevSpace = /\s$/.test(t.text);
  }
  return out;
}