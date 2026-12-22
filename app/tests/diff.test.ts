import { describe, expect, it } from 'vitest';
import { buildDiff, countChanges, diffToText, lcsTags, tokenize } from '../src/application/pipeline/diff';

describe('tokenize', () => {
  it('разбивает на слова и знаки препинания', () => {
    const { tokens, spaces } = tokenize('Привет, мир!');
    expect(tokens).toEqual(['Привет', ',', 'мир', '!']);
    expect(spaces).toEqual([false, false, true, false]);
  });

  it('нормализует переводы строк', () => {
    const { tokens } = tokenize('a\r\nb');
    expect(tokens).toEqual(['a', 'b']);
  });

  it('не выделяет пробелы как токены', () => {
    const { tokens } = tokenize('один  два    три');
    expect(tokens).toEqual(['один', 'два', 'три']);
  });
});

describe('lcsTags', () => {
  it('возвращает все equal для одинаковых строк', () => {
    const tags = lcsTags(['a', 'b'], ['a', 'b']);
    expect(tags).toEqual(['equal', 'equal']);
  });

  it('помечает вставленные и удалённые', () => {
    const tags = lcsTags(['a', 'b', 'c'], ['a', 'x', 'c']);
    expect(tags).toContain('equal');
    expect(tags).toContain('removed');
    expect(tags).toContain('added');
  });

  it('обрабатывает пустые массивы', () => {
    expect(lcsTags([], ['a'])).toEqual(['added']);
    expect(lcsTags(['a'], [])).toEqual(['removed']);
  });
});

describe('buildDiff', () => {
  it('одинаковые тексты дают ноль изменений', () => {
    const tokens = buildDiff('один два три', 'один два три');
    expect(countChanges(tokens).total).toBe(0);
    expect(tokens.every((t) => t.tag === 'equal')).toBe(true);
  });

  it('находит замену слова', () => {
    const tokens = buildDiff('Привет, Иван!', 'Привет, Пётр!');
    const { removed, added } = countChanges(tokens);
    expect(removed).toBeGreaterThan(0);
    expect(added).toBeGreaterThan(0);
  });

  it('находит добавление и удаление', () => {
    const tokens = buildDiff('один два', 'один один два три');
    const { total } = countChanges(tokens);
    expect(total).toBeGreaterThan(0);
  });

  it('diffToText восстанавливает текст после', () => {
    const tokens = buildDiff('исходный текст', 'исходный исправленный текст');
    const text = diffToText(tokens.filter((t) => t.tag !== 'removed'));
    expect(text).toBe('исходный исправленный текст');
  });

  it('работает с русским текстом и длинными строками', () => {
    const before = 'Данное письмо направляется в целях информирования о проведении работ по реконструкции объекта.';
    const after = 'Письмо направляем, чтобы сообщить о работах по реконструкции объекта.';
    const tokens = buildDiff(before, after);
    const { removed, added } = countChanges(tokens);
    expect(removed).toBeGreaterThan(0);
    expect(added).toBeGreaterThan(0);
  });
});
