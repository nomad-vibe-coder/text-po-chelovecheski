/**
 * Diff-вид «до/после»: две колонки на десктопе, inline на узких экранах.
 * Подсветка пословная; пробелы и переносы не подсвечиваются.
 */
import React, { useMemo } from 'react';
import { buildDiff, countChanges, splitDiffByLines, type DiffToken } from '../../application/pipeline/diff';
import { colors, radius, space, typography } from '../theme';
import { CheckIcon } from './ui';

export type DiffLayout = 'side' | 'inline';

interface DiffViewProps {
  before: string;
  after: string;
  layout: DiffLayout;
  /** Ограничение рендера (виртуализация): максимум строк в одном проходе. */
  maxLines?: number;
  /** Поименование заголовков колонок. */
  labels?: { before?: string; after?: string };
}

export function DiffView({ before, after, layout, maxLines = 500, labels }: DiffViewProps) {
  const { tokens, removed, added, total } = useMemo(() => {
    const t = buildDiff(before, after);
    return { tokens: t, ...countChanges(t) };
  }, [before, after]);

  const lines = useMemo(() => splitDiffByLines(tokens), [tokens]);

  if (total === 0) {
    // Пробелы и переносы не являются токенами diff, поэтому пробельные правки
    // дают total = 0. Показываем их явно, если тексты различаются.
    if (before !== after) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '12px 16px',
              background: colors.primarySoft,
              borderRadius: radius.md,
              color: colors.primary,
              fontWeight: 500,
              fontSize: typography.small.size,
            }}
          >
            <CheckIcon size={18} color={colors.primary} />
            Исправлены пробелы и знаки препинания — слова не изменялись
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 45%', minWidth: 240 }}>
              <div style={{ fontSize: typography.caption.size, fontWeight: 600, textTransform: 'uppercase', color: colors.textMuted, padding: '4px 8px', marginBottom: 8 }}>
                {labels?.before ?? 'До'}
              </div>
              <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: radius.md, padding: '12px 16px', fontSize: typography.body.size, lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                {before}
              </div>
            </div>
            <div style={{ flex: '1 1 45%', minWidth: 240 }}>
              <div style={{ fontSize: typography.caption.size, fontWeight: 600, textTransform: 'uppercase', color: colors.textMuted, padding: '4px 8px', marginBottom: 8 }}>
                {labels?.after ?? 'После'}
              </div>
              <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: radius.md, padding: '12px 16px', fontSize: typography.body.size, lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                {after}
              </div>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '16px 20px',
          background: colors.successSoft,
          borderRadius: radius.md,
          color: colors.success,
          fontWeight: 500,
        }}
      >
        <CheckIcon size={18} color={colors.success} />
        Текст не изменён
      </div>
    );
  }

  const visible = lines.slice(0, maxLines);
  const truncated = lines.length > maxLines;
  const inlineMode = layout === 'inline';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 16, fontSize: typography.small.size, color: colors.textSecondary }}>
        <span>Удалено: <b style={{ color: colors.diffRemovedText }}>{removed}</b></span>
        <span>Добавлено: <b style={{ color: colors.diffAddedText }}>{added}</b></span>
        <span>Изменений: <b>{total}</b></span>
      </div>

      {inlineMode ? (
        <InlineDiff lines={visible} />
      ) : (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <DiffColumn title={labels?.before ?? 'До'} tokens={filterTokens(visible, 'before')} tone="removed" />
          <DiffColumn title={labels?.after ?? 'После'} tokens={filterTokens(visible, 'after')} tone="added" />
        </div>
      )}

      {truncated && (
        <div style={{ fontSize: typography.small.size, color: colors.textMuted, padding: 8 }}>
          Показаны первые {maxLines} строк из {lines.length}. Для полного просмотра используйте вкладку «Текст».
        </div>
      )}
    </div>
  );
}

/** Inline-режим: единый поток с зачёркиванием удалённого и подсветкой добавленного. */
function InlineDiff({ lines }: { lines: DiffToken[][] }) {
  return (
    <div
      style={{
        background: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: radius.md,
        padding: '12px 16px',
        fontSize: typography.body.size,
        lineHeight: '1.6',
        maxHeight: 480,
        overflow: 'auto',
      }}
    >
      {lines.map((lineTokens, li) => (
        <div key={li} style={{ marginBottom: 2 }}>
          {renderLine(lineTokens)}
        </div>
      ))}
    </div>
  );
}

