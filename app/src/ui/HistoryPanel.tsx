/**
 * Панель истории обработок (в пределах рабочего экрана).
 * Список записей, автоудаление через 12 часов, состояния пусто/очищена.
 */
import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { colors, radius, space, typography } from './theme';
import { Button, CheckIcon, ChevronIcon, HistoryIcon, TrashIcon } from './components/ui';
import type { HistoryItem } from '../domain/models';

export function HistoryPanel({ mode = 'desktop' }: { mode?: 'desktop' | 'mobile' }) {
  const {
    history,
    historyService,
    historyExpanded,
    toggleHistory,
    openHistoryItem,
    deleteHistoryItem,
    clearHistory,
    lastPurgedByTimer,
  } = useAppStore();

  const [confirmClear, setConfirmClear] = useState(false);

  // Периодическая очистка по таймеру (каждые 60 с) + при монтировании.
  useEffect(() => {
    const timer = setInterval(() => {
      historyService?.purgeExpired();
    }, 60_000);
    return () => clearInterval(timer);
  }, [historyService]);

  const sorted = useMemo(
    () => [...history].sort((a, b) => b.createdAt - a.createdAt),
    [history],
  );

  const collapsed = mode === 'mobile' ? true : !historyExpanded;

  if (mode === 'mobile') {
    return (
      <section aria-label="История обработок" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <HistoryHeader count={sorted.length} onClear={() => setConfirmClear(true)} />
        <HistoryList
          items={sorted.slice(0, 20)}
          onOpen={openHistoryItem}
          onDelete={deleteHistoryItem}
          timeToDelete={historyService?.formatTimeToDelete.bind(historyService) ?? (() => '')}
        />
        {confirmClear && (
          <ConfirmClear
            onCancel={() => setConfirmClear(false)}
            onConfirm={async () => {
              await clearHistory();
              setConfirmClear(false);
            }}
          />
        )}
      </section>
    );
  }

  return (
    <section aria-label="История обработок" style={{ borderTop: `1px solid ${colors.border}`, background: colors.surface }}>
      {!collapsed && (
        <div style={{ padding: '8px 16px 12px' }}>
          <HistoryList
            items={sorted.slice(0, 20)}
            onOpen={openHistoryItem}
            onDelete={deleteHistoryItem}
            timeToDelete={historyService?.formatTimeToDelete.bind(historyService) ?? (() => '')}
          />
        </div>
      )}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 16px',
          cursor: 'pointer',
          minHeight: 40,
        }}
        onClick={toggleHistory}
        role="button"
        aria-expanded={!collapsed}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleHistory();
          }
        }}
      >
        <HistoryIcon size={18} color={colors.textSecondary} />
        <span style={{ fontWeight: 500, fontSize: typography.body.size }}>История обработок</span>
        <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>(автоудаление через 12 ч)</span>
        {sorted.length > 0 && (
          <span
            style={{
              background: colors.primarySoft,
              color: colors.primary,
              borderRadius: radius.pill,
              padding: '1px 8px',
              fontSize: typography.caption.size,
              fontWeight: 600,
            }}
          >
            {sorted.length}
          </span>
        )}
        <span style={{ flex: 1 }} />
        {!collapsed && (
          <Button
            variant="ghost"
            size="md"
            style={{ height: 28, fontSize: 12, color: colors.error }}
            onClick={(e) => {
              e.stopPropagation();
              setConfirmClear(true);
            }}
          >
            Очистить историю
          </Button>
        )}
        <ChevronIcon size={18} color={colors.textSecondary} open={!collapsed} />
      </div>

      {confirmClear && (
        <div style={{ padding: '0 16px 12px' }}>
          <ConfirmClear
            onCancel={() => setConfirmClear(false)}
            onConfirm={async () => {
              await clearHistory();
              setConfirmClear(false);
            }}
          />
        </div>
      )}

      {lastPurgedByTimer && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 16px',
            fontSize: typography.small.size,
            color: colors.success,
          }}
        >
          <CheckIcon size={14} color={colors.success} />
          История очищена по таймеру: {new Date(lastPurgedByTimer.at).toLocaleString('ru-RU')}
        </div>
      )}
    </section>
  );
}

