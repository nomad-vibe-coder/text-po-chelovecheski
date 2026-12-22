/**
 * ProxyAPI (proxyapi.ru): разбор ошибок HTTP и запрос списка моделей.
 *
 * Формат ошибок (см. https://proxyapi.ru/docs/errors):
 * - проверки ProxyAPI отвечают телом {"detail": "..."};
 * - ошибки конечного сервиса приходят в формате [OI]:
 *   {"error": {"message": "...", "type": "...", "param": null, "code": null}}.
 *
 * Ключ API никогда не попадает в сообщения об ошибках и не логируется.
 */

import type { LLMCallErrorCode } from './types';
import { PROXYAPI_MODELS_ENDPOINT } from '../../domain/providers';

export interface ProviderErrorInfo {
  code: LLMCallErrorCode;
  /** Сообщение для пользователя на русском. */
  message: string;
  /** Что сделать, чтобы исправить ситуацию. */
  hint?: string;
}

/**
 * Маскирует похожие на секреты фрагменты в тексте ошибки:
 * ключи вида sk-…, заголовки Bearer … . Нужно, чтобы провайдер,
 * вернувший ключ в теле ошибки, не показал его пользователю и в логах.
 */
export function redactSecrets(text: string): string {
  return text
    .replace(/\bsk-[A-Za-z0-9_-]{6,}/g, 'sk-***')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{6,}/gi, 'Bearer ***');
}

/** Достаёт человекочитаемое описание ошибки из тела ответа. */
export function extractProviderErrorMessage(body: string): string {
  const raw = (body ?? '').trim();
  if (!raw) return '';
  let result = raw.slice(0, 300);
  try {
    const parsed = JSON.parse(raw) as {
      detail?: unknown;
      error?: unknown;
      message?: unknown;
    };
    if (typeof parsed?.detail === 'string' && parsed.detail.trim()) {
      result = parsed.detail.trim().slice(0, 300);
    } else if (parsed?.error && typeof parsed.error === 'object') {
      const msg = (parsed.error as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim()) result = msg.trim().slice(0, 300);
    } else if (typeof parsed?.error === 'string' && parsed.error.trim()) {
      result = parsed.error.trim().slice(0, 300);
    } else if (typeof parsed?.message === 'string' && parsed.message.trim()) {
      result = parsed.message.trim().slice(0, 300);
    }
  } catch {
    // не JSON — используем текст как есть
  }
  return redactSecrets(result);
}

/**
 * Преобразует HTTP-статус и тело ответа провайдера в понятную ошибку.
 * Коды и рекомендации — по документации ProxyAPI (раздел «Ошибки»).
 */
export function parseProviderHttpError(status: number, body: string): ProviderErrorInfo {
  const detail = extractProviderErrorMessage(body);
  const suffix = detail ? `: ${detail}` : '';

  switch (status) {
    case 400:
      return {
        code: 'bad_request',
        message: `Провайдер отклонил запрос (400)${suffix}`,
        hint: 'Проверьте идентификатор модели (формат «вендор/модель», например openai/gpt-5.4-mini) и параметры запроса.',
      };
    case 401:
      return {
        code: 'auth',
        message: 'Ключ API не распознан (401)',
        hint: 'Проверьте ключ ProxyAPI: он начинается с sk- и создаётся в console.proxyapi.ru → «Ключи API». Ключ работает только с адресом ProxyAPI.',
      };
    case 402: {
      const budget = /budget|бюджет/i.test(detail);
      return {
        code: 'balance',
        message: budget
          ? `Исчерпан бюджет ключа или аккаунта (402)${suffix}`
          : `Недостаточно средств на балансе ProxyAPI (402)${suffix}`,
        hint: 'Пополните баланс в разделе «Биллинг»: https://console.proxyapi.ru/billing',
      };
    }
    case 403:
      return {
        code: 'forbidden',
        message: `Доступ запрещён (403)${suffix}`,
        hint: 'Проверьте настройки ключа: разрешена ли нужная модель, белый список IP-адресов и разрешённые эндпоинты.',
      };
    case 404:
      return {
        code: 'model_not_found',
        message: `Модель не найдена (404)${suffix}`,
        hint: 'Укажите идентификатор в формате «вендор/модель» (например, openai/gpt-5.4-mini). Список моделей — кнопка «Загрузить модели» или https://api.proxyapi.ru/v1/models.',
      };
    case 429:
      return {
        code: 'rate_limit',
        message: `Превышен лимит частоты запросов (429)${suffix}`,
        hint: 'Подождите немного и повторите запрос.',
      };
    case 502:
    case 503:
    case 504:
      return {
        code: 'server',
        message: `Сервис провайдера временно недоступен (${status})${suffix}`,
        hint: 'Повторите запрос позже.',
      };
    default:
      return {
        code: 'unknown',
        message: `Сервис провайдера вернул ошибку ${status}${suffix}`,
        hint: 'Проверьте настройки провайдера и повторите попытку.',
      };
  }
}

/**
 * Адрес списка моделей по адресу chat completions:
 * .../chat/completions → .../models. Для нестандартных адресов — .../models.
 */
export function modelsEndpointFor(chatEndpoint: string): string {
  const trimmed = chatEndpoint.trim().replace(/\/+$/, '');
  if (!trimmed) return PROXYAPI_MODELS_ENDPOINT;
  const suffix = '/chat/completions';
  if (trimmed.toLowerCase().endsWith(suffix)) {
    return trimmed.slice(0, -suffix.length) + '/models';
  }
  return `${trimmed}/models`;
}

export type ModelsFetchResult =
  | { ok: true; models: string[] }
  | { ok: false; code: LLMCallErrorCode; message: string; hint?: string };

/**
 * Запрашивает список моделей у [OI]-совместимого провайдера (GET /models).
 * Используется для проверки ключа и подбора идентификатора модели.
 */
export async function fetchProviderModels(
  apiKey: string,
  chatEndpoint: string,
): Promise<ModelsFetchResult> {
  const key = apiKey.trim();
  if (!key) {
    return {
      ok: false,
      code: 'auth',
      message: 'Ключ API не указан',
      hint: 'Введите ключ в поле «API-ключ» и нажмите «Сохранить ключ».',
    };
  }

  const url = modelsEndpointFor(chatEndpoint);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, ...parseProviderHttpError(res.status, body) };
    }
    const data = (await res.json()) as { data?: Array<{ id?: unknown }> };
    const models = (data?.data ?? [])
      .map((m) => (typeof m?.id === 'string' ? m.id : ''))
      .filter((id) => id.length > 0)
      .sort((a, b) => a.localeCompare(b));
    if (models.length === 0) {
      return {
        ok: false,
        code: 'unknown',
        message: 'Провайдер вернул пустой список моделей',
        hint: 'Проверьте адрес endpoint и доступность сервиса.',
      };
    }
    return { ok: true, models };
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      return {
        ok: false,
        code: 'timeout',
        message: 'Превышено время ожидания ответа провайдера',
        hint: 'Проверьте соединение и повторите попытку.',
      };
    }
    return {
      ok: false,
      code: 'network',
      message: 'Нет соединения с провайдером. Проверьте сеть и настройки.',
      hint: 'Для офлайн-работы переключите режим на «Офлайн».',
    };
  } finally {
    clearTimeout(timer);
  }
}