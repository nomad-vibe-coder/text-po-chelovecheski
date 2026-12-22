/**
 * Модальное окно «Шаблоны тона»: список встроенных и пользовательских
 * шаблонов, создание/редактирование/дублирование/удаление.
 */
import React, { useState } from 'react';
import { useAppStore } from '../store/appStore';
import { colors, radius, typography } from './theme';
import { Button, Modal } from './components/ui';

export function ToneManagerModal() {
  const {
    toneManagerOpen,
    closeToneManager,
    tones,
    setTempTone,
    tempTone,
    saveTempTone,
    deleteTone,
    duplicateTone,
  } = useAppStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  if (!toneManagerOpen) return null;

  const startEdit = (id: string | null, name = '', description = '', instruction = '') => {
    setEditingId(id);
    setTempTone({ id, name, description, instruction });
  };

  return (
    <Modal
      title="Шаблоны тона"
      onClose={closeToneManager}
      width={640}
      footer={
        <>
          <Button variant="secondary" onClick={closeToneManager}>
            Готово
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Button
          variant="secondary"
          onClick={() => startEdit(null, 'Новый шаблон', '', 'Инструкция для модели…')}
          style={{ alignSelf: 'flex-start' }}
        >
          + Создать свой шаблон
        </Button>

        {/* Редактор */}
        {editingId !== undefined && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              padding: 14,
              background: colors.surface2,
              borderRadius: radius.md,
            }}
          >
            <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>
              {editingId ? 'Редактирование' : 'Новый шаблон'}
            </span>
            <input
              value={tempTone.name}
              onChange={(e) => setTempTone({ name: e.target.value })}
              placeholder="Название"
              style={inputStyle}
            />
            <input
              value={tempTone.description}
              onChange={(e) => setTempTone({ description: e.target.value })}
              placeholder="Описание (для подсказки)"
              style={inputStyle}
            />
            <textarea
              value={tempTone.instruction}
              onChange={(e) => setTempTone({ instruction: e.target.value })}
              placeholder="Инструкция для модели"
              rows={4}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="primary" onClick={async () => { await saveTempTone(); setEditingId(null); }}>
                Сохранить
              </Button>
              <Button variant="ghost" onClick={() => setEditingId(null)}>
                Отмена
              </Button>
            </div>
          </div>
        )}

        {/* Список */}
        <div className="t-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340 }}>
          {tones.map((t) => (
            <div
              key={t.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 14px',
                background: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radius.md,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 600, fontSize: typography.body.size }}>{t.name}</span>
                  {t.custom && (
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
                      Мой
                    </span>
                  )}
                </div>
                <div style={{ fontSize: typography.small.size, color: colors.textSecondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.description || 'Без описания'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <Button variant="ghost" size="md" style={{ height: 28, fontSize: 12 }} onClick={() => startEdit(t.id, t.name, t.description, t.instruction)}>
                  Изменить
                </Button>
                {t.custom && (
                  <Button
                    variant="ghost"
                    size="md"
                    style={{ height: 28, fontSize: 12, color: colors.error }}
                    onClick={() => setConfirmDelete(t.id)}
                  >
                    Удалить
                  </Button>
                )}
                <Button variant="ghost" size="md" style={{ height: 28, fontSize: 12 }} onClick={() => duplicateTone(t.id)}>
                  Дублировать
                </Button>
              </div>
            </div>
          ))}
        </div>

        {confirmDelete && (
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
            Удалить шаблон «{tones.find((t) => t.id === confirmDelete)?.name}»?
            <span style={{ flex: 1 }} />
            <Button variant="secondary" size="md" style={{ height: 28, fontSize: 12 }} onClick={() => setConfirmDelete(null)}>
              Отмена
            </Button>
            <Button
              variant="danger"
              size="md"
              style={{ height: 28, fontSize: 12 }}
              onClick={async () => {
                await deleteTone(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              Удалить
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

const inputStyle: React.CSSProperties = {
  height: 40,
  padding: '0 12px',
  background: colors.surface,
  border: `1px solid ${colors.border}`,
  borderRadius: radius.sm,
  fontSize: typography.body.size,
  fontFamily: 'inherit',
  color: colors.text,
};