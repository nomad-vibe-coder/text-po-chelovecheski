/**
 * Колонка «Ввод» (десктоп) / секция ввода (мобильные).
 * Поле текста, загрузка файла, защита терминов.
 */
import React, { useCallback, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { colors, radius, typography } from './theme';
import { Banner, Button, ShieldChip, TextArea, UploadIcon, FileTextIcon } from './components/ui';
import { importFile } from '../application/import/importer';

export function InputPanel({ compact = false }: { compact?: boolean }) {
  const {
    inputText,
    setInputText,
    sourceFileName,
    setSourceFileName,
    setFileLoading,
    fileError,
    setFileError,
    termInput,
    setTermInput,
    protectedTerms,
    addProtectedTerm,
    removeProtectedTerm,
    showToast,
    setInputText: _setInput,
  } = useAppStore();

  const [dragging, setDragging] = useState(false);
  const [fileProgress, setFileProgress] = useState<string | null>(null);

  const handleFile = useCallback(
    async (file: { name: string; data: Uint8Array }) => {
      setFileLoading(true);
      setFileError(null);
      setFileProgress(`Читаем «${file.name}»…`);
      try {
        const imported = await importFile(file.name, file.data);
        setInputText(imported.text);
        setSourceFileName(file.name);
        showToast(`Файл «${file.name}» загружен (${(imported.size / 1024).toFixed(0)} КБ)`, 'success');
      } catch (e) {
        setFileError((e as Error).message);
        setSourceFileName(null);
      } finally {
        setFileLoading(false);
        setFileProgress(null);
      }
    },
    [setInputText, setSourceFileName, setFileLoading, setFileError, showToast],
  );

  const onPickFile = useCallback(async () => {
    const { pickFile } = await import('../infrastructure/platform/bridge');
    const file = await pickFile();
    if (file) await handleFile(file);
  }, [handleFile]);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files?.[0];
      if (!f) return;
      f.arrayBuffer().then((buf) => handleFile({ name: f.name, data: new Uint8Array(buf) }));
    },
    [handleFile],
  );

  const wordCount = inputText.trim() ? inputText.trim().split(/\s+/).length : 0;

  return (
    <section
      aria-label="Ввод текста"
      style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}
    >
      <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Текст</h2>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        style={{
          border: dragging ? `2px dashed ${colors.primary}` : 'none',
          borderRadius: radius.md,
          background: dragging ? colors.primarySoft : 'transparent',
        }}
      >
        <TextArea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Вставьте текст или загрузите файл TXT, DOCX, PDF…"
          aria-label="Текст для обработки"
          style={{
            minHeight: compact ? 140 : 240,
            background: dragging ? 'transparent' : colors.surface,
            border: dragging ? 'transparent' : `1px solid ${colors.border}`,
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Button variant="secondary" onClick={onPickFile} icon={<UploadIcon size={18} />}>
          Загрузить файл
        </Button>
        <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>
          Символов: {inputText.length} · Слов: {wordCount}
        </span>
      </div>

      {sourceFileName && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: colors.surface2,
            borderRadius: radius.sm,
            padding: '8px 12px',
            fontSize: typography.small.size,
            color: colors.textSecondary,
          }}
        >
          <FileTextIcon size={16} color={colors.primary} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {sourceFileName}
          </span>
          <Button variant="ghost" size="md" style={{ height: 24, padding: '0 6px' }} onClick={() => { setSourceFileName(null); setFileError(null); }} aria-label="Убрать файл">
            ×
          </Button>
        </div>
      )}

      {fileProgress && <div style={{ fontSize: typography.small.size, color: colors.textMuted }}>{fileProgress}</div>}
      {fileError && (
        <Banner kind="error" title="Не удалось прочитать файл">
          {fileError}
          <div style={{ marginTop: 4 }}>
            <Button variant="secondary" size="md" onClick={onPickFile} style={{ height: 28, fontSize: 12 }}>
              Выбрать другой файл
            </Button>
          </div>
        </Banner>
      )}

      {/* Защита терминов */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
          Защитить от изменений
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={termInput}
            onChange={(e) => setTermInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addProtectedTerm(termInput);
              }
            }}
            placeholder="Термин или имя"
            aria-label="Добавить защищённый термин"
            style={{
              flex: 1,
              height: 40,
              padding: '0 12px',
              background: colors.surface,
              border: `1px solid ${colors.border}`,
              borderRadius: radius.sm,
              fontSize: typography.body.size,
              fontFamily: 'inherit',
            }}
          />
          <Button variant="secondary" onClick={() => addProtectedTerm(termInput)}>
            Добавить
          </Button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {protectedTerms.length === 0 ? (
            <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>
              Помеченные слова и имена останутся без изменений
            </span>
          ) : (
            protectedTerms.map((t) => (
              <ShieldChip key={t.id} label={t.value} onRemove={() => removeProtectedTerm(t.id)} />
            ))
          )}
        </div>
      </div>
    </section>
  );
}