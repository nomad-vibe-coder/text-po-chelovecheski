/**
 * Колонка «Результат»: вкладки Текст / Пояснения / Правки / Файл,
 * diff «до/после», кнопки Копировать и Скачать.
 */
import { useState } from 'react';
import { useAppStore } from '../store/appStore';
import { colors, radius, space, typography } from './theme';
import { Banner, Button, CopyIcon, DownloadIcon, FileTextIcon, Tabs } from './components/ui';
import { DiffView } from './components/DiffView';
import { resultToExplainedText, changeCategoryLabel } from '../application/pipeline/processor';

export function ResultPanel() {
  const {
    status,
    resultText,
    originalText,
    resultChanges,
    resultNotes,
    resultWarnings,
    unchanged,
    offlineRuleBased,
    error,
    outputView,
    setOutputView,
    copyResult,
    downloadResult,
    copied,
    diffLayout,
    setDiffLayout,
    clearResult,
    runProcessing,
    openSettings,
  } = useAppStore();

  const [showBefore, setShowBefore] = useState<'before' | 'after' | 'side'>('side');

  if (status === 'idle') {
    return (
      <section aria-label="Результат" style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Результат</h2>
        <EmptyResult />
      </section>
    );
  }

  if (status === 'processing' || status === 'assembling' || status === 'validating') {
    return (
      <section aria-label="Результат" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Результат</h2>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: space[12],
            color: colors.textMuted,
          }}
        >
          <FileTextIcon size={40} color={colors.primary} />
          <p style={{ margin: 0, fontSize: typography.body.size }}>
            {status === 'assembling' ? 'Собираем результат…' : 'Обрабатываем текст…'}
          </p>
        </div>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section aria-label="Результат" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Результат</h2>
        <Banner kind="error" title={error?.message ?? 'Ошибка обработки'}>
          {error?.hint && <div>{error.hint}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <Button variant="primary" size="md" onClick={() => runProcessing()} style={{ height: 32, fontSize: 13 }}>
              Повторить
            </Button>
            {(error?.code === 'auth' ||
              error?.code === 'no_provider' ||
              error?.code === 'balance' ||
              error?.code === 'forbidden' ||
              error?.code === 'model_not_found' ||
              error?.code === 'no_local_model') && (
              <Button variant="secondary" size="md" onClick={openSettings} style={{ height: 32, fontSize: 13 }}>
                Открыть настройки
              </Button>
            )}
          </div>
        </Banner>
      </section>
    );
  }

  if (status === 'canceled') {
    return (
      <section aria-label="Результат" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Результат</h2>
        <Banner kind="warning" title="Обработка отменена">
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <Button variant="secondary" size="md" onClick={() => runProcessing()} style={{ height: 32, fontSize: 13 }}>
              Запустить снова
            </Button>
          </div>
        </Banner>
      </section>
    );
  }

  if (!resultText) {
    return (
      <section aria-label="Результат">
        <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Результат</h2>
        <EmptyResult />
      </section>
    );
  }

  const editsLabel = `Правок: ${resultChanges.length}`;

  return (
    <section aria-label="Результат" style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Результат</h2>
        <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>
          {unchanged ? 'Изменений нет' : editsLabel}
          {offlineRuleBased && (
            <span title="Офлайн-корректор по правилам"> · офлайн-корректор</span>
          )}
        </span>
      </div>

      {resultWarnings.length > 0 && (
        <Banner kind="warning" title="Предупреждения">
          {resultWarnings.slice(0, 3).map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </Banner>
      )}

      <Tabs<typeof outputView>
        value={outputView}
        onChange={setOutputView}
        scrollable
        tabs={[
          { value: 'text', label: 'Текст' },
          { value: 'explained', label: 'Пояснения' },
          { value: 'edits', label: 'Правки' },
          { value: 'file', label: 'Файл' },
        ]}
      />

      <div className="t-scroll" style={{ flex: 1, minHeight: 240 }}>
        {outputView === 'text' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <SegmentedMini value={showBefore} onChange={setShowBefore} />
              {showBefore === 'side' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: typography.small.size, color: colors.textSecondary }}>
                  <input
                    type="checkbox"
                    checked={diffLayout === 'side'}
                    onChange={(e) => setDiffLayout(e.target.checked ? 'side' : 'inline')}
                  />
                  Две колонки
                </label>
              )}
            </div>
            {showBefore === 'side' ? (
              <DiffView before={originalText} after={resultText} layout={diffLayout} />
            ) : showBefore === 'before' ? (
              <TextBlock text={originalText} title="Исходный текст" />
            ) : (
              <TextBlock text={resultText} title="Итоговый текст" />
            )}
          </div>
        )}

        {outputView === 'explained' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <TextBlock text={resultToExplainedText({ text: resultText, changes: resultChanges, notes: resultNotes, warnings: resultWarnings, unchanged })} title="Текст с пояснениями" />
          </div>
        )}

        {outputView === 'edits' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {resultChanges.length === 0 ? (
              <div style={{ padding: 16, color: colors.textMuted, fontSize: typography.small.size }}>
                Правок нет.
              </div>
            ) : (
              resultChanges.map((c, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    padding: '10px 14px',
                    background: colors.surface,
                    border: `1px solid ${colors.border}`,
                    borderRadius: radius.md,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: typography.caption.size,
                        fontWeight: 600,
                        color: colors.primary,
                        background: colors.primarySoft,
                        borderRadius: radius.pill,
                        padding: '2px 8px',
                      }}
                    >
                      {changeCategoryLabel(c.category)}
                    </span>
                    <span style={{ fontSize: typography.caption.size, color: colors.textMuted }}>#{i + 1}</span>
                  </div>
                  <div style={{ fontSize: typography.body.size, lineHeight: '1.5' }}>
                    <span style={{ color: colors.diffRemovedText, textDecoration: 'line-through' }}>{c.before}</span>
                    {' → '}
                    <span style={{ color: colors.diffAddedText }}>{c.after}</span>
                  </div>
                  <div style={{ fontSize: typography.small.size, color: colors.textSecondary }}>{c.reason}</div>
                </div>
              ))
            )}
          </div>
        )}

        {outputView === 'file' && <FileExportPanel onDownload={downloadResult} />}
      </div>

      {/* Действия */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button variant="secondary" onClick={copyResult} icon={<CopyIcon size={16} />}>
          {copied ? 'Скопировано' : 'Копировать'}
        </Button>
        <DownloadMenu onPick={downloadResult} />
        <Button variant="ghost" size="md" onClick={clearResult} style={{ height: 36, fontSize: 13 }}>
          Очистить
        </Button>
      </div>
    </section>
  );
}

