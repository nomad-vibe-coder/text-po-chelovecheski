import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  extractProviderErrorMessage,
  fetchProviderModels,
  modelsEndpointFor,
  parseProviderHttpError,
} from '../src/infrastructure/llm/proxyapi';
import { OnlineLLMProvider } from '../src/infrastructure/llm/onlineProvider';
import { defaultSettings } from '../src/domain/models';
import { migrateSettings } from '../src/infrastructure/storage/db';
import {
  PROXYAPI_CHAT_ENDPOINT,
  PROXYAPI_DEFAULT_MODEL,
  PROXYAPI_MODELS_ENDPOINT,
} from '../src/domain/providers';

afterEach(() => vi.unstubAllGlobals());

const KEY = 'sk-test-secret-value';

describe('ProxyAPI: конфигурация по умолчанию', () => {
  it('по умолчанию используется единый API ProxyAPI и модель openai/gpt-5.4-mini', () => {
    const s = defaultSettings();
    expect(s.endpoint).toBe(PROXYAPI_CHAT_ENDPOINT);
    expect(s.endpoint).toBe('https://api.proxyapi.ru/v1/chat/completions');
    expect(s.model).toBe(PROXYAPI_DEFAULT_MODEL);
    expect(s.model).toBe('openai/gpt-5.4-mini');
    expect(PROXYAPI_MODELS_ENDPOINT).toBe('https://api.proxyapi.ru/v1/models');
  });
});

describe('migrateSettings: переход на ProxyAPI', () => {
  it('старые значения по умолчанию (api.openai.com / gpt-4o-mini) заменяются на ProxyAPI', () => {
    const legacy = { ...defaultSettings(), endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' };
    const { settings, migrated } = migrateSettings(legacy);
    expect(migrated).toBe(true);
    expect(settings.endpoint).toBe(PROXYAPI_CHAT_ENDPOINT);
    expect(settings.model).toBe(PROXYAPI_DEFAULT_MODEL);
  });

  it('модель openai/gpt-5-mini (убрана из каталога ProxyAPI) заменяется на актуальную', () => {
    const stale = { ...defaultSettings(), model: 'openai/gpt-5-mini' };
    const { settings, migrated } = migrateSettings(stale);
    expect(migrated).toBe(true);
    expect(settings.model).toBe(PROXYAPI_DEFAULT_MODEL);
    expect(settings.endpoint).toBe(PROXYAPI_CHAT_ENDPOINT);
  });

  it('пустые endpoint/модель заполняются значениями ProxyAPI', () => {
    const empty = { ...defaultSettings(), endpoint: '', model: '' };
    const { settings, migrated } = migrateSettings(empty);
    expect(migrated).toBe(true);
    expect(settings.endpoint).toBe(PROXYAPI_CHAT_ENDPOINT);
    expect(settings.model).toBe(PROXYAPI_DEFAULT_MODEL);
  });

  it('пользовательские настройки не трогаются', () => {
    const custom = { ...defaultSettings(), endpoint: 'https://my-proxy.example/v1/chat/completions', model: 'my/model' };
    const { settings, migrated } = migrateSettings(custom);
    expect(migrated).toBe(false);
    expect(settings.endpoint).toBe('https://my-proxy.example/v1/chat/completions');
    expect(settings.model).toBe('my/model');
  });

  it('настройки ProxyAPI остаются как есть', () => {
    const current = defaultSettings();
    const { migrated } = migrateSettings(current);
    expect(migrated).toBe(false);
  });
});

describe('extractProviderErrorMessage', () => {
  it('читает detail (проверки ProxyAPI)', () => {
    expect(extractProviderErrorMessage('{"detail":"Insufficient balance to run this request."}')).toBe(
      'Insufficient balance to run this request.',
    );
  });

  it('читает error.message (ошибка конечного сервиса в формате [OI])', () => {
    expect(
      extractProviderErrorMessage(
        '{"error":{"message":"This model\'s maximum context length is 128000 tokens.","type":"invalid_request_error"}}',
      ),
    ).toContain('maximum context length');
  });

  it('не падает на не-JSON и пустом теле', () => {
    expect(extractProviderErrorMessage('plain text error')).toBe('plain text error');
    expect(extractProviderErrorMessage('')).toBe('');
  });
});

describe('parseProviderHttpError', () => {
  it('401 → auth с подсказкой про ключ и адрес ProxyAPI', () => {
    const e = parseProviderHttpError(401, '{"detail":"Invalid API key"}');
    expect(e.code).toBe('auth');
    expect(e.message).toContain('401');
    expect(e.hint).toContain('console.proxyapi.ru');
    expect(e.hint).toContain('sk-');
  });

  it('402 без бюджета → balance (баланс)', () => {
    const e = parseProviderHttpError(402, '{"detail":"Insufficient balance to run this request."}');
    expect(e.code).toBe('balance');
    expect(e.hint).toContain('billing');
  });

  it('402 с бюджетом → balance (бюджет ключа)', () => {
    const e = parseProviderHttpError(402, '{"detail":"API Key budget exceeded."}');
    expect(e.code).toBe('balance');
    expect(e.message.toLowerCase()).toContain('бюджет');
  });

  it('403 → forbidden', () => {
    expect(parseProviderHttpError(403, '{}').code).toBe('forbidden');
  });

  it('404 → model_not_found с подсказкой о формате вендор/модель', () => {
    const e = parseProviderHttpError(404, '{"detail":"Model not supported"}');
    expect(e.code).toBe('model_not_found');
    expect(e.hint).toContain('вендор/модель');
  });

  it('429 → rate_limit', () => {
    expect(parseProviderHttpError(429, '').code).toBe('rate_limit');
  });

  it('502/503/504 → server', () => {
    expect(parseProviderHttpError(502, '').code).toBe('server');
    expect(parseProviderHttpError(504, '').code).toBe('server');
  });

  it('400 → bad_request', () => {
    const e = parseProviderHttpError(400, '{"error":{"message":"Unknown field"}}');
    expect(e.code).toBe('bad_request');
    expect(e.message).toContain('Unknown field');
  });

  it('не включает API-ключ в сообщения об ошибках', () => {
    for (const status of [400, 401, 402, 403, 404, 429, 502]) {
      const e = parseProviderHttpError(status, `{"detail":"bad key ${KEY}"}`);
      expect(e.message).not.toContain(KEY);
      expect(e.hint ?? '').not.toContain(KEY);
    }
  });
});

describe('modelsEndpointFor', () => {
  it('заменяет /chat/completions на /models', () => {
    expect(modelsEndpointFor('https://api.proxyapi.ru/v1/chat/completions')).toBe(
      'https://api.proxyapi.ru/v1/models',
    );
  });

  it('работает со слэшем в конце и другим адресом', () => {
    expect(modelsEndpointFor('https://example.com/v1/chat/completions/')).toBe('https://example.com/v1/models');
    expect(modelsEndpointFor('https://example.com/v1')).toBe('https://example.com/v1/models');
  });
});

describe('fetchProviderModels (проверка подключения)', () => {
  it('возвращает отсортированный список моделей', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'openai/gpt-5.4-mini', object: 'model' },
            { id: 'anthropic/claude-sonnet-4-5', object: 'model' },
            { id: 'deepseek/deepseek-chat', object: 'model' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchProviderModels(KEY, PROXYAPI_CHAT_ENDPOINT);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.models).toHaveLength(3);
      expect(res.models).toEqual([...res.models].sort((a, b) => a.localeCompare(b)));
      expect(res.models).toContain('openai/gpt-5.4-mini');
    }
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(PROXYAPI_MODELS_ENDPOINT);
    expect((init as RequestInit).method).toBe('GET');
    expect(((init as RequestInit).headers as Record<string, string>)['Authorization']).toBe(`Bearer ${KEY}`);
  });

  it('без ключа не делает сетевой запрос и возвращает auth', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchProviderModels('   ', PROXYAPI_CHAT_ENDPOINT);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('auth');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('401 от сервера → auth, ключ не утекает в сообщение', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"detail":"Invalid API key"}', { status: 401 }));
    const res = await fetchProviderModels(KEY, PROXYAPI_CHAT_ENDPOINT);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('auth');
      expect(res.message).not.toContain(KEY);
    }
  });

  it('сбой сети → network', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    const res = await fetchProviderModels(KEY, PROXYAPI_CHAT_ENDPOINT);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('network');
  });
});

