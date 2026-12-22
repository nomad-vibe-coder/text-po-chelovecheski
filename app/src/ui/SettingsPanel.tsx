/**
 * Колонка «Настройки»: режим, тон, аудитория, цель, вид вывода,
 * онлайн/офлайн и кнопка «Обработать».
 */
import { useAppStore } from '../store/appStore';
import { colors, radius, typography } from './theme';
import { Button, InputField, ProgressBar, Segmented, WandIcon } from './components/ui';

export function SettingsPanel({ mobileCompact = false }: { mobileCompact?: boolean }) {
  const {
    mode,
    setMode,
    toneId,
    setToneId,
    audience,
    setAudience,
    purpose,
    setPurpose,
    outputView,
    setOutputView,
    settings,
    toggleOnlineMode,
    openToneManager,
    tones,
    runProcessing,
    status,
    progressPart,
    progressTotal,
    progressMessage,
    cancelProcessing,
  } = useAppStore();

  const processing = status === 'processing' || status === 'assembling' || status === 'validating';
  const offline = settings.mode === 'offline';

  return (
    <section aria-label="Настройки обработки" style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      <h2 style={{ fontSize: typography.h1.size, fontWeight: 650, margin: 0 }}>Настройки</h2>

      {/* Режим */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Режим</span>
        <Segmented<typeof mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'fix_errors', label: 'Только исправить ошибки' },
            { value: 'rewrite', label: 'Переписать' },
          ]}
        />
        <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>
          {mode === 'fix_errors'
            ? 'Исправим орфографию и пунктуацию, не меняя стиль'
            : 'Перепишем текст под тон, аудиторию и цель'}
        </span>
      </div>

      {/* Тон */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Тон</span>
          <button
            onClick={openToneManager}
            style={{
              border: 'none',
              background: 'transparent',
              color: colors.primary,
              cursor: 'pointer',
              fontSize: typography.small.size,
              padding: 0,
            }}
          >
            Шаблоны тона: управлять
          </button>
        </div>
        <select
          value={toneId}
          onChange={(e) => setToneId(e.target.value)}
          aria-label="Выбор тона"
          style={{
            height: 40,
            padding: '0 12px',
            background: colors.surface,
            border: `1px solid ${colors.border}`,
            borderRadius: radius.sm,
            fontSize: typography.body.size,
            color: colors.text,
            fontFamily: 'inherit',
          }}
        >
          {tones.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.custom ? ' (Мой)' : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Аудитория и цель */}
      <InputField
        label="Аудитория"
        value={audience}
        onChange={(e) => setAudience(e.target.value)}
        placeholder="Например: коллеги, клиенты, студенты"
        hint={mode === 'rewrite' ? 'Обязательно для режима «Переписать»' : undefined}
      />
      <InputField
        label="Цель текста"
        value={purpose}
        onChange={(e) => setPurpose(e.target.value)}
        placeholder="Например: объяснить, убедить, проинформировать"
        hint={mode === 'rewrite' ? 'Обязательно для режима «Переписать»' : undefined}
      />

      {/* Вид вывода */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Вид вывода</span>
        <Segmented<typeof outputView>
          value={outputView}
          onChange={setOutputView}
          options={[
            { value: 'text', label: 'Текст' },
            { value: 'explained', label: 'Пояснения' },
            { value: 'edits', label: 'Правки' },
            { value: 'file', label: 'Файл' },
          ]}
          size={mobileCompact ? 'md' : 'md'}
        />
      </div>

      {/* Онлайн/офлайн */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>Режим работы</span>
        <Segmented<'online' | 'offline'>
          value={settings.mode}
          onChange={toggleOnlineMode}
          options={[
            { value: 'online', label: 'Онлайн' },
            { value: 'offline', label: 'Офлайн' },
          ]}
        />
        <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>
          {offline
            ? 'Офлайн: текст не покидает устройство'
            : 'Онлайн: текст отправляется выбранному провайдеру'}
        </span>
      </div>

      {/* Кнопка Обработать */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
        {processing ? (
          <ProgressBar
            value={progressTotal > 0 ? (progressPart - 1 + 0.5) / progressTotal : undefined}
            label={
              progressMessage ||
              (progressTotal > 1 ? `Обработка части ${progressPart} из ${progressTotal}…` : 'Обрабатываем текст…')
            }
            onCancel={cancelProcessing}
          />
        ) : (
          <Button
            size="lg"
            onClick={runProcessing}
            disabled={processing}
            icon={<WandIcon size={18} />}
            style={{ width: '100%' }}
          >
            Обработать
          </Button>
        )}
        {!offline && !settings.providerConfigured && (
          <span style={{ fontSize: typography.small.size, color: colors.warning }}>
            Провайдер не настроен — откройте настройки ⚙, вставьте API-ключ ProxyAPI и нажмите «Сохранить ключ».
          </span>
        )}
      </div>
    </section>
  );
}