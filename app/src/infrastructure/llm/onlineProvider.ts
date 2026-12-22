/**
 * Онлайн-провайдер: [OI]-совместимый API (chat completions).
 * По умолчанию — ProxyAPI (proxyapi.ru), единый API:
 *   POST https://api.proxyapi.ru/v1/chat/completions
 *   Authorization: Bearer <ключ ProxyAPI>
 * Документация: https://proxyapi.ru/docs/api-overview
 *
 * Ключ берётся только из локального хранилища (настройки приложения),
 * не встраивается в код и не логируется.
 */

import type { LLMCallParams, LLMCallResult, LLMProvider, LLMCallErrorCode } from './types';
import type { AppSettings } from '../../domain/models';
import { parseProviderHttpError } from './proxyapi';

export interface OnlineProviderConfig {
  endpoint: string;
  model: string;
  apiKey: string;
}

/** Внутренний результат запроса: плюс признак «повторить без response_format». */
type SendResult =
  | { ok: true; raw: string }
  | {
      ok: false;
      code: LLMCallErrorCode;
      message: string;
      hint?: string;
      retryWithoutResponseFormat?: boolean;
    };

const TIMEOUT_MS = 120_000;

export class OnlineLLMProvider implements LLMProvider {
  readonly id = 'online';

  constructor(private config: () => OnlineProviderConfig) {}

  isReady(): boolean {
    const c = this.config();
    return c.endpoint.trim().length > 0 && c.model.trim().length > 0 && c.apiKey.trim().length > 0;
  }

  readinessMessage(): string {
    const c = this.config();
    if (!c.endpoint.trim()) return 'Не указан endpoint провайдера.';
    if (!c.model.trim()) return 'Не указана модель.';
    if (!c.apiKey.trim()) return 'Не указан API-ключ.';
    return '';
  }

  async call(params: LLMCallParams): Promise<LLMCallResult> {
    const c = this.config();
    if (!this.isReady()) {
      return {
        ok: false,
        code: 'auth',
        message: this.readinessMessage() || 'Провайдер не настроен',
        hint: 'Откройте настройки ⚙ и укажите endpoint, модель и API-ключ.',
      };
    }

    // Основной запрос — с response_format: json_object (структурированный вывод).
    const first = await this.send(c, params, true);
    if (first.ok) return first;

    // Некоторые модели не поддерживают response_format — повторяем без него,
    // если провайдер явно пожаловался на этот параметр.
    if (first.retryWithoutResponseFormat) {
      const second = await this.send(c, params, false);
      if (second.ok) return second;
      const { retryWithoutResponseFormat: _ignored, ...rest } = second;
      return maskKeyInResult(rest, c.apiKey);
    }

    const { retryWithoutResponseFormat: _ignored, ...rest } = first;
    return maskKeyInResult(rest, c.apiKey);
  }

  private async send(
    c: OnlineProviderConfig,
    params: LLMCallParams,
    withJsonMode: boolean,
  ): Promise<SendResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const payload: Record<string, unknown> = {
        model: c.model,
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
        temperature: params.temperature,
      };
      if (withJsonMode) {
        payload.response_format = { type: 'json_object' };
      }

      const res = await fetch(c.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${c.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const info = parseProviderHttpError(res.status, body);
        const retryWithoutResponseFormat =
          withJsonMode && res.status === 400 && /response_format|json_object|json mode/i.test(body);
        return { ok: false, ...info, retryWithoutResponseFormat };
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data?.choices?.[0]?.message?.content;
      if (!content || content.trim().length === 0) {
        return { ok: false, code: 'unknown', message: 'Провайдер вернул пустой ответ' };
      }
      return { ok: true, raw: content };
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
        hint: 'Для работы без сети переключите режим на «Офлайн».',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Фабрика онлайн-провайдера из настроек приложения. */
export function createOnlineProvider(settingsRef: () => AppSettings, apiKeyRef: () => string): OnlineLLMProvider {
  return new OnlineLLMProvider(() => ({
    endpoint: settingsRef().endpoint,
    model: settingsRef().model,
    apiKey: apiKeyRef(),
  }));
}

/** Вырезает точное значение ключа из сообщения об ошибке, если провайдер его вернул. */
function maskKeyInResult(
  result: { ok: false; code: LLMCallErrorCode; message: string; hint?: string },
  apiKey: string,
): LLMCallResult {
  const key = apiKey.trim();
  if (!key) return result;
  const mask = (s: string) => s.split(key).join('***');
  return { ...result, message: mask(result.message), hint: result.hint ? mask(result.hint) : undefined };
}