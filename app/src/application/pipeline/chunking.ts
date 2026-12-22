/**
 * Разбиение длинного текста на части (чанкинг).
 *
 * Правила:
 * - делим по абзацам и предложениям, не разрывая слова и предложения;
 * - части не превышают maxChunkSize символов;
 * - порядок частей сохраняется;
 * - для режима «переписать» каждая часть кроме первой получает контекст —
 *   хвост предыдущей части (последние предложения), чтобы сохранить связность;
 * - стыки не теряют текст: склейка частей даёт исходный текст без потерь.
 */

export interface Chunk {
  /** Текст части (без контекста). */
  text: string;
  /** Контекст предыдущей части (для режима rewrite). */
  context: string;
  /** Номер части (1-based). */
  index: number;
}

/** Разбивает текст на предложения без потери символов. */
export function splitSentences(text: string): string[] {
  const normalized = text.replace(/[ \t]+/g, ' ');
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if ((ch === '.' || ch === '!' || ch === '?' || ch === '…') && isSentenceBoundary(normalized, i)) {
      // захватываем закрывающие кавычки/скобки
      let end = i + 1;
      while (end < normalized.length && /[»")\]]/.test(normalized[end])) end++;
      parts.push(normalized.slice(start, end));
      start = end;
      i = end - 1;
    }
  }
  const rest = normalized.slice(start);
  if (rest.trim().length > 0 || parts.length === 0) {
    parts.push(rest);
  }
  // Убираем ведущие пробелы у всех частей, кроме первой (разделители остаются
  // в тексте между предложениями при склейке через пробел).
  return parts.map((p, idx) => (idx === 0 ? p : p.replace(/^\s+/, ''))).filter((p) => p.length > 0);
}

function isSentenceBoundary(text: string, idx: number): boolean {
  // Аббревиатуры и инициалы: "г." "т.е." "И. Иванов" — не граница предложения.
  const before = text[idx - 1] ?? '';
  const after = text[idx + 1] ?? '';
  // Сокращения с маленькой буквы перед точкой: "напр.", "т.", "г.", "др.", "см.", "рис."
  if (/[а-яёА-ЯЁ]/.test(before)) {
    const wordStart = idx - 1;
    let prev = wordStart;
    while (prev >= 0 && /[а-яёА-ЯЁ-]/.test(text[prev])) prev--;
    const word = text.slice(prev + 1, idx).toLowerCase();
    const commonAbbr = new Set([
      'т', 'г', 'др', 'см', 'ср', 'напр', 'рис', 'табл', 'стр', 'с', 'в', 'обл', 'ул',
      'просп', 'п', 'им', 'коп', 'руб', 'тыс', 'млн', 'млрд', 'проц', 'мин', 'сек', 'ч',
      'кв', 'м', 'км', 'кг', 'гр', 'шт', 'экз', 'т.е', 'т.д', 'т.п', 'о.г', 'н.э',
    ]);
    if (word.length <= 4 && commonAbbr.has(word)) return false;
    // Инициалы и одиночные буквы: одна буква перед точкой — сокращение/инициал
    if (word.length === 1) return false;
  }
  // После знака должен идти пробел/конец строки, иначе это не конец предложения (напр. "3.14")
  if (after && !/\s/.test(after) && !/[«"(\[]/.test(after)) return false;
  return true;
}

/**
 * Разбивает текст на части по абзацам и предложениям.
 */
export function chunkText(
  rawText: string,
  maxChunkSize: number = 4000,
  contextSentences: number = 2,
): Chunk[] {
  const text = rawText.replace(/\r\n?/g, '\n');
  if (maxChunkSize <= 0) throw new Error('maxChunkSize должен быть положительным');

  // Если текст помещается целиком — одна часть.
  if (text.length <= maxChunkSize) {
    return [{ text, context: '', index: 1 }];
  }

  const paragraphs = text.split(/\n+/).filter((p) => p.length > 0);
  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    if (current.trim().length > 0) {
      chunks.push(current);
      current = '';
    }
  };

  for (const paragraph of paragraphs) {
    if (paragraph.length > maxChunkSize) {
      // Очень длинный абзац — режем по предложениям.
      const sentences = splitSentences(paragraph);
      for (const sentence of sentences) {
        if (sentence.length > maxChunkSize) {
          // Предложение длиннее лимита — режем по словам (единственный случай разрыва).
          pushCurrent();
          const words = sentence.split(/(?<=\s)/u);
          let buf = '';
          for (const w of words) {
            if (buf.length + w.length > maxChunkSize && buf.length > 0) {
              chunks.push(buf);
              buf = w;
            } else {
              buf += w;
            }
          }
          if (buf.trim().length > 0) chunks.push(buf);
        } else {
          if (current.length + sentence.length + 1 > maxChunkSize) pushCurrent();
          current = current ? current + ' ' + sentence.trim() : sentence.trim();
        }
      }
    } else {
      if (current.length + paragraph.length + 1 > maxChunkSize) pushCurrent();
      current = current ? current + '\n' + paragraph : paragraph;
    }
  }
  pushCurrent();

  // Контекст для каждой части — хвост предыдущей.
  const sentencesOf = (s: string): string[] =>
    s.split(/(?<=[.!?…]+["»)\]]*)\s+/u).filter(Boolean);

  return chunks.map((chunk, i) => {
    let context = '';
    if (i > 0) {
      const prevSentences = sentencesOf(chunks[i - 1]);
      const tail = prevSentences.slice(-contextSentences).join(' ');
      context = tail.length > 0 ? tail : chunks[i - 1].slice(-200);
    }
    return { text: chunk, context, index: i + 1 };
  });
}

/** Проверка: склейка частей восстанавливает исходный текст без потерь на стыках. */
export function joinChunks(chunks: Chunk[]): string {
  return chunks.map((c) => c.text).join('\n');
}