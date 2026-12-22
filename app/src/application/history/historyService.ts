/**
 * История обработок: локальное хранение, автоудаление через 12 часов,
 * внедряемые часы (fake clock) для тестирования.
 */

import type { HistoryItem } from '../../domain/models';

/** Срок жизни записи — 12 часов. */
export const HISTORY_TTL_MS = 12 * 60 * 60 * 1000;

export interface HistoryClock {
  now(): number;
}

export const systemClock: HistoryClock = { now: () => Date.now() };

/** Интерфейс хранилища истории (абстракция над IndexedDB). */
export interface HistoryStorage {
  list(): Promise<HistoryItem[]>;
  get(id: string): Promise<HistoryItem | undefined>;
  put(item: HistoryItem): Promise<void>;
  delete(id: string): Promise<void>;
  deleteMany(ids: string[]): Promise<void>;
  clear(): Promise<void>;
}

export interface HistoryServiceOptions {
  storage: HistoryStorage;
  clock?: HistoryClock;
  /** Обратный вызов после автоочистки по таймеру. */
  onPurgedByTimer?: (purgedCount: number, lastPurgedAt: number) => void;
}

export class HistoryService {
  private storage: HistoryStorage;
  private clock: HistoryClock;
  private onPurgedByTimer?: (purgedCount: number, lastPurgedAt: number) => void;
  /** Когда в последний раз происходила очистка по таймеру. */
  private lastTimerPurgeAt: number | null = null;
  private lastTimerPurgeCount = 0;

  constructor(opts: HistoryServiceOptions) {
    this.storage = opts.storage;
    this.clock = opts.clock ?? systemClock;
    this.onPurgedByTimer = opts.onPurgedByTimer;
  }

  /** Создаёт запись с expiresAt = now + 12ч. */
  createItem(input: Omit<HistoryItem, 'id' | 'createdAt' | 'expiresAt' | 'status'> & { status?: HistoryItem['status'] }): HistoryItem {
    const now = this.clock.now();
    return {
      ...input,
      id: generateId(),
      createdAt: now,
      expiresAt: now + HISTORY_TTL_MS,
      status: input.status ?? 'ready',
    };
  }

  async add(item: HistoryItem): Promise<void> {
    await this.storage.put(item);
  }

  /** Возвращает записи, отсортированные по убыванию времени создания. */
  async list(): Promise<HistoryItem[]> {
    const items = await this.storage.list();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  async get(id: string): Promise<HistoryItem | undefined> {
    return this.storage.get(id);
  }

  async delete(id: string): Promise<void> {
    await this.storage.delete(id);
  }

  /** Ручная очистка истории. */
  async clearHistory(): Promise<void> {
    await this.storage.clear();
  }

  /**
   * Автоудаление просроченных записей.
   * Возвращает число удалённых записей и время очистки.
   */
  async purgeExpired(): Promise<{ purged: number; at: number }> {
    const now = this.clock.now();
    const items = await this.storage.list();
    const expired = items.filter((item) => item.expiresAt <= now);
    if (expired.length === 0) return { purged: 0, at: now };

    await this.storage.deleteMany(expired.map((i) => i.id));

    // Фиксируем автоочистку по таймеру (для состояния «история очищена по таймеру»).
    const purgedRecord = this.createItem({
      originalText: '',
      resultText: '',
      mode: 'fix_errors',
      toneId: '',
      toneName: '',
      audience: '',
      purpose: '',
      protectedTerms: [],
      changes: [],
      notes: [],
      warnings: [],
      status: 'ready',
      purgedByTimer: true,
      purgedAt: now,
    });
    // Не сохраняем служебную запись — достаточно последнего времени очистки.
    void purgedRecord;

    this.lastTimerPurgeAt = now;
    this.lastTimerPurgeCount += expired.length;
    this.onPurgedByTimer?.(expired.length, now);
    return { purged: expired.length, at: now };
  }

  /** Осталось времени до удаления самой старой записи (для карточки). */
  timeToDeleteMs(item: HistoryItem): number {
    return Math.max(0, item.expiresAt - this.clock.now());
  }

  /** Форматирует «Удалится через 11 ч 40 мин». */
  formatTimeToDelete(item: HistoryItem): string {
    const ms = this.timeToDeleteMs(item);
    if (ms <= 0) return 'Удалится сейчас';
    const totalMin = Math.ceil(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h <= 0) return `Удалится через ${m} мин`;
    if (m === 0) return `Удалится через ${h} ч`;
    return `Удалится через ${h} ч ${m} мин`;
  }

  /** Признак: история была очищена по таймеру (для состояний UI). */
  get timerPurgeInfo(): { at: number | null; count: number } {
    return { at: this.lastTimerPurgeAt, count: this.lastTimerPurgeCount };
  }
}

/** Генерация идентификатора (уникален в рамках сессии/устройства). */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}