function HistoryHeader({ count, onClear }: { count: number; onClear: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <HistoryIcon size={18} color={colors.textSecondary} />
      <span style={{ fontWeight: 600, fontSize: typography.h2.size }}>История</span>
      {count > 0 && (
        <Button variant="ghost" size="md" style={{ height: 26, fontSize: 12, color: colors.error, marginLeft: 'auto' }} onClick={onClear}>
          Очистить
        </Button>
      )}
    </div>
  );
}

function HistoryList({
  items,
  onOpen,
  onDelete,
  timeToDelete,
}: {
  items: HistoryItem[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  timeToDelete: (item: HistoryItem) => string;
}) {
  if (items.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          padding: space[6],
          color: colors.textMuted,
        }}
      >
        <HistoryIcon size={28} color={colors.textMuted} />
        <span style={{ fontWeight: 500 }}>История пуста</span>
        <span style={{ fontSize: typography.small.size, textAlign: 'center' }}>
          Здесь появятся обработанные тексты. Они удаляются через 12 часов.
        </span>
      </div>
    );
  }

  return (
    <div className="t-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240 }}>
      {items.map((item) => (
        <HistoryCard
          key={item.id}
          item={item}
          onOpen={() => onOpen(item.id)}
          onDelete={() => onDelete(item.id)}
          timeToDelete={timeToDelete(item)}
        />
      ))}
    </div>
  );
}

function HistoryCard({
  item,
  onOpen,
  onDelete,
  timeToDelete,
}: {
  item: HistoryItem;
  onOpen: () => void;
  onDelete: () => void;
  timeToDelete: string;
}) {
  const preview = item.originalText.replace(/\s+/g, ' ').trim().slice(0, 140);
  const statusLabel =
    item.status === 'ready' ? 'Готово' : item.status === 'error' ? 'Ошибка' : 'Отменено';
  const statusColor =
    item.status === 'ready' ? colors.success : item.status === 'error' ? colors.error : colors.offline;

  return (
    <div
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen();
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '8px 12px',
        background: colors.surface2,
        borderRadius: radius.sm,
        cursor: 'pointer',
        border: `1px solid transparent`,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = colors.border)}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'transparent')}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: typography.small.size, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {preview || '(пусто)'}
        </div>
        <div style={{ display: 'flex', gap: 8, fontSize: typography.caption.size, color: colors.textMuted, flexWrap: 'wrap' }}>
          <span>{new Date(item.createdAt).toLocaleString('ru-RU')}</span>
          <span>· {item.mode === 'fix_errors' ? 'Исправить' : 'Переписать'}</span>
          {item.toneName && <span>· {item.toneName}</span>}
          <span style={{ color: statusColor }}>· {statusLabel}</span>
          <span>· {timeToDelete}</span>
        </div>
      </div>
      <Button
        variant="ghost"
        size="md"
        aria-label="Удалить запись"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        style={{ height: 28, padding: '0 6px' }}
      >
        <TrashIcon size={14} color={colors.textMuted} />
      </Button>
    </div>
  );
}

export function ConfirmClear({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        background: colors.warningSoft,
        borderRadius: radius.md,
        fontSize: typography.small.size,
      }}
    >
      <span style={{ color: colors.warning }}>Удалить все записи истории?</span>
      <span style={{ flex: 1 }} />
      <Button variant="secondary" size="md" style={{ height: 28, fontSize: 12 }} onClick={onCancel}>
        Отмена
      </Button>
      <Button variant="danger" size="md" style={{ height: 28, fontSize: 12 }} onClick={onConfirm}>
        Удалить
      </Button>
    </div>
  );
}