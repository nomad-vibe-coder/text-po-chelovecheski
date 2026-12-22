/**
 * Локальное хранилище на IndexedDB (idb-keyval).
 * Храним историю, шаблоны тона, настройки. Секреты — отдельно (secure).
 */

import { createStore, get, set, del, keys, entries } from 'idb-keyval';
import type { AppSettings, HistoryItem, ToneTemplate } from '../../domain/models';
import { defaultSettings } from '../../domain/models';
import { PROXYAPI_CHAT_ENDPOINT, PROXYAPI_DEFAULT_MODEL } from '../../domain/providers';
import type { HistoryStorage } from '../../application/history/historyService';
import type { ToneTemplateStore } from '../../application/templates/toneTemplates';

const DB_NAME = 'text-po-chelovecheski';
const STORE_NAME = 'app-data';

// idb-keyval создаёт только один object store на базу при открытии, поэтому
// все данные (настройки, история, шаблоны) живут в одном store, а индекс
// истории — отдельным ключом в нём же.
const historyStore = createStore(DB_NAME, STORE_NAME);
const KEY_HISTORY_INDEX = 'history:index';
const KEY_SETTINGS = 'settings';
const KEY_ONBOARDED = 'onboarded';

// ---- История ----

/** История в одном store: индекс (id → ключ) и записи под ключами history:<id>. */
class IdbHistoryStorage implements HistoryStorage {
  async list(): Promise<HistoryItem[]> {
    const index = (await get<Record<string, string>>(KEY_HISTORY_INDEX, historyStore)) ?? {};
    const items: HistoryItem[] = [];
    for (const key of Object.values(index)) {
      const item = await get<HistoryItem>(key, historyStore).catch(() => undefined);
      if (item) items.push(item);
    }
    return items;
  }

  async get(id: string): Promise<HistoryItem | undefined> {
    const index = (await get<Record<string, string>>(KEY_HISTORY_INDEX, historyStore)) ?? {};
    const key = index[id];
    if (!key) return undefined;
    return get<HistoryItem>(key, historyStore).catch(() => undefined);
  }

  async put(item: HistoryItem): Promise<void> {
    const index = (await get<Record<string, string>>(KEY_HISTORY_INDEX, historyStore)) ?? {};
    const key = `history:${item.id}`;
    await set(key, item, historyStore);
    index[item.id] = key;
    await set(KEY_HISTORY_INDEX, index, historyStore);
  }

  async delete(id: string): Promise<void> {
    const index = (await get<Record<string, string>>(KEY_HISTORY_INDEX, historyStore)) ?? {};
    const key = index[id];
    if (!key) return;
    await del(key, historyStore);
    delete index[id];
    await set(KEY_HISTORY_INDEX, index, historyStore);
  }

  async deleteMany(ids: string[]): Promise<void> {
    for (const id of ids) await this.delete(id);
  }

  async clear(): Promise<void> {
    const index = (await get<Record<string, string>>(KEY_HISTORY_INDEX, historyStore)) ?? {};
    for (const key of Object.values(index)) await del(key, historyStore);
    await set(KEY_HISTORY_INDEX, {}, historyStore);
  }
}

export function createHistoryStorage(): HistoryStorage {
  return new IdbHistoryStorage();
}

// ---- Шаблоны тона ----

class IdbToneTemplateStore implements ToneTemplateStore {
  async list(): Promise<ToneTemplate[]> {
    const entriesMap = await entries<string, ToneTemplate>(historyStore);
    return entriesMap
      .filter(([k]) => k.startsWith('tone:'))
      .map(([, v]) => v);
  }

  async put(t: ToneTemplate): Promise<void> {
    await set(`tone:${t.id}`, t, historyStore);
  }

  async delete(id: string): Promise<void> {
    await del(`tone:${id}`, historyStore);
  }
}

export function createToneTemplateStore(): ToneTemplateStore {
  return new IdbToneTemplateStore();
}

// ---- Настройки ----

