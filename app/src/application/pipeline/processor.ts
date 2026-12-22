/**
 * Пайплайн обработки текста (use case «обработать»).
 *
 * Последовательность:
 * 1. валидация входных данных;
 * 2. нормализация;
 * 3. извлечение якорей;
 * 4. защита терминов (плейсхолдеры);
 * 5. чанкинг длинного текста;
 * 6. вызов LLM (с повторными попытками при невалидном ответе);
 * 7. валидация сохранности содержания;
 * 8. восстановление плейсхолдеров;
 * 9. сборка результата, diff и пояснений;
 * 10. отмена в любой момент.
 */

import type {
  Change,
  ModelResponse,
  ProcessMode,
  ProcessRequest,
  ProcessResult,
  ProtectedTerm,
  ProgressInfo,
} from '../../domain/models';
import { processingError } from '../../domain/models';
import { extractAnchors } from './anchors';
import { chunkText } from './chunking';
import { buildDiff, countChanges, diffToText } from './diff';
import { applyOfflineCorrection } from './offlineCorrector';
import { parseModelResponse } from './responseParser';
import { restorePlaceholders, placeProtectedTerms } from './placeholders';
import { validateContent } from './validation';
import { buildSystemPrompt, buildCorrectionPrompt } from './prompts';
import { buildUserPrompt, type LLMProvider } from '../../infrastructure/llm/types';

export interface PipelineDeps {
  provider: () => LLMProvider | null;
  temperature: () => number;
  maxAttempts: () => number;
  chunkSize: () => number;
  isOffline: () => boolean;
  onProgress?: (info: ProgressInfo) => void;
  /** Внешний сигнал отмены. */
  isCanceled?: () => boolean;
  /** Текущее время (для тестов). */
  now?: () => number;
}

