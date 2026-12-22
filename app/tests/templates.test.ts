import { describe, expect, it } from 'vitest';
import { ToneTemplateService, BUILTIN_TONES, type ToneTemplateStore } from '../src/application/templates/toneTemplates';
import type { ToneTemplate } from '../domain/models';

class MemoryToneStore implements ToneTemplateStore {
  private map = new Map<string, ToneTemplate>();
  async list() { return [...this.map.values()]; }
  async put(t: ToneTemplate) { this.map.set(t.id, t); }
  async delete(id: string) { this.map.delete(id); }
}

describe('ToneTemplateService', () => {
  it('всегда возвращает 7 встроенных шаблонов', async () => {
    const svc = new ToneTemplateService(new MemoryToneStore());
    const tones = await svc.list();
    expect(tones.length).toBeGreaterThanOrEqual(7);
    expect(BUILTIN_TONES.map((t) => t.id)).toEqual(
      expect.arrayContaining(['neutral', 'official', 'friendly', 'casual', 'academic', 'marketing', 'technical']),
    );
  });

  it('создаёт пользовательский шаблон', async () => {
    const svc = new ToneTemplateService(new MemoryToneStore());
    const created = await svc.create({ name: 'Мой тон', description: 'описание', instruction: 'инструкция' });
    expect(created.custom).toBe(true);
    expect(created.builtin).toBe(false);
    const tones = await svc.list();
    expect(tones.find((t) => t.id === created.id)?.name).toBe('Мой тон');
  });

  it('требует название и инструкцию', async () => {
    const svc = new ToneTemplateService(new MemoryToneStore());
    await expect(svc.create({ name: '', description: '', instruction: 'x' })).rejects.toThrow();
    await expect(svc.create({ name: 'x', description: '', instruction: '' })).rejects.toThrow();
  });

  it('не позволяет удалять и редактировать встроенные', async () => {
    const svc = new ToneTemplateService(new MemoryToneStore());
    await expect(svc.delete('neutral')).rejects.toThrow();
    const neutral = BUILTIN_TONES[0];
    await expect(svc.update({ ...neutral, name: 'Другое' })).rejects.toThrow();
  });

  it('дублирует встроенный шаблон', async () => {
    const svc = new ToneTemplateService(new MemoryToneStore());
    const copy = await svc.duplicate(BUILTIN_TONES[0]);
    expect(copy.custom).toBe(true);
    expect(copy.name).toContain('копия');
    const tones = await svc.list();
    expect(tones.find((t) => t.id === copy.id)).toBeDefined();
  });

  it('обновляет пользовательский шаблон', async () => {
    const svc = new ToneTemplateService(new MemoryToneStore());
    const created = await svc.create({ name: 'Тон', description: '', instruction: 'инстр' });
    await svc.update({ ...created, name: 'Тон 2', instruction: 'инстр 2' });
    const tones = await svc.list();
    const updated = tones.find((t) => t.id === created.id);
    expect(updated?.name).toBe('Тон 2');
    expect(updated?.instruction).toBe('инстр 2');
  });
});
