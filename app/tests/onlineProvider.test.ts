import { describe, expect, it, vi, afterEach } from 'vitest';
import { OnlineLLMProvider } from '../src/infrastructure/llm/onlineProvider';
import { buildSystemPrompt, buildCorrectionPrompt, PROMPT_VERSION } from '../src/application/pipeline/prompts';
import type { ToneTemplate } from '../domain/models';

afterEach(() => vi.unstubAllGlobals());

describe('OnlineLLMProvider', () => {
  it('не готов без ключа', () => {
    const p = new OnlineLLMProvider(() => ({ endpoint: 'http://x', model: 'm', apiKey: '' }));
    expect(p.isReady()).toBe(false);
    expect(p.readinessMessage()).toContain('ключ');
  });

  it('шлёт запрос с заголовком Authorization и разбирает ответ', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"mode":"fix_errors","text":"ok"}' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const p = new OnlineLLMProvider(() => ({ endpoint: 'https://api.example.com/v1/chat/completions', model: 'm', apiKey: 'sk-test' }));
    const res = await p.call({ systemPrompt: 'sys', userPrompt: 'user', temperature: 0.2 });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.raw).toContain('fix_errors');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    const headers = (init as RequestInit).headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer sk-test');
  });

  it('возвращает auth-ошибку на 401', async () => {
    vi.stubGlobal('fetch', async () => new Response('unauthorized', { status: 401 }));
    const p = new OnlineLLMProvider(() => ({ endpoint: 'http://x', model: 'm', apiKey: 'k' }));
    const res = await p.call({ systemPrompt: 's', userPrompt: 'u', temperature: 0 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('auth');
  });

  it('возвращает network-ошибку при сбое соединения', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    const p = new OnlineLLMProvider(() => ({ endpoint: 'http://x', model: 'm', apiKey: 'k' }));
    const res = await p.call({ systemPrompt: 's', userPrompt: 'u', temperature: 0 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('network');
  });
});

describe('buildSystemPrompt', () => {
  const tone: ToneTemplate = {
    id: 'official',
    name: 'Официально-деловой',
    description: 'деловой',
    instruction: 'вежливые формулировки',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  };

  it('содержит режим, тон, аудиторию, цель', () => {
    const prompt = buildSystemPrompt({
      mode: 'rewrite',
      tone,
      audience: 'коллеги',
      purpose: 'проинформировать',
      protectedPlaceholders: [],
    });
    expect(prompt).toContain('Официально-деловой');
    expect(prompt).toContain('коллеги');
    expect(prompt).toContain('проинформировать');
    expect(prompt).toContain('JSON');
    expect(prompt).not.toContain('{{');
  });

  it('для fix_errors запрещает менять стиль', () => {
    const prompt = buildSystemPrompt({
      mode: 'fix_errors',
      tone,
      audience: '',
      purpose: '',
      protectedPlaceholders: [],
    });
    expect(prompt).toContain('НЕ меняй стиль');
    expect(prompt.toLowerCase()).toContain('орфографию');
  });

  it('для rewrite требует сохранить факты', () => {
    const prompt = buildSystemPrompt({
      mode: 'rewrite',
      tone,
      audience: '',
      purpose: '',
      protectedPlaceholders: [],
    });
    expect(prompt).toContain('сохрани смысл');
    expect(prompt).toContain('не добавляй новых фактов');
  });

  it('включает защищённые плейсхолдеры и контекст', () => {
    const prompt = buildSystemPrompt({
      mode: 'rewrite',
      tone,
      audience: '',
      purpose: '',
      protectedPlaceholders: ['⟦T1⟧', '⟦T2⟧'],
      context: 'контекст предыдущей части',
    });
    expect(prompt).toContain('⟦T1⟧');
    expect(prompt).toContain('⟦T2⟧');
    expect(prompt).toContain('контекст предыдущей части');
    expect(prompt).toContain('не изменяй плейсхолдеры');
  });

  it('версия промпта зафиксирована', () => {
    expect(PROMPT_VERSION).toBe('pipeline-v1.0');
  });
});

describe('buildCorrectionPrompt', () => {
  it('перечисляет ошибки и просит исправить', () => {
    const prompt = buildCorrectionPrompt('{"bad":}', ['Поле text обязательно']);
    expect(prompt).toContain('Поле text обязательно');
    expect(prompt).toContain('не прошёл проверку');
  });
});

