/**
 * Модальное окно «Настройки»: провайдер (ProxyAPI), endpoint, модель, API-ключ,
 * тема, режим по умолчанию, тон, вид вывода, параметры обработки.
 *
 * API-ключ НЕ встраивается в код и НЕ показывается в логах: пользователь вводит
 * его здесь, ключ сохраняется только в локальном хранилище устройства.
 */
import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { colors, radius, typography } from './theme';
import { Button, InputField, Modal } from './components/ui';
import { getApiKey } from '../infrastructure/platform/bridge';
import {
  PROXYAPI_BASE_URL,
  PROXYAPI_CHAT_ENDPOINT,
  PROXYAPI_CONSOLE_BILLING_URL,
  PROXYAPI_CONSOLE_KEYS_URL,
  PROXYAPI_DEFAULT_MODEL,
  PROXYAPI_DOCS_URL,
} from '../domain/providers';
import { fetchProviderModels } from '../infrastructure/llm/proxyapi';

interface Preset {
  endpoint: string;
  model: string;
  label: string;
}

const PRESETS: Record<string, Preset> = {
  proxyapi: {
    label: 'ProxyAPI (рекомендуется)',
    endpoint: PROXYAPI_CHAT_ENDPOINT,
    model: PROXYAPI_DEFAULT_MODEL,
  },
  openai: {
    label: '[OI]',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
  },
  deepseek: {
    label: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-chat',
  },
  local: {
    label: 'Локальный (Ollama)',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    model: 'llama3',
  },
};

/** Ссылка, открывающаяся в новой вкладке (в браузере и Android WebView). */
function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{ color: colors.primary, textDecoration: 'underline', cursor: 'pointer' }}
    >
      {children}
    </a>
  );
}

