/**
 * Системные промпты для модели. Вынесены в отдельный модуль, версионируются
 * и покрываются тестами. Собираются из режима, тона, аудитории, цели
 * и списка защищённых сущностей.
 */

import type { ProcessMode, ToneTemplate } from '../../domain/models';

/** Версия схемы промпта — менять при каждом изменении текста промпта. */
export const PROMPT_VERSION = 'pipeline-v1.0';

export interface PromptParams {
  mode: ProcessMode;
  tone: ToneTemplate;
  audience: string;
  purpose: string;
  /** Тексты защищённых сущностей (после замены плейсхолдерами — плейсхолдеры). */
  protectedPlaceholders: string[];
  /** Контекст предыдущей части (для чанкинга в режиме rewrite). */
  context?: string;
}

const FIX_ERRORS_RULES = `
Правила для режима «только исправить ошибки»:
- исправляй только орфографические, пунктуационные и явные грамматические ошибки;
- НЕ меняй стиль, лексику, порядок слов и структуру предложений;
- НЕ перефразируй и не «улучшай» текст;
- если сомневаешься в исправлении — не исправляй и добавь предупреждение в warnings;
- список changes содержит только исправления ошибок (категории orthography/punctuation);
- если правок нет — верни text без изменений и пустой changes.`;

const REWRITE_RULES = `
Правила для режима «переписать»:
- перепиши текст так, чтобы он соответствовал указанному тону, аудитории и цели;
- сохрани смысл, факты, имена, числа, даты, ссылки и термины;
- не добавляй новых фактов, домыслов и оценок;
- не удаляй смысловые фрагменты;
- сохраняй объём текста в разумных пределах: не сокращай смысл и не раздувай текст;
- не меняй язык текста (русский);
- не добавляй обращений и подписей, которых не было в исходном тексте.`;

const SHARED_RULES = `
Общие правила:
- не изменяй плейсхолдеры вида ⟦T1⟧, ⟦T2⟧ — не удаляй, не переставляй, не переименовывай;
  верни ВСЕ плейсхолдеры в итоговом тексте ровно в том же виде;
- отвечай строго валидным JSON по схеме, без лишнего текста вокруг.`;

const SCHEMA = `{"mode":"fix_errors|rewrite","text":"итоговый текст","changes":[{"category":"orthography|punctuation|style|tone|clarity|structure|other","before":"фрагмент исходного текста","after":"фрагмент итогового текста","reason":"пояснение на русском"}],"notes":[],"warnings":[]}`;

/** Собирает системный промпт. */
export function buildSystemPrompt(params: PromptParams): string {
  const modeLabel =
    params.mode === 'fix_errors'
      ? 'исправить только ошибки (орфографию и пунктуацию), сохранив стиль и лексику'
      : 'переписать текст под заданные тон, аудиторию и цель';

  const toneLine = params.tone
    ? `Тон: ${params.tone.name}. ${params.tone.description || ''}\nИнструкция по тону: ${params.tone.instruction}`.trim()
    : 'Тон: нейтральный.';

  const audienceLine = params.audience?.trim()
    ? `Аудитория: ${params.audience.trim()}.`
    : 'Аудитория: не указана.';
  const purposeLine = params.purpose?.trim()
    ? `Цель текста: ${params.purpose.trim()}.`
    : 'Цель текста: не указана.';

  const contextLine = params.context?.trim()
    ? `\nКонтекст предыдущей части текста (сохрани связность): «${params.context.trim()}»`
    : '';

  const protectedLine =
    params.protectedPlaceholders.length > 0
      ? `\nЗащищённые фрагменты (плейсхолдеры): ${params.protectedPlaceholders.join(', ')}.`
      : '';

  const rules = params.mode === 'fix_errors' ? FIX_ERRORS_RULES : REWRITE_RULES;

  return [
    `Ты — редактор русского текста. Твоя задача: ${modeLabel}.`,
    '',
    toneLine,
    audienceLine,
    purposeLine,
    '',
    rules,
    SHARED_RULES,
    protectedLine,
    contextLine,
    '',
    'Верни строго JSON по схеме:',
    SCHEMA,
    '',
    'Пояснения в changes и notes пиши на русском языке. Не оборачивай ответ в лишний текст.',
  ].join('\n');
}

/** Корректирующий запрос после невалидного ответа. */
export function buildCorrectionPrompt(previousRaw: string, errors: string[]): string {
  return [
    'Твой предыдущий ответ не прошёл проверку. Исправь его и верни ТОЛЬКО валидный JSON по схеме.',
    '',
    'Ошибки проверки:',
    ...errors.map((e) => `- ${e}`),
    '',
    'Предыдущий ответ:',
    previousRaw.slice(0, 4000),
    '',
    'Повтори попытку с учётом всех правил исходного задания. Ответ — строго JSON.',
  ].join('\n');
}

/** Системный промпт для проверки сохранности якорей (не используется напрямую моделью онлайн). */
export function PROMPT_VERSION_LABEL(): string {
  return PROMPT_VERSION;
}