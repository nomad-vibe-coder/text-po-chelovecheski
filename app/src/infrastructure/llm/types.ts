/**
 * Интерфейс LLM-провайдера. Онлайн и офлайн провайдеры взаимозаменяемы.
 */

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMCallParams {
  systemPrompt: string;
  userPrompt: string;
  /** Температура (0..2). */
  temperature: number;
}

/** Коды ошибок вызова провайдера. */
export type LLMCallErrorCode =
  | 'network'
  | 'auth'
  | 'balance'
  | 'forbidden'
  | 'model_not_found'
  | 'rate_limit'
  | 'server'
  | 'bad_request'
  | 'no_local_model'
  | 'timeout'
  | 'unknown';

/** Результат вызова LLM: либо ответ, либо ошибка с кодом и подсказкой. */
export type LLMCallResult =
  | { ok: true; raw: string }
  | { ok: false; code: LLMCallErrorCode; message: string; hint?: string };

export interface LLMProvider {
  readonly id: string;
  /** Готов ли провайдер к работе (ключ, модель и т.п.). */
  isReady(): boolean;
  /** Причина, если не готов. */
  readinessMessage(): string;
  /** Единичный вызов. */
  call(params: LLMCallParams): Promise<LLMCallResult>;
}

/** Сериализация с предзаполненными плейсхолдерами: пользовательский промпт. */
export function buildUserPrompt(text: string, protectedPlaceholders: string[]): string {
  const parts: string[] = [];
  if (protectedPlaceholders.length > 0) {
    parts.push(
      `Защищённые фрагменты уже заменены плейсхолдерами: ${protectedPlaceholders.join(', ')}. ` +
        'Не изменяй плейсхолдеры и верни их в итоговом тексте на тех же местах.',
    );
  }
  parts.push(`Обработай следующий текст:\n\n${text}`);
  return parts.join('\n\n');
}