/**
 * Доменная модель приложения «Текст по-человечески».
 * Чистые данные без зависимостей от UI и хранилища.
 */

import { PROXYAPI_CHAT_ENDPOINT, PROXYAPI_DEFAULT_MODEL } from './providers';

/** Режим обработки. */
export type ProcessMode = 'fix_errors' | 'rewrite';

/** Вид вывода результата. */
export type OutputView = 'text' | 'explained' | 'edits' | 'file';

/** Категория изменения. */
export type ChangeCategory =
  | 'orthography'
  | 'punctuation'
  | 'style'
  | 'tone'
  | 'clarity'
  | 'structure'
  | 'other';

/** Один пункт правки. */
export interface Change {
  /** Категория правки (по контракту модели). */
  category: ChangeCategory;
  /** Фрагмент исходного текста (реально присутствует в оригинале). */
  before: string;
  /** Фрагмент итогового текста (реально присутствует в результате). */
  after: string;
  /** Краткое пояснение на русском. */
  reason: string;
}

/** Сущность, помеченная пользователем как «не трогать». */
export interface ProtectedTerm {
  id: string;
  /** Точный текст сущности. */
  value: string;
  /** Чувствительность к регистру (по умолчанию нет). */
  caseSensitive?: boolean;
}

/** Ответ модели по контракту (Приложение A промпта). */
export interface ModelResponse {
  mode: ProcessMode;
  /** Итоговый текст целиком. */
  text: string;
  changes: Change[];
  notes: string[];
  warnings: string[];
}

/** Запись истории обработки. */
export interface HistoryItem {
  id: string;
  createdAt: number;
  /** Автоудаление через 12 часов. */
  expiresAt: number;
  mode: ProcessMode;
  toneId: string;
  toneName: string;
  audience: string;
  purpose: string;
  /** Помеченные сущности «не трогать». */
  protectedTerms: ProtectedTerm[];
  originalText: string;
  resultText: string;
  changes: Change[];
  notes: string[];
  warnings: string[];
  /** Статус записи. */
  status: 'ready' | 'error' | 'canceled';
  /** Текст ошибки, если статус error. */
  errorMessage?: string;
  /** Имя исходного файла, если текст загружен из файла. */
  sourceFileName?: string;
  /** Удалён ли результат по таймеру (для состояний интерфейса). */
  purgedByTimer?: boolean;
  /** Когда была очищена по таймеру. */
  purgedAt?: number;
}

/** Шаблон тона. */
export interface ToneTemplate {
  id: string;
  name: string;
  description: string;
  /** Инструкция для модели (подставляется в системный промпт). */
  instruction: string;
  /** Встроенный шаблон нельзя удалить/переименовать, можно дублировать. */
  builtin: boolean;
  /** Пользовательский шаблон. */
  custom?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Настройки приложения. */
export interface AppSettings {
  /** Режим работы интерфейса. */
  mode: 'online' | 'offline';
  /** Ключ провайдера хранится в secure storage; здесь — только признак наличия. */
  providerConfigured: boolean;
  /** Эндпоинт OpenAI-совместимого API. */
  endpoint: string;
  /** Имя модели онлайн-провайдера. */
  model: string;
  /** Путь к локальной модели (офлайн). */
  localModelPath: string;
  /** Тема: светлая/тёмная. */
  theme: 'light' | 'dark';
  /** Режим по умолчанию. */
  defaultMode: ProcessMode;
  /** Тон по умолчанию. */
  defaultToneId: string;
  /** Вид вывода по умолчанию. */
  defaultOutputView: OutputView;
  /** Язык интерфейса. */
  language: 'ru';
  /** Температура модели. */
  temperature: number;
  /** Максимум попыток при невалидном ответе модели. */
  maxAttempts: number;
  /** Максимальный размер части для чанкинга (в символах). */
  chunkSize: number;
}

/** Настройки по умолчанию. */
export function defaultSettings(): AppSettings {
  return {
    mode: 'online',
    providerConfigured: false,
    endpoint: PROXYAPI_CHAT_ENDPOINT,
    model: PROXYAPI_DEFAULT_MODEL,
    localModelPath: '',
    theme: 'light',
    defaultMode: 'fix_errors',
    defaultToneId: 'neutral',
    defaultOutputView: 'text',
    language: 'ru',
    temperature: 0.2,
    maxAttempts: 2,
    chunkSize: 4000,
  };
}

/** Статус обработки для прогресса. */
export type ProcessingStatus =
  | 'idle'
  | 'validating'
  | 'loading_file'
  | 'processing'
  | 'assembling'
  | 'done'
  | 'error'
  | 'canceled';

/** Ход обработки. */
export interface ProgressInfo {
  status: ProcessingStatus;
  /** Номер текущей части (1-based). */
  part?: number;
  /** Всего частей. */
  totalParts?: number;
  /** Сообщение этапа. */
  message?: string;
}

/** Запрос на обработку текста. */
export interface ProcessRequest {
  text: string;
  mode: ProcessMode;
  tone: ToneTemplate;
  audience: string;
  purpose: string;
  protectedTerms: ProtectedTerm[];
  sourceFileName?: string;
}

/** Результат обработки. */
export interface ProcessResult {
  /** Итоговый текст. */
  text: string;
  changes: Change[];
  notes: string[];
  warnings: string[];
  /** Признак: изменений нет. */
  unchanged: boolean;
  /** Признак: результат получен детерминированным офлайн-корректором. */
  offlineRuleBased?: boolean;
}

/** Ошибка обработки с машиночитаемым кодом. */
export interface ProcessingError extends Error {
  code:
    | 'empty_text'
    | 'no_provider'
    | 'no_local_model'
    | 'network'
    | 'auth'
    | 'balance'
    | 'forbidden'
    | 'model_not_found'
    | 'rate_limit'
    | 'server'
    | 'bad_request'
    | 'timeout'
    | 'invalid_response'
    | 'content_loss'
    | 'canceled'
    | 'unsupported_format'
    | 'corrupted_file'
    | 'unknown';
  /** Подсказка для пользователя. */
  hint?: string;
}

export function processingError(
  code: ProcessingError['code'],
  message: string,
  hint?: string,
): ProcessingError {
  const e = new Error(message) as ProcessingError;
  e.code = code;
  e.hint = hint;
  return e;
}

/** Импортированный файл. */
export interface ImportedFile {
  name: string;
  size: number;
  text: string;
  /** MIME-тип, если определён. */
  mime?: string;
}

/** Экспортированный файл (байты). */
export interface ExportedFile {
  fileName: string;
  mime: string;
  data: Uint8Array;
}