export interface PipelineResult {
  result: ProcessResult;
  /** Итоговый текст после восстановления плейсхолдеров. */
  finalText: string;
  /** Значение для истории. */
  changes: Change[];
  warnings: string[];
  notes: string[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runPipeline(request: ProcessRequest, deps: PipelineDeps): Promise<PipelineResult> {
  const progress = deps.onProgress ?? (() => {});
  const canceled = deps.isCanceled ?? (() => false);

  // 1. Валидация входных данных.
  const text = request.text ?? '';
  if (text.trim().length === 0) {
    throw processingError('empty_text', 'Вставьте текст или загрузите файл перед обработкой.');
  }
  if (text.trim().length < 2) {
    throw processingError('empty_text', 'Текст слишком короткий для обработки.');
  }

  const provider = deps.provider();
  const offline = deps.isOffline();

  if (offline && request.mode === 'rewrite') {
    throw processingError(
      'no_local_model',
      'Режим «переписать» в офлайн-режиме недоступен: для переписывания нужна локальная модель.',
      'Переключитесь в онлайн-режим или используйте режим «только исправить ошибки».',
    );
  }
  if (!offline && (!provider || !provider.isReady())) {
    const reason = provider?.readinessMessage() ?? 'Провайдер не настроен';
    throw processingError('no_provider', reason, 'Откройте настройки и укажите endpoint, модель и API-ключ.');
  }

  progress({ status: 'validating', message: 'Проверяем текст…' });
  await yieldToUi(canceled);

  // 2. Нормализация: единые переводы строк, пробелы.
  const normalized = normalize(request.text);

  // 3. Якоря (для проверки сохранности) из исходного нормализованного текста.
  const anchors = extractAnchors(normalized);

  // 4. Защита терминов: плейсхолдеры.
  const termValues = request.protectedTerms.map((t: ProtectedTerm) => t.value);
  const { text: protectedText, mapping } = placeProtectedTerms(normalized, termValues);
  const placeholderValues = mapping.map((m) => m.placeholder);

  // 5. Чанкинг.
  const chunks = chunkText(protectedText, deps.chunkSize());

  progress({ status: 'processing', part: 1, totalParts: chunks.length, message: 'Обрабатываем текст…' });

  const results: string[] = [];
  const allChanges: Change[] = [];
  const allWarnings: string[] = [];
  const allNotes: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    if (canceled()) {
      throw processingError('canceled', 'Обработка отменена.', '');
    }
    const chunk = chunks[i];
    progress({
      status: 'processing',
      part: i + 1,
      totalParts: chunks.length,
      message:
        chunks.length > 1
          ? `Обработка части ${i + 1} из ${chunks.length}…`
          : 'Обрабатываем текст…',
    });

    let response: ModelResponse | null = null;
    let attempts = 0;
    const maxAttempts = Math.max(1, deps.maxAttempts());

    const systemPrompt = buildSystemPrompt({
      mode: request.mode,
      tone: request.tone,
      audience: request.audience,
      purpose: request.purpose,
      protectedPlaceholders: placeholderValues,
      context: i > 0 ? chunk.context : undefined,
    });
    const userPrompt = buildUserPrompt(chunk.text, placeholderValues);

    while (attempts < maxAttempts && !canceled()) {
      attempts++;
      // Офлайн-режим: детерминированный корректор (только fix_errors).
      if (offline) {
        const correction = applyOfflineCorrection(chunk.text, request.mode);
        if (!correction) {
          throw processingError(
            'no_local_model',
            'Офлайн-обработка в режиме «переписать» невозможна без локальной модели.',
          );
        }
        response = {
          mode: 'fix_errors',
          text: correction.text,
          changes: correction.changes,
          notes: correction.notes,
          warnings: correction.warnings,
        };
        break;
      }

      // Онлайн-режим: вызов LLM.
      const call = await provider!.call({
        systemPrompt,
        userPrompt,
        temperature: deps.temperature(),
      });
      if (!call.ok) {
        throw processingError(
          call.code,
          call.message,
          call.hint ?? 'Проверьте настройки провайдера или сеть.',
        );
      }

      const parsed = parseModelResponse(call.raw);
      if (parsed.ok && parsed.response) {
        response = parsed.response;
        break;
      }

      if (attempts >= maxAttempts) {
        throw processingError(
          'invalid_response',
          'Модель вернула ответ, который не удалось разобрать за несколько попыток.',
          'Попробуйте ещё раз или смените модель.',
        );
      }

      // Корректирующий запрос.
      const correctionPrompt = buildCorrectionPrompt(call.raw, parsed.errors);
      const retry = await provider!.call({
        systemPrompt: systemPrompt + '\n\n' + correctionPrompt,
        userPrompt,
        temperature: deps.temperature(),
      });
      if (!retry.ok) {
        throw processingError(
          retry.code,
          retry.message,
          retry.hint ?? 'Проверьте настройки провайдера или сеть.',
        );
      }
      const retryParsed = parseModelResponse(retry.raw);
      if (retryParsed.ok && retryParsed.response) {
        response = retryParsed.response;
        break;
      }
      // Иначе ещё одна итерация цикла.
      void maxAttempts;
    }

    if (!response) {
      throw processingError('unknown', 'Не удалось получить ответ модели.');
    }

    // Валидация сохранности якорей в этой части (плейсхолдеры пока не восстанавливаем —
    // проверяем, что они на месте, а якоря числа/имена сохранились).
    const partAnchors = extractAnchors(chunk.text);
    const report = validateContent(
      chunk.text,
      response.text,
      request.mode,
      placeholderValues,
      partAnchors,
    );
    if (!report.ok) {
      // Попытка не удалась — пробуем ещё раз (в пределах лимита попыток) с указанием ошибок.
      if (attempts < maxAttempts && !offline) {
        const corrective = await provider!.call({
          systemPrompt:
            buildSystemPrompt({
              mode: request.mode,
              tone: request.tone,
              audience: request.audience,
              purpose: request.purpose,
              protectedPlaceholders: placeholderValues,
              context: i > 0 ? chunk.context : undefined,
            }) +
            '\n\nТвой ответ нарушил требования сохранности:\n' +
            report.errors.map((e) => `- ${e}`).join('\n') +
            '\nИсправь текст так, чтобы сохранить все фрагменты содержания, и верни валидный JSON.',
          userPrompt,
          temperature: deps.temperature(),
        });
        if (corrective.ok) {
          const reparsed = parseModelResponse(corrective.raw);
          if (reparsed.ok && reparsed.response) {
            const reReport = validateContent(
              chunk.text,
              reparsed.response.text,
              request.mode,
              placeholderValues,
              partAnchors,
            );
            if (reReport.ok) {
              response = reparsed.response;
            } else {
              allWarnings.push(...reReport.errors);
            }
          }
        }
      } else {
        allWarnings.push(...report.errors);
      }
    }

    // Восстановление плейсхолдеров в ответе этой части.
    const { restored, issues } = restorePlaceholders(response.text, mapping);
    if (issues.length > 0) {
      allWarnings.push(...issues);
    }

    results.push(restored);
    allChanges.push(...response.changes);
    allWarnings.push(...response.warnings ?? []);
    allNotes.push(...(response.notes ?? []));

    await yieldToUi(canceled);
  }

  progress({ status: 'assembling', message: 'Собираем результат…' });
  await yieldToUi(canceled);

  // 9. Сборка результата: склейка частей.
  const finalText = request.mode === 'rewrite' && chunks.length > 1 ? joinChunksParts(results) : results.join('\n');

  // Валидация полного результата по исходному тексту.
  const fullReport = validateContent(normalized, finalText, request.mode, termValues, anchors);
  if (!fullReport.ok) {
    allWarnings.push(...fullReport.errors);
    // Для офлайн-корректора и гарантий сохранности: если потеряны якоря — сигнал ошибки.
    const lostCritical = fullReport.lostAnchors.filter(
      (a) => !a.startsWith('защищённая сущность'),
    );
    if (lostCritical.length > 0) {
      throw processingError(
        'content_loss',
        `Не удалось сохранить фрагменты содержания: ${lostCritical.slice(0, 5).join(', ')}`,
        'Попробуйте ещё раз или ослабьте требования к тону.',
      );
    }
  }

  // Diff и пояснения: если модель не вернула changes в режиме rewrite — строим из diff.
  const diffTokens = buildDiff(normalized, finalText);
  const { total } = countChanges(diffTokens);
  let changes = allChanges;
  if (changes.length === 0 && total > 0) {
    changes = buildChangesFromDiff(diffTokens, request.mode);
  }

  return {
    result: {
      text: finalText,
      changes,
      notes: [...new Set(allNotes)],
      warnings: [...new Set(allWarnings)],
      unchanged: normalized === finalText,
      offlineRuleBased: offline,
    },
    finalText,
    changes,
    warnings: [...new Set(allWarnings)],
    notes: [...new Set(allNotes)],
  };
}

/** Склейка частей для режима rewrite: соединяем через пустую строку (абзацы). */
function joinChunksParts(parts: string[]): string {
  return parts.join('\n');
}

/** Строит changes из diff, когда модель их не вернула (требование промпта 15). */
function buildChangesFromDiff(tokens: ReturnType<typeof buildDiff>, mode: ProcessMode): Change[] {
  const changes: Change[] = [];
  let removedBuf = '';
  let addedBuf = '';
  let hasRemoved = false;
  let hasAdded = false;
  let prevSpace = false;

  const flush = () => {
    if ((hasRemoved || hasAdded) && (removedBuf || addedBuf)) {
      changes.push({
        category: mode === 'fix_errors' ? 'orthography' : 'style',
        before: removedBuf.trim() || (addedBuf.trim() ? '…' : ''),
        after: addedBuf.trim() || (removedBuf.trim() ? '…' : ''),
        reason: mode === 'fix_errors' ? 'исправлена ошибка' : 'изменена подача текста',
      });
    }
    removedBuf = '';
    addedBuf = '';
    hasRemoved = false;
    hasAdded = false;
  };

  for (const tok of tokens) {
    const space = tok.spaceBefore && (removedBuf.length > 0 || addedBuf.length > 0) && !prevSpace;
    if (tok.tag === 'removed') {
      if (space && removedBuf.length > 0) removedBuf += ' ';
      removedBuf += tok.text;
      hasRemoved = true;
      prevSpace = /\s$/.test(tok.text);
    } else if (tok.tag === 'added') {
      if (space && addedBuf.length > 0) addedBuf += ' ';
      addedBuf += tok.text;
      hasAdded = true;
      prevSpace = /\s$/.test(tok.text);
    } else {
      flush();
      prevSpace = false;
    }
  }
  flush();
  return changes;
}

function normalize(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function yieldToUi(canceled: () => boolean): Promise<void> {
  await sleep(0);
  if (canceled()) {
    throw processingError('canceled', 'Обработка отменена.', '');
  }
}

/** Текст результата как строка (для копирования). */
export function resultToPlainText(result: ProcessResult): string {
  return result.text;
}

/** Формирование «текста с пояснениями» из результата. */
export function resultToExplainedText(result: ProcessResult): string {
  const parts: string[] = [result.text];
  if (result.changes.length > 0) {
    parts.push('', '— Изменения —');
    result.changes.forEach((c, i) => {
      parts.push(
        `${i + 1}. [${changeCategoryLabel(c.category)}] «${c.before}» → «${c.after}»: ${c.reason}`,
      );
    });
  }
  if (result.notes.length > 0) {
    parts.push('', '— Пояснения —');
    parts.push(...result.notes.map((n) => `• ${n}`));
  }
  if (result.warnings.length > 0) {
    parts.push('', '— Предупреждения —');
    parts.push(...result.warnings.map((w) => `⚠ ${w}`));
  }
  return parts.join('\n');
}

export function changeCategoryLabel(category: Change['category']): string {
  const map: Record<Change['category'], string> = {
    orthography: 'Орфография',
    punctuation: 'Пунктуация',
    style: 'Стиль',
    tone: 'Тон',
    clarity: 'Ясность',
    structure: 'Структура',
    other: 'Прочее',
  };
  return map[category] ?? category;
}

export { diffToText };