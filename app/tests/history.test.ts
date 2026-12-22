import { describe, expect, it, vi } from 'vitest';
import { HISTORY_TTL_MS, HistoryService, type HistoryClock, type HistoryStorage } from '../src/application/history/historyService';
import type { HistoryItem } from '../domain/models';

/** In-memory хранилище для тестов. */
class MemoryStorage implements HistoryStorage {
  private map = new Map<string, HistoryItem>();
  async list() { return [...this.map.values()]; }
  async get(id: string) { return this.map.get(id); }
  async put(item: HistoryItem) { this.map.set(item.id, item); }
  async delete(id: string) { this.map.delete(id); }
  async deleteMany(ids: string[]) { ids.forEach((id) => this.map.delete(id)); }
  async clear() { this.map.clear(); }
}

function makeItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    id: 'id-1',
    createdAt: 1000,
    expiresAt: 1000 + HISTORY_TTL_MS,
    mode: 'fix_errors',
    toneId: 'neutral',
    toneName: 'Нейтральный',
    audience: '',
    purpose: '',
    protectedTerms: [],
    originalText: 'исходный',
    resultText: 'результат',
    changes: [],
    notes: [],
    warnings: [],
    status: 'ready',
    ...overrides,
  };
}

describe('HistoryService', () => {
  it('создаёт запись с expiresAt = createdAt + 12 ч', () => {
    const clock: HistoryClock = { now: () => 1_000_000 };
    const hs = new HistoryService({ storage: new MemoryStorage(), clock });
    const item = hs.createItem({
      originalText: 'a',
      resultText: 'b',
      mode: 'rewrite',
      toneId: 'x',
      toneName: 'Тон',
      audience: '',
      purpose: '',
      protectedTerms: [],
      changes: [],
      notes: [],
      warnings: [],
    });
    expect(item.createdAt).toBe(1_000_000);
    expect(item.expiresAt).toBe(1_000_000 + HISTORY_TTL_MS);
  });

  it('автоудаляет просроченные записи', async () => {
    let now = 0;
    const clock: HistoryClock = { now: () => now };
    const hs = new HistoryService({ storage: new MemoryStorage(), clock });
    await hs.add(makeItem({ id: 'a', createdAt: 0, expiresAt: HISTORY_TTL_MS }));
    await hs.add(makeItem({ id: 'b', createdAt: 100, expiresAt: HISTORY_TTL_MS + 100 }));

    // Уже прошло 12 часов + ещё 1 минута
    now = HISTORY_TTL_MS + 60_000;
    const { purged } = await hs.purgeExpired();
    expect(purged).toBe(2);
    const remaining = await hs.list();
    expect(remaining).toHaveLength(0);
  });

  it('не удаляет непросроченные записи', async () => {
    let now = 1000;
    const clock: HistoryClock = { now: () => now };
    const hs = new HistoryService({ storage: new MemoryStorage(), clock });
    await hs.add(makeItem({ id: 'a', expiresAt: HISTORY_TTL_MS + 1000 }));
    await hs.purgeExpired();
    const remaining = await hs.list();
    expect(remaining).toHaveLength(1);
  });

  it('удаляет только просроченную часть', async () => {
    let now = 0;
    const clock: HistoryClock = { now: () => now };
    const hs = new HistoryService({ storage: new MemoryStorage(), clock });
    await hs.add(makeItem({ id: 'old', createdAt: 0, expiresAt: 100 }));
    await hs.add(makeItem({ id: 'new', createdAt: 5000, expiresAt: HISTORY_TTL_MS + 5000 }));
    now = 200;
    const { purged } = await hs.purgeExpired();
    expect(purged).toBe(1);
    const remaining = await hs.list();
    expect(remaining.map((i) => i.id)).toEqual(['new']);
  });

  it('вызывает onPurgedByTimer при автоочистке', async () => {
    let now = 0;
    const clock: HistoryClock = { now: () => now };
    const onPurge = vi.fn();
    const hs = new HistoryService({ storage: new MemoryStorage(), clock, onPurgedByTimer: onPurge });
    await hs.add(makeItem({ id: 'a', expiresAt: 10 }));
    now = 20;
    await hs.purgeExpired();
    expect(onPurge).toHaveBeenCalledWith(1, 20);
  });

  it('форматирует время до удаления', () => {
    let now = 0;
    const clock: HistoryClock = { now: () => now };
    const hs = new HistoryService({ storage: new MemoryStorage(), clock });
    const item = makeItem({ expiresAt: 11 * 60 * 60 * 1000 }); // 11 часов
    const label = hs.formatTimeToDelete(item);
    expect(label).toContain('11 ч');

    const item2 = makeItem({ expiresAt: 30 * 60 * 1000 }); // 30 минут
    expect(hs.formatTimeToDelete(item2)).toContain('30 мин');
  });

  it('сортирует записи по убыванию времени', async () => {
    const hs = new HistoryService({ storage: new MemoryStorage(), clock: { now: () => 0 } });
    await hs.add(makeItem({ id: 'a', createdAt: 100 }));
    await hs.add(makeItem({ id: 'b', createdAt: 300 }));
    await hs.add(makeItem({ id: 'c', createdAt: 200 }));
    const list = await hs.list();
    expect(list.map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });

  it('удаляет отдельную запись и очищает всё', async () => {
    const hs = new HistoryService({ storage: new MemoryStorage(), clock: { now: () => 0 } });
    await hs.add(makeItem({ id: 'a' }));
    await hs.add(makeItem({ id: 'b' }));
    await hs.delete('a');
    expect((await hs.list()).map((i) => i.id)).toEqual(['b']);
    await hs.clearHistory();
    expect(await hs.list()).toHaveLength(0);
  });
});
