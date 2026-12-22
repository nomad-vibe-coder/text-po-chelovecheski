/**
 * Шаблоны тона: встроенные (7 штук) и пользовательские (создание,
 * редактирование, удаление, дублирование). Хранятся локально.
 */

import type { ToneTemplate } from '../../domain/models';
import { generateId } from '../history/historyService';

export const BUILTIN_TONES: ToneTemplate[] = [
  {
    id: 'neutral',
    name: 'Нейтральный',
    description: 'Спокойная, ровная подача без яркой окраски.',
    instruction:
      'Пиши нейтрально и сдержанно: без канцелярита, без эмоциональных оценок, простыми понятными предложениями.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'official',
    name: 'Официально-деловой',
    description: 'Деловая переписка, письма, документы.',
    instruction:
      'Используй деловой стиль: уважительные формулировки, точные формулировки, без разговорных слов. Избегай канцелярита («осуществляется», «в целях», «данный») — заменяй на естественные деловые обороты.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'friendly',
    name: 'Дружелюбный',
    description: 'Тёплое, доброжелательное общение.',
    instruction:
      'Пиши доброжелательно и тепло: используй вежливые обороты, мягкие формулировки, обращение на «вы». Не используй фамильярность и сленг.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'casual',
    name: 'Разговорный',
    description: 'Живой разговорный стиль, посты в соцсетях.',
    instruction:
      'Пиши живым разговорным языком: короткие предложения, естественные разговорные обороты, без канцелярита. Допустимы лёгкие разговорные частицы, но без бранных и грубых слов.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'academic',
    name: 'Академический',
    description: 'Рефераты, эссе, научные работы.',
    instruction:
      'Используй академический стиль: точная терминология, логичная структура, безличные конструкции, корректные связки между мыслями. Не упрощай содержание.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'marketing',
    name: 'Маркетинговый',
    description: 'Продающие тексты, посты, анонсы.',
    instruction:
      'Пиши живо и убедительно: яркие формулировки, выгоды для читателя, понятные призывы. Не добавляй ложных фактов и преувеличений, которых нет в исходном тексте.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'technical',
    name: 'Технический',
    description: 'Инструкции, документация, описания.',
    instruction:
      'Пиши ясно и структурно: короткие предложения, последовательные шаги, точная терминология, без двусмысленностей. Сохраняй технические детали и термины.',
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  },
];

export interface ToneTemplateStore {
  list(): Promise<ToneTemplate[]>;
  put(t: ToneTemplate): Promise<void>;
  delete(id: string): Promise<void>;
}

export class ToneTemplateService {
  constructor(private store: ToneTemplateStore) {}

  async list(): Promise<ToneTemplate[]> {
    const stored = await this.store.list();
    const byId = new Map(stored.map((t) => [t.id, t]));
    // Встроенные всегда присутствуют; пользовательские — из хранилища.
    const merged: ToneTemplate[] = [];
    for (const builtin of BUILTIN_TONES) {
      merged.push(byId.get(builtin.id) ?? builtin);
    }
    for (const t of stored) {
      if (t.custom) merged.push(t);
    }
    return merged;
  }

  async get(id: string): Promise<ToneTemplate | undefined> {
    const all = await this.list();
    return all.find((t) => t.id === id);
  }

  /** Создаёт пользовательский шаблон. */
  async create(input: { name: string; description: string; instruction: string }): Promise<ToneTemplate> {
    if (!input.name?.trim()) throw new Error('Название шаблона обязательно');
    if (!input.instruction?.trim()) throw new Error('Инструкция для модели обязательна');
    const now = Date.now();
    const t: ToneTemplate = {
      id: generateId(),
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      instruction: input.instruction.trim(),
      builtin: false,
      custom: true,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.put(t);
    return t;
  }

  /** Обновляет пользовательский шаблон. */
  async update(t: ToneTemplate): Promise<void> {
    if (t.builtin) throw new Error('Встроенные шаблоны нельзя редактировать');
    if (!t.name?.trim() || !t.instruction?.trim()) throw new Error('Заполните название и инструкцию');
    await this.store.put({ ...t, updatedAt: Date.now() });
  }

  /** Создаёт копию шаблона (для встроенных тоже). */
  async duplicate(t: ToneTemplate): Promise<ToneTemplate> {
    const now = Date.now();
    const copy: ToneTemplate = {
      ...t,
      id: generateId(),
      name: `${t.name} (копия)`,
      builtin: false,
      custom: true,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.put(copy);
    return copy;
  }

  async delete(id: string): Promise<void> {
    const all = await this.list();
    const t = all.find((x) => x.id === id);
    if (t?.builtin) throw new Error('Встроенные шаблоны нельзя удалить');
    await this.store.delete(id);
  }
}