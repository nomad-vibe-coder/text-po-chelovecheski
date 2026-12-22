/**
 * Корневой компонент: ОДИН рабочий экран (ввод → настройки → результат, история снизу).
 * Адаптивность: три колонки ≥1200px, две колонки 900–1199px,
 * вертикально <900px (планшет/Android), вкладки «Работа/История» на мобильных.
 */
import React, { useEffect, useState } from 'react';
import { useAppStore } from './store/appStore';
import { colors, radius, shadows, typography } from './ui/theme';
import { InputPanel } from './ui/InputPanel';
import { SettingsPanel } from './ui/SettingsPanel';
import { ResultPanel } from './ui/ResultPanel';
import { HistoryPanel } from './ui/HistoryPanel';
import { SettingsModal } from './ui/SettingsModal';
import { ToneManagerModal } from './ui/ToneManagerModal';
import { StatusDot, ToastStack, SettingsIcon, WandIcon, WifiIcon, WifiOffIcon } from './ui/components/ui';

export default function App() {
  const {
    init,
    settings,
    settingsOpen,
    openSettings,
    toggleOnlineMode,
    toasts,
    status,
    activeView,
    setActiveView,
    showToast,
  } = useAppStore();

  const [width, setWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1400));
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(true);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    // Горячие клавиши: Ctrl+Enter — обработать, Esc — отмена, Ctrl+Shift+C — копировать, Ctrl+S — скачать
    const onKey = (e: KeyboardEvent) => {
      const store = useAppStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (store.status !== 'processing') store.runProcessing();
      } else if (e.key === 'Escape') {
        if (store.status === 'processing' || store.status === 'assembling') {
          e.preventDefault();
          store.cancelProcessing();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'C' || e.key === 'c')) {
        e.preventDefault();
        store.copyResult();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (store.resultText) {
          const fmt = store.sourceFileName?.endsWith('.pdf') ? 'pdf' : store.sourceFileName?.endsWith('.docx') ? 'docx' : 'txt';
          store.downloadResult(fmt as 'txt' | 'docx' | 'pdf');
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const isDesktop = width >= 900;
  const isMobile = width < 600;
  const wide = width >= 1200;
  const dark = settings.theme === 'dark';

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  // Предупреждение о передаче данных провайдеру (первая отправка в онлайн-режиме).
  useEffect(() => {
    let shown = false;
    if (settings.mode === 'online' && status === 'processing' && !shown) {
      shown = true;
      showToast('Онлайн-режим: текст отправляется выбранному провайдеру', 'warning');
    }
  }, [settings.mode, status, showToast]);

  const header = (
    <header
      style={{
        height: 56,
        background: colors.surface,
        borderBottom: `1px solid ${colors.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: isMobile ? 8 : 16,
        padding: isMobile ? '0 12px' : '0 20px',
        flexShrink: 0,
        maxWidth: '100%',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: typography.h2.size, minWidth: 0 }}>
        <span
          style={{
            width: 28,
            height: 28,
            flexShrink: 0,
            borderRadius: radius.sm,
            background: colors.primary,
            color: colors.onPrimary,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 15,
          }}
        >
          Т
        </span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Текст по-человечески
        </span>
      </div>
      <span style={{ flex: 1 }} />
      <button
        onClick={toggleOnlineMode}
        aria-label={settings.mode === 'online' ? 'Переключить в офлайн' : 'Переключить в онлайн'}
        style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
        title={settings.mode === 'online' ? 'Нажмите, чтобы переключиться в офлайн' : 'Нажмите, чтобы переключиться в онлайн'}
      >
        {settings.mode === 'online' ? <WifiIcon size={18} color={colors.success} /> : <WifiOffIcon size={18} color={colors.offline} />}
      </button>
      <span style={{ flexShrink: 0 }}>
        <StatusDot online={settings.mode === 'online'} />
      </span>
      <button
        aria-label="Открыть настройки"
        onClick={openSettings}
        style={{
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          color: colors.textSecondary,
          display: 'inline-flex',
          padding: 6,
          flexShrink: 0,
        }}
      >
        <SettingsIcon size={20} />
      </button>
    </header>
  );

  // ---- Мобильная/узкая компоновка (< 900px): вертикально + вкладки Работа/История ----
  const mobileLayout = (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, maxWidth: 520, width: '100%', margin: '0 auto' }}>
      {isMobile && (
        <div style={{ display: 'flex', padding: '8px 12px 0', gap: 4 }}>
          <MobileTab active={activeView === 'work'} onClick={() => setActiveView('work')}>Работа</MobileTab>
          <MobileTab active={activeView === 'history'} onClick={() => setActiveView('history')}>История</MobileTab>
        </div>
      )}
      <div className="t-scroll" style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {activeView === 'work' ? (
          <>
            <InputPanel compact />
            {/* Сворачиваемая панель настроек (мобильные) */}
            <section aria-label="Настройки обработки">
              <button
                onClick={() => setMobileSettingsOpen(!mobileSettingsOpen)}
                aria-expanded={mobileSettingsOpen}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  border: `1px solid ${colors.border}`,
                  background: colors.surface,
                  borderRadius: radius.md,
                  padding: '10px 14px',
                  fontSize: typography.bodyStrong.size,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <span>Настройки</span>
                <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>
                  {mobileSettingsOpen ? 'свернуть' : 'развернуть'}
                </span>
              </button>
              {mobileSettingsOpen && (
                <div style={{ padding: '12px 4px 0' }}>
                  <SettingsPanel mobileCompact />
                </div>
              )}
            </section>
            <ResultPanel />
          </>
        ) : (
          <>
            <HistoryPanel mode="mobile" />
            <ResultPanel />
          </>
        )}
      </div>
      {/* Sticky-кнопка «Обработать» на мобильных */}
      {isMobile && activeView === 'work' && (
        <div
          style={{
            padding: '10px 16px calc(10px + env(safe-area-inset-bottom))',
            background: colors.surface,
            borderTop: `1px solid ${colors.border}`,
            boxShadow: shadows.sm,
            flexShrink: 0,
          }}
        >
          <ProcessingButton />
        </div>
      )}
    </div>
  );

  // ---- Десктопная компоновка (>= 900px): три/две колонки + история снизу ----
  const desktopLayout = (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: '0 16px' }}>
      <div
        style={{
          display: 'flex',
          gap: 16,
          padding: '16px 0 8px',
          flex: 1,
          minHeight: 0,
        }}
      >
        <div style={{ flex: wide ? '34' : '40', minWidth: 0, overflowY: 'auto', paddingRight: 4 }}>
          <InputPanel />
        </div>
        {wide && (
          <div style={{ width: '26%', minWidth: 220, overflowY: 'auto', paddingRight: 4 }}>
            <SettingsPanel />
          </div>
        )}
        <div style={{ flex: wide ? '40' : '60', minWidth: 0, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
          <ResultPanel />
        </div>
      </div>
      <HistoryPanel mode="desktop" />
    </div>
  );

  return (
    <div className="t-app" style={{ height: '100%', background: colors.bg }}>
      {header}
      {!isDesktop ? mobileLayout : (
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          {desktopLayout}
        </div>
      )}
      {/* Плавающая кнопка «Обработать» на планшете (900–1199, настройки внизу) */}
      {isDesktop && !wide && activeView === 'work' && (
        <div style={{ position: 'fixed', bottom: 54, right: 24, zIndex: 40 }}>
          <ProcessingButton compact/>
        </div>
      )}
      <SettingsModal />
      <ToneManagerModal />
      <ToastStack toasts={toasts} />
      {settingsOpen && <div id="t-settings-trigger" />}
    </div>
  );
}

/** Кнопка «Обработать» — общая для sticky-панелей. */
function ProcessingButton({ compact = false }: { compact?: boolean }) {
  const { runProcessing, status } = useAppStore();
  const processing = status === 'processing' || status === 'assembling' || status === 'validating';
  return (
    <button
      onClick={runProcessing}
      disabled={processing}
      style={{
        width: '100%',
        height: compact ? 40 : 48,
        borderRadius: radius.sm,
        background: colors.primary,
        color: colors.onPrimary,
        border: 'none',
        fontSize: typography.bodyStrong.size,
        fontWeight: 600,
        cursor: processing ? 'default' : 'pointer',
        opacity: processing ? 0.5 : 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
      }}
    >
      <WandIcon size={18} color={colors.onPrimary} />
      {processing ? 'Обработка…' : 'Обработать'}
    </button>
  );
}

function MobileTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-selected={active}
      role="tab"
      style={{
        flex: 1,
        padding: '8px 0',
        border: 'none',
        background: 'transparent',
        color: active ? colors.primary : colors.textSecondary,
        fontWeight: active ? 600 : 400,
        fontSize: typography.body.size,
        borderBottom: active ? `2px solid ${colors.primary}` : '2px solid transparent',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}