describe('OnlineLLMProvider: запрос к ProxyAPI', () => {
  it('отправляет model, messages, temperature и response_format json_object', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"mode":"fix_errors","text":"ok"}' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const p = new OnlineLLMProvider(() => ({ endpoint: PROXYAPI_CHAT_ENDPOINT, model: PROXYAPI_DEFAULT_MODEL, apiKey: KEY }));
    const res = await p.call({ systemPrompt: 'sys', userPrompt: 'user', temperature: 0.2 });
    expect(res.ok).toBe(true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.proxyapi.ru/v1/chat/completions');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.model).toBe('openai/gpt-5.4-mini');
    expect(body.messages).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'user' },
    ]);
    expect(body.temperature).toBe(0.2);
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(((init as RequestInit).headers as Record<string, string>)['Authorization']).toBe(`Bearer ${KEY}`);
  });

  it('повторяет запрос без response_format, если модель его не поддерживает', async () => {
    let call = 0;
    const fetchMock = vi.fn(async () => {
      call++;
      if (call === 1) {
        return new Response('{"error":{"message":"response_format is not supported by this model"}}', { status: 400 });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const p = new OnlineLLMProvider(() => ({ endpoint: PROXYAPI_CHAT_ENDPOINT, model: 'custom/model', apiKey: KEY }));
    const res = await p.call({ systemPrompt: 's', userPrompt: 'u', temperature: 0 });
    expect(res.ok).toBe(true);
    expect(call).toBe(2);
    const secondBody = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(secondBody.response_format).toBeUndefined();
  });

  it('402 → balance с подсказкой про биллинг', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"detail":"Insufficient balance to run this request."}', { status: 402 }));
    const p = new OnlineLLMProvider(() => ({ endpoint: PROXYAPI_CHAT_ENDPOINT, model: PROXYAPI_DEFAULT_MODEL, apiKey: KEY }));
    const res = await p.call({ systemPrompt: 's', userPrompt: 'u', temperature: 0 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('balance');
      expect(res.hint).toContain('billing');
      expect(res.message).not.toContain(KEY);
    }
  });

  it('маскирует точное значение ключа, даже если провайдер вернул его в теле ошибки', async () => {
    const customKey = 'plain-secret-0123456789';
    vi.stubGlobal(
      'fetch',
      async () => new Response(`{"detail":"rejected key ${customKey} for model"}`, { status: 403 }),
    );
    const p = new OnlineLLMProvider(() => ({ endpoint: PROXYAPI_CHAT_ENDPOINT, model: PROXYAPI_DEFAULT_MODEL, apiKey: customKey }));
    const res = await p.call({ systemPrompt: 's', userPrompt: 'u', temperature: 0 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).not.toContain(customKey);
      expect(res.message).toContain('***');
    }
  });
});