export function SettingsModal() {
  const { settings, settingsOpen, closeSettings, setSettingsPartial, apiKey, setApiKeyValue, showToast } = useAppStore();
  const [localKey, setLocalKey] = useState('');
  const [keyLoaded, setKeyLoaded] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [connectionMsg, setConnectionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (settingsOpen && !keyLoaded) {
      getApiKey().then((k) => {
        setLocalKey(k ?? '');
        setKeyLoaded(true);
      });
    }
    if (!settingsOpen) {
      setKeyLoaded(false);
      setConnectionMsg(null);
    }
  }, [settingsOpen, keyLoaded]);

  if (!settingsOpen) return null;

  const applyPreset = (key: string) => {
    const preset = PRESETS[key];
    if (!preset) return;
    setSettingsPartial({ endpoint: preset.endpoint, model: preset.model });
    setModels([]);
    setConnectionMsg(null);
  };

  const saveKey = async () => {
    const key = localKey.trim();
    await setApiKeyValue(key);
    showToast(key ? 'Ключ сохранён локально' : 'Ключ удалён', 'success');
    setConnectionMsg(null);
  };

  const loadModels = async () => {
    setModelsLoading(true);
    setConnectionMsg(null);
    // Используем введённый, но ещё не сохранённый ключ, если он есть.
    const key = localKey.trim() || apiKey;
    const res = await fetchProviderModels(key, settings.endpoint);
    setModelsLoading(false);
    if (res.ok) {
      setModels(res.models);
      setConnectionMsg({ ok: true, text: `Подключение работает: доступно моделей — ${res.models.length}.` });
    } else {
      setConnectionMsg({ ok: false, text: `${res.message}${res.hint ? ' ' + res.hint : ''}` });
    }
  };

  const isProxyApi = settings.endpoint.trim().startsWith('https://api.proxyapi.ru/');

  return (
    <Modal
      title="Настройки приложения"
      onClose={closeSettings}
      width={560}
      footer={
        <>
          <Button variant="secondary" onClick={closeSettings}>
            Закрыть
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Онлайн-провайдер</span>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {Object.entries(PRESETS).map(([key, p]) => (
              <button
                key={key}
                onClick={() => applyPreset(key)}
                style={{
                  border: `1px solid ${settings.endpoint === p.endpoint ? colors.primary : colors.border}`,
                  background: settings.endpoint === p.endpoint ? colors.primarySoft : colors.surface,
                  color: settings.endpoint === p.endpoint ? colors.primary : colors.textSecondary,
                  borderRadius: radius.pill,
                  padding: '4px 12px',
                  fontSize: typography.small.size,
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          {isProxyApi && (
            <p style={{ fontSize: typography.small.size, color: colors.textSecondary, margin: '8px 0 0', lineHeight: '1.5' }}>
              ProxyAPI — единый [OI]-совместимый API для моделей разных вендоров. Базовый адрес:{' '}
              <code>{PROXYAPI_BASE_URL}</code>. Оплата в рублях, без VPN.{' '}
              <ExternalLink href={PROXYAPI_DOCS_URL}>Документация</ExternalLink>.
            </p>
          )}
        </div>

        <InputField
          label="Endpoint ([OI]-совместимый)"
          value={settings.endpoint}
          onChange={(e) => setSettingsPartial({ endpoint: e.target.value })}
          placeholder={PROXYAPI_CHAT_ENDPOINT}
        />
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <InputField
              label="Модель"
              value={settings.model}
              onChange={(e) => setSettingsPartial({ model: e.target.value })}
              placeholder={PROXYAPI_DEFAULT_MODEL}
              hint={
                isProxyApi
                  ? 'Формат: вендор/модель, например openai/gpt-5.4-mini или deepseek/deepseek-v4.1-flash. Список — кнопкой «Проверить подключение и загрузить модели».'
                  : 'Идентификатор модели провайдера.'
              }
            />
          </div>
          {models.length > 0 && (
            <select
              aria-label="Выбрать модель из списка"
              value={models.includes(settings.model) ? settings.model : ''}
              onChange={(e) => e.target.value && setSettingsPartial({ model: e.target.value })}
              style={{
                height: 40,
                maxWidth: 170,
                padding: '0 8px',
                background: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radius.sm,
                fontSize: typography.small.size,
                color: colors.text,
                fontFamily: 'inherit',
              }}
            >
              <option value="">— выбрать —</option>
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>API-ключ</span>
          <p style={{ fontSize: typography.small.size, color: colors.textSecondary, margin: '4px 0 8px', lineHeight: '1.5' }}>
            Ключ вводится только здесь и хранится локально на устройстве (IndexedDB); в исходный код и
            логи он не попадает. Создайте ключ в личном кабинете:{' '}
            <ExternalLink href={PROXYAPI_CONSOLE_KEYS_URL}>console.proxyapi.ru → Ключи API</ExternalLink>{' '}
            (ключ начинается с <code>sk-</code>). Пополнить баланс:{' '}
            <ExternalLink href={PROXYAPI_CONSOLE_BILLING_URL}>Биллинг</ExternalLink>.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type={showKey ? 'text' : 'password'}
              value={localKey}
              onChange={(e) => setLocalKey(e.target.value)}
              placeholder="sk-…"
              aria-label="API-ключ провайдера"
              autoComplete="off"
              spellCheck={false}
              style={{
                flex: 1,
                height: 40,
                padding: '0 12px',
                background: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radius.sm,
                fontSize: typography.body.size,
                color: colors.text,
                fontFamily: 'inherit',
              }}
            />
            <Button variant="secondary" onClick={() => setShowKey(!showKey)}>
              {showKey ? 'Скрыть' : 'Показать'}
            </Button>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button variant="secondary" onClick={saveKey}>
              Сохранить ключ
            </Button>
            <Button variant="secondary" loading={modelsLoading} onClick={loadModels}>
              Проверить подключение и загрузить модели
            </Button>
            <span style={{ fontSize: typography.small.size, color: apiKey ? colors.success : colors.textMuted }}>
              {apiKey ? 'Ключ сохранён ✓' : 'Ключ не задан'}
            </span>
          </div>
          {connectionMsg && (
            <p
              role="status"
              style={{
                margin: '8px 0 0',
                fontSize: typography.small.size,
                color: connectionMsg.ok ? colors.success : colors.error,
                lineHeight: '1.5',
              }}
            >
              {connectionMsg.text}
            </p>
          )}
        </div>

        <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 12 }}>
          <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Интерфейс</span>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => setSettingsPartial({ theme: 'light' })}
              style={themeButton(settings.theme === 'light')}
            >
              Светлая тема
            </button>
            <button
              onClick={() => setSettingsPartial({ theme: 'dark' })}
              style={themeButton(settings.theme === 'dark')}
            >
              Тёмная тема
            </button>
          </div>
        </div>

        <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 12 }}>
          <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Обработка</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
            <InputField
              label="Температура (0–1)"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={String(settings.temperature)}
              onChange={(e) => setSettingsPartial({ temperature: Math.min(1, Math.max(0, Number(e.target.value) || 0)) })}
            />
            <InputField
              label="Попыток при сбое"
              type="number"
              min={1}
              max={5}
              value={String(settings.maxAttempts)}
              onChange={(e) => setSettingsPartial({ maxAttempts: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })}
            />
            <InputField
              label="Размер части (симв.)"
              type="number"
              min={500}
              max={8000}
              step={100}
              value={String(settings.chunkSize)}
              onChange={(e) => setSettingsPartial({ chunkSize: Math.min(8000, Math.max(500, Number(e.target.value) || 4000)) })}
            />
          </div>
          <p style={{ fontSize: typography.small.size, color: colors.textMuted, marginTop: 8 }}>
            Длинные тексты автоматически делятся на части по размеру части и собираются обратно.
          </p>
        </div>
      </div>
    </Modal>
  );
}

function themeButton(active: boolean): React.CSSProperties {
  return {
    border: `1px solid ${active ? colors.primary : colors.border}`,
    background: active ? colors.primarySoft : colors.surface,
    color: active ? colors.primary : colors.textSecondary,
    borderRadius: radius.sm,
    padding: '8px 14px',
    fontSize: typography.body.size,
    cursor: 'pointer',
    fontWeight: active ? 600 : 400,
  };
}