function EmptyResult() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: space[12],
        color: colors.textMuted,
        border: `1px dashed ${colors.border}`,
        borderRadius: radius.md,
      }}
    >
      <FileTextIcon size={36} color={colors.textMuted} />
      <p style={{ margin: 0, fontWeight: 500 }}>Здесь появится результат</p>
      <span style={{ fontSize: typography.small.size }}>Вставьте текст и нажмите «Обработать»</span>
    </div>
  );
}

function TextBlock({ text, title }: { text: string; title: string }) {
  return (
    <div>
      <div style={{ fontSize: typography.caption.size, fontWeight: 600, color: colors.textMuted, marginBottom: 6 }}>{title}</div>
      <div
        style={{
          background: colors.surface,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.md,
          padding: '12px 16px',
          fontSize: typography.body.size,
          lineHeight: '1.6',
          whiteSpace: 'pre-wrap',
          maxHeight: 480,
          overflow: 'auto',
        }}
      >
        {text}
      </div>
    </div>
  );
}

function SegmentedMini({ value, onChange }: { value: 'before' | 'after' | 'side'; onChange: (v: 'before' | 'after' | 'side') => void }) {
  const options: Array<{ v: typeof value; label: string }> = [
    { v: 'side', label: 'Сравнение' },
    { v: 'before', label: 'До' },
    { v: 'after', label: 'После' },
  ];
  return (
    <div style={{ display: 'flex', gap: 4, background: colors.surface2, borderRadius: radius.sm, padding: 3 }}>
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          style={{
            border: 'none',
            background: o.v === value ? colors.surface : 'transparent',
            color: o.v === value ? colors.primary : colors.textSecondary,
            fontWeight: o.v === value ? 600 : 400,
            fontSize: typography.small.size,
            padding: '4px 10px',
            borderRadius: radius.sm - 1,
            cursor: 'pointer',
            boxShadow: o.v === value ? '0 1px 2px rgba(16,24,40,0.06)' : 'none',
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function DownloadMenu({ onPick }: { onPick: (f: 'txt' | 'docx' | 'pdf') => void }) {
  return (
    <div style={{ position: 'relative' }}>
      <Button
        variant="secondary"
        icon={<DownloadIcon size={16} />}
        onClick={() => {
          const menu = document.getElementById('t-download-menu');
          if (menu) menu.style.display = menu.style.display === 'none' ? 'flex' : 'none';
        }}
      >
        Скачать ▾
      </Button>
      <div
        id="t-download-menu"
        style={{
          display: 'none',
          position: 'absolute',
          top: 44,
          right: 0,
          background: colors.surface,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.md,
          boxShadow: '0 8px 24px rgba(16,24,40,0.12)',
          zIndex: 50,
          flexDirection: 'column',
          padding: 6,
          minWidth: 120,
        }}
      >
        {(['txt', 'docx', 'pdf'] as const).map((f) => (
          <button
            key={f}
            onClick={() => {
              onPick(f);
              const menu = document.getElementById('t-download-menu');
              if (menu) menu.style.display = 'none';
            }}
            style={{
              border: 'none',
              background: 'transparent',
              padding: '8px 12px',
              textAlign: 'left',
              fontSize: typography.body.size,
              color: colors.text,
              cursor: 'pointer',
              borderRadius: radius.sm,
              textTransform: 'uppercase',
            }}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  );
}

function FileExportPanel({ onDownload }: { onDownload: (f: 'txt' | 'docx' | 'pdf') => void }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: '16px 20px',
        background: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: radius.md,
      }}
    >
      <div>
        <div style={{ fontSize: typography.bodyStrong.size, fontWeight: 600, marginBottom: 4 }}>
          Экспорт результата
        </div>
        <div style={{ fontSize: typography.small.size, color: colors.textSecondary }}>
          Выберите формат — файл сохранится локально, без отправки в сеть.
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(['txt', 'docx', 'pdf'] as const).map((f) => (
          <Button key={f} variant="secondary" onClick={() => onDownload(f)} icon={<DownloadIcon size={16} />}>
            {f === 'txt' ? 'TXT' : f === 'docx' ? 'DOCX' : 'PDF'}
          </Button>
        ))}
      </div>
    </div>
  );
}