/** Старые значения по умолчанию (до подключения ProxyAPI). */
const LEGACY_DEFAULT_ENDPOINTS = new Set([
  'https://api.openai.com/v1/chat/completions',
  'https://api.openai.com/v1',
  '',
]);
const LEGACY_DEFAULT_MODELS = new Set([
  'gpt-4o-mini',
  '',
  // Модель из ранней версии интеграции: убрана из каталога ProxyAPI (404).
  'openai/gpt-5-mini',
]);

/**
 * Миграция сохранённых настроек на ProxyAPI.
 *
 * - Старые значения по умолчанию (endpoint api.openai.com / пустой, модель
 *   gpt-4o-mini / пустая / openai/gpt-5-mini) заменяются на актуальные значения ProxyAPI.
 * - Пользовательские настройки (свой endpoint или своя модель) не трогаются.
 */
export function migrateSettings(s: AppSettings): { settings: AppSettings; migrated: boolean } {
  const endpoint = (s.endpoint ?? '').trim();
  const model = (s.model ?? '').trim();

  const endpointIsLegacy = LEGACY_DEFAULT_ENDPOINTS.has(endpoint);
  const endpointIsProxy = endpoint === PROXYAPI_CHAT_ENDPOINT;
  const modelIsLegacy = LEGACY_DEFAULT_MODELS.has(model);

  let migrated = false;
  const next: AppSettings = { ...s };

  // Endpoint: только если остался старый/пустой.
  if (endpointIsLegacy) {
    next.endpoint = PROXYAPI_CHAT_ENDPOINT;
    migrated = true;
  }

  // Модель: только если это ProxyAPI (или старый endpoint) и модель устарела/пустая.
  // У пользовательского провайдера имя модели своё — не трогаем.
  if (modelIsLegacy && (endpointIsProxy || endpointIsLegacy)) {
    next.model = PROXYAPI_DEFAULT_MODEL;
    migrated = true;
  }

  return { settings: next, migrated };
}

export async function loadSettings(): Promise<AppSettings> {
  const stored = await get<AppSettings>(KEY_SETTINGS, historyStore).catch(() => undefined);
  const merged: AppSettings = { ...defaultSettings(), ...(stored ?? {}) };
  const { settings, migrated } = migrateSettings(merged);
  if (migrated) {
    // Запоминаем миграцию, чтобы не повторять её и не перезаписывать выбор пользователя.
    await set(KEY_SETTINGS, settings, historyStore).catch(() => undefined);
  }
  return settings;
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await set(KEY_SETTINGS, s, historyStore);
}

export async function hasOnboarded(): Promise<boolean> {
  const v = await get<boolean>(KEY_ONBOARDED, historyStore).catch(() => false);
  return v === true;
}

export async function setOnboarded(): Promise<void> {
  await set(KEY_ONBOARDED, true, historyStore);
}

// ---- Секреты (API-ключ) ----

/**
 * Хранение API-ключа. В Web и на Android — локальное хранилище приложения
 * (IndexedDB). Ключ не логируется, не пишется в консоль и не покидает устройство.
 */
export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

class LocalSecretStore implements SecretStore {
  // Отдельная база: idb-keyval не умеет несколько store в одной базе.
  private store = createStore(`${DB_NAME}-secrets`, 'secrets');
  async get(key: string): Promise<string | null> {
    const v = await get<string>(`secret:${key}`, this.store).catch(() => undefined);
    return v ?? null;
  }
  async set(key: string, value: string): Promise<void> {
    await set(`secret:${key}`, value, this.store);
  }
  async delete(key: string): Promise<void> {
    await del(`secret:${key}`, this.store);
  }
}

let secretStore: SecretStore | null = null;

export function getSecretStore(): SecretStore {
  if (!secretStore) {
    secretStore = new LocalSecretStore();
  }
  return secretStore;
}

export const API_KEY_SECRET = 'provider:apiKey';

export { keys as idbKeys };