function renderLine(tokens: DiffToken[]): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  tokens.forEach((tok, i) => {
    const text = tok.text;
    if (text.length === 0) return;
    let style: React.CSSProperties = {};
    let decoration: 'line-through' | 'underline' | undefined;
    if (tok.tag === 'removed') {
      style = {
        background: colors.diffRemovedBg,
        color: colors.diffRemovedText,
        borderRadius: 3,
        padding: '0 1px',
      };
      decoration = 'line-through';
    } else if (tok.tag === 'added') {
      style = {
        background: colors.diffAddedBg,
        color: colors.diffAddedText,
        borderRadius: 3,
        padding: '0 1px',
      };
      decoration = 'underline';
    }
    const segment = (
      <span
        key={i}
        style={{
          ...style,
          textDecoration: decoration,
          textDecorationThickness: '1px',
        }}
      >
        {tok.spaceBefore && i === 0 ? ' ' : ''}
        {text}
      </span>
    );
    if (tok.spaceBefore && i > 0) out.push(' ');
    out.push(segment);
  });
  return out;
}

/** Колонка «До» или «После» для side-by-side. */
function DiffColumn({
  title,
  tokens,
  tone,
}: {
  title: string;
  tokens: DiffToken[][];
  tone: 'removed' | 'added';
}) {
  return (
    <div style={{ flex: '1 1 45%', minWidth: 240 }}>
      <div
        style={{
          fontSize: typography.caption.size,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: colors.textMuted,
          padding: '4px 8px',
          borderBottom: `2px solid ${tone === 'removed' ? colors.diffRemovedBg : colors.diffAddedBg}`,
          marginBottom: 8,
        }}
      >
        {title}
      </div>
      <div
        style={{
          background: colors.surface,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.md,
          padding: '12px 16px',
          fontSize: typography.body.size,
          lineHeight: '1.6',
          maxHeight: 480,
          overflow: 'auto',
        }}
      >
        {tokens.map((lineTokens, li) => (
          <div key={li} style={{ marginBottom: 2 }}>
            {renderColumnLine(lineTokens, tone)}
          </div>
        ))}
      </div>
    </div>
  );
}

function renderColumnLine(tokens: DiffToken[], tone: 'removed' | 'added'): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  tokens.forEach((tok, i) => {
    if (tok.text.length === 0) return;
    let style: React.CSSProperties = {};
    if (tone === 'removed' && tok.tag === 'removed') {
      style = { background: colors.diffRemovedBg, color: colors.diffRemovedText, borderRadius: 3, padding: '0 1px' };
    } else if (tone === 'added' && tok.tag === 'added') {
      style = { background: colors.diffAddedBg, color: colors.diffAddedText, borderRadius: 3, padding: '0 1px' };
    } else if (tok.tag === 'equal') {
      style = {};
    } else {
      // В колонке «До» добавленные не показываем и наоборот — но показываем серым, для контекста
      style = { opacity: 0.35 };
    }
    if (tok.spaceBefore && i > 0) out.push(' ');
    out.push(
      <span key={i} style={style}>
        {tok.text}
      </span>,
    );
  });
  return out;
}

/** Фильтрует строки для колонки: для «До» берём equal+removed, для «После» equal+added. */
function filterTokens(lines: DiffToken[][], side: 'before' | 'after'): DiffToken[][] {
  return lines.map((line) =>
    line.filter((t) => {
      if (side === 'before') return t.tag === 'equal' || t.tag === 'removed';
      return t.tag === 'equal' || t.tag === 'added';
    }),
  );
}

/** Пустое состояние diff — когда нет правок. */
export function DiffEmpty({ onSwitchToText }: { onSwitchToText?: () => void }) {
  return (
    <div style={{ padding: space[6], textAlign: 'center', color: colors.textMuted }}>
      <CheckIcon size={28} color={colors.success} />
      <p style={{ margin: '8px 0 0', fontWeight: 500, color: colors.success }}>Текст не изменён</p>
      {onSwitchToText && (
        <button
          onClick={onSwitchToText}
          style={{ marginTop: 8, border: 'none', background: 'transparent', color: colors.primary, cursor: 'pointer', fontSize: typography.small.size }}
        >
          Показать текст
        </button>
      )}
    </div>
  );
}