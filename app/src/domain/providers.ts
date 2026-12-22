/**
 * Константы онлайн-провайдера ProxyAPI (proxyapi.ru) — единый [OI]-совместимый API.
 *
 * Документация:
 * - Быстрый старт: https://proxyapi.ru/docs/quickstart
 * - Единый API: https://proxyapi.ru/docs/api-overview
 * - Модели: https://proxyapi.ru/docs/models
 * - Ошибки: https://proxyapi.ru/docs/errors
 *
 * Ключ API в код не встраивается: он вводится пользователем в настройках
 * приложения и хранится только локально (IndexedDB), не логируется.
 */

/** Базовый адрес единого API ProxyAPI. */
export const PROXYAPI_BASE_URL = 'https://api.proxyapi.ru/v1';

/** Эндпоинт чат-дополнений (единый API, формат [OI]). */
export const PROXYAPI_CHAT_ENDPOINT = `${PROXYAPI_BASE_URL}/chat/completions`;

/** Эндпоинт списка моделей. */
export const PROXYAPI_MODELS_ENDPOINT = `${PROXYAPI_BASE_URL}/models`;

/**
 * Модель по умолчанию. Актуальная на дату интеграции (каталог ProxyAPI, декабрь 2026):
 * openai/gpt-5.4-mini — поддерживает структурированный вывод (JSON), контекст 1M.
 * Прежняя модель openai/gpt-5-mini из примера быстрого старта убрана из каталога
 * (страница модели отдаёт 404), поэтому она не используется.
 * Идентификатор всегда пишется в формате «вендор/модель».
 */
export const PROXYAPI_DEFAULT_MODEL = 'openai/gpt-5.4-mini';

/** Запасные модели (проверены по каталогу ProxyAPI): дешёвые, с JSON. */
export const PROXYAPI_FALLBACK_MODELS = [
  'openai/gpt-5.4-mini',
  'deepseek/deepseek-v4.1-flash',
  'openai/gpt-5.4-nano',
] as const;

/** Где создать ключ API (личный кабинет ProxyAPI). */
export const PROXYAPI_CONSOLE_KEYS_URL = 'https://console.proxyapi.ru/keys';

/** Где пополнить баланс. */
export const PROXYAPI_CONSOLE_BILLING_URL = 'https://console.proxyapi.ru/billing';

/** Документация быстрого старта. */
export const PROXYAPI_DOCS_URL = 'https://proxyapi.ru/docs/quickstart';