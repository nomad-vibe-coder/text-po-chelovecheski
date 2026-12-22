/**
 * Переиспользуемые UI-компоненты по design.md (раздел 4).
 * React-компоненты без внешних зависимостей UI.
 */
import React, { useEffect } from 'react';
import { colors, radius, space, shadows, motion, typography } from '../theme';

/* ---------- Кнопка ---------- */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const height = size === 'lg' ? 48 : 40;
  const base: React.CSSProperties = {
    height,
    padding: `0 ${space[4]}px`,
    borderRadius: radius.sm,
    fontSize: typography.body.size,
    fontWeight: 600,
    cursor: disabled || loading ? 'default' : 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    border: '1px solid transparent',
    transition: motion.fast,
    opacity: disabled ? 0.5 : 1,
    ...style,
  };

  const variants: Record<ButtonVariant, React.CSSProperties> = {
    primary: {
      background: colors.primary,
      color: colors.onPrimary,
    },
    secondary: {
      background: colors.surface,
      color: colors.text,
      borderColor: colors.border,
    },
    ghost: {
      background: 'transparent',
      color: colors.textSecondary,
    },
    danger: {
      background: colors.errorSoft,
      color: colors.error,
    },
  };

  return (
    <button
      {...rest}
      disabled={disabled || loading}
      style={{ ...base, ...variants[variant] }}
      onMouseEnter={(e) => {
        if (variant === 'primary' && !disabled) e.currentTarget.style.background = colors.primaryHover;
        if (variant === 'secondary' && !disabled) e.currentTarget.style.borderColor = colors.borderStrong;
      }}
      onMouseLeave={(e) => {
        if (variant === 'primary') e.currentTarget.style.background = colors.primary;
        if (variant === 'secondary' && !disabled) e.currentTarget.style.borderColor = colors.border;
      }}
      onMouseDown={(e) => {
        if (variant === 'primary' && !disabled) e.currentTarget.style.background = colors.primaryPressed;
      }}
    >
      {loading ? <Spinner size={16} color={variant === 'primary' ? colors.onPrimary : colors.textSecondary} /> : icon}
      {children}
    </button>
  );
}

export function Spinner({ size = 16, color = colors.textSecondary }: { size?: number; color?: string }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        border: `2px solid ${color}33`,
        borderTopColor: color,
        borderRadius: '50%',
        animation: 't-spin 0.8s linear infinite',
      }}
    />
  );
}

/* ---------- Поле ввода ---------- */

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export function TextArea({ error, style, ...rest }: TextAreaProps) {
  return (
    <textarea
      {...rest}
      style={{
        width: '100%',
        minHeight: 200,
        padding: '12px 16px',
        background: colors.surface,
        border: `1px solid ${error ? colors.error : colors.border}`,
        borderRadius: radius.sm,
        fontSize: typography.body.size,
        lineHeight: '1.5',
        color: colors.text,
        resize: 'vertical',
        fontFamily: 'inherit',
        transition: motion.fast,
        ...style,
      }}
    />
  );
}

/* ---------- Однострочное поле ---------- */

export function InputField({
  label,
  hint,
  error,
  style,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: boolean; style?: React.CSSProperties }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
      {label && <span style={{ fontSize: typography.bodyStrong.size, fontWeight: 600 }}>{label}</span>}
      <input
        {...rest}
        style={{
          height: 40,
          padding: '0 12px',
          background: colors.surface,
          border: `1px solid ${error ? colors.error : colors.border}`,
          borderRadius: radius.sm,
          fontSize: typography.body.size,
          color: colors.text,
          fontFamily: 'inherit',
          transition: motion.fast,
        }}
      />
      {hint && <span style={{ fontSize: typography.small.size, color: colors.textMuted }}>{hint}</span>}
    </label>
  );
}

/* ---------- Сегментированный переключатель ---------- */

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: 'md' | 'lg';
}) {
  return (
    <div
      role="tablist"
      style={{
        display: 'flex',
        background: colors.surface2,
        borderRadius: radius.sm,
        padding: 3,
        gap: 3,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            style={{
              flex: 1,
              height: size === 'lg' ? 42 : 34,
              padding: '0 12px',
              border: 'none',
              borderRadius: radius.sm - 1,
              background: active ? colors.surface : 'transparent',
              color: active ? colors.primary : colors.textSecondary,
              fontWeight: active ? 600 : 400,
              fontSize: typography.body.size,
              cursor: 'pointer',
              transition: motion.fast,
              boxShadow: active ? shadows.sm : 'none',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Чипы защиты терминов ---------- */

export function ShieldChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '4px 10px',
        background: colors.primarySoft,
        color: colors.primary,
        borderRadius: radius.pill,
        fontSize: typography.small.size,
        fontWeight: 500,
      }}
    >
      <ShieldIcon size={14} />
      {label}
      <button
        aria-label={`Удалить защиту «${label}»`}
        onClick={onRemove}
        style={{
          border: 'none',
          background: 'transparent',
          color: colors.primary,
          cursor: 'pointer',
          padding: 0,
          display: 'inline-flex',
          fontSize: 14,
        }}
      >
        ×
      </button>
    </span>
  );
}

/* ---------- Вкладки ---------- */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  scrollable = false,
}: {
  tabs: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  scrollable?: boolean;
}) {
  return (
    <div
      role="tablist"
      style={{
        display: 'flex',
        gap: 4,
        borderBottom: `1px solid ${colors.border}`,
        overflowX: scrollable ? 'auto' : 'hidden',
        maxWidth: '100%',
      }}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            style={{
              flexShrink: 0,
              padding: '10px 14px',
              border: 'none',
              background: 'transparent',
              color: active ? colors.primary : colors.textSecondary,
              fontWeight: active ? 600 : 400,
              fontSize: typography.body.size,
              cursor: 'pointer',
              borderBottom: active ? `2px solid ${colors.primary}` : '2px solid transparent',
              marginBottom: -1,
              transition: motion.fast,
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Модальный диалог ---------- */

export function Modal({
  title,
  onClose,
  children,
  footer,
  width = 480,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(16, 24, 40, 0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: width,
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          background: colors.surface,
          borderRadius: radius.lg,
          boxShadow: shadows.lg,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 20px',
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          <h3 style={{ margin: 0, fontSize: typography.h2.size, fontWeight: 600 }}>{title}</h3>
          <button
            aria-label="Закрыть"
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              color: colors.textSecondary,
              fontSize: 20,
              cursor: 'pointer',
              padding: 4,
            }}
          >
            ×
          </button>
        </div>
        <div className="t-scroll" style={{ padding: 20, flex: 1 }}>{children}</div>
        {footer && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              padding: '12px 20px',
              borderTop: `1px solid ${colors.border}`,
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Тост ---------- */

export interface ToastData {
  id: number;
  text: string;
  kind?: 'info' | 'success' | 'warning';
}

export function ToastStack({ toasts }: { toasts: ToastData[] }) {
  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        zIndex: 200,
        alignItems: 'center',
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          style={{
            background: colors.text,
            color: colors.surface,
            borderRadius: radius.md,
            boxShadow: shadows.md,
            padding: '10px 16px',
            fontSize: typography.body.size,
            maxWidth: 480,
          }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ---------- Прогресс ---------- */

export function ProgressBar({
  value,
  label,
  onCancel,
}: {
  value?: number; // 0..1, undefined — индетерминантный
  label: string;
  onCancel?: () => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: typography.small.size, color: colors.textSecondary }}>{label}</span>
        {onCancel && (
          <Button variant="ghost" size="md" onClick={onCancel} style={{ height: 28, padding: '0 8px', fontSize: 12 }}>
            Отмена
          </Button>
        )}
      </div>
      <div
        style={{
          width: '100%',
          height: 6,
          background: colors.surface2,
          borderRadius: radius.pill,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: value !== undefined ? `${Math.round(value * 100)}%` : '40%',
            height: '100%',
            background: colors.primary,
            borderRadius: radius.pill,
            transition: 'width 200ms ease-out',
            animation: value !== undefined ? undefined : 't-indeterminate 1.2s ease-in-out infinite',
          }}
        />
      </div>
    </div>
  );
}

/* ---------- Баннер ---------- */

export function Banner({
  kind,
  title,
  children,
  actions,
}: {
  kind: 'error' | 'warning' | 'success';
  title: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const bg = kind === 'error' ? colors.errorSoft : kind === 'warning' ? colors.warningSoft : colors.successSoft;
  const fg = kind === 'error' ? colors.error : kind === 'warning' ? colors.warning : colors.success;
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        background: bg,
        borderRadius: radius.md,
        padding: '12px 16px',
        marginBottom: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {kind === 'error' ? <AlertIcon size={18} color={fg} /> : <CheckIcon size={18} color={fg} />}
        <span style={{ fontWeight: 600, color: fg, fontSize: typography.body.size }}>{title}</span>
      </div>
      {children && <div style={{ fontSize: typography.small.size, color: colors.textSecondary }}>{children}</div>}
      {actions && <div style={{ display: 'flex', gap: 8 }}>{actions}</div>}
    </div>
  );
}

/* ---------- Индикатор онлайн/офлайн ---------- */

export function StatusDot({ online }: { online: boolean }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        fontSize: typography.small.size,
        color: online ? colors.success : colors.offline,
        fontWeight: 500,
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: online ? colors.success : colors.offline,
        }}
      />
      {online ? 'Онлайн' : 'Офлайн'}
    </span>
  );
}

/* ---------- Иконки (lucide-стиль, инлайн) ---------- */

type IconProps = { size?: number; color?: string };

export function FileTextIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" /><path d="M16 13H8" /><path d="M16 17H8" />
    </svg>
  );
}

export function UploadIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m17 8-5-5-5 5" /><path d="M12 3v12" />
    </svg>
  );
}

export function WandIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z" />
      <path d="m14 7 3 3" />
      <path d="M5 6v4" /><path d="M19 14v4" /><path d="M10 2v2" /><path d="M7 8H3" /><path d="M21 16h-4" /><path d="M11 3H9" />
    </svg>
  );
}

export function CopyIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

export function DownloadIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" /><path d="M12 15V3" />
    </svg>
  );
}

export function HistoryIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" /><path d="M12 7v5l4 2" />
    </svg>
  );
}

export function ShieldIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    </svg>
  );
}

export function SettingsIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function TrashIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

export function AlertIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" /><path d="M12 17h.01" />
    </svg>
  );
}

export function CheckIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function ChevronIcon({ size = 20, color = 'currentColor', open = false }: IconProps & { open?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms ease-out' }}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function WifiIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h.01" /><path d="M2 8.82a15 15 0 0 1 20 0" />
      <path d="M5 12.86a10 10 0 0 1 14 0" /><path d="M8.5 16.43a5 5 0 0 1 7 0" />
    </svg>
  );
}

export function WifiOffIcon({ size = 20, color = 'currentColor' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h.01" /><path d="M8.5 16.43a5 5 0 0 1 7 0" />
      <path d="M5 12.86a10 10 0 0 1 5.17-2.89" /><path d="M19 12.86a10 10 0 0 0-3.16-2.19" />
      <path d="M2 8.82a15 15 0 0 1 6.64-3.05" /><path d="M22 8.82a15 15 0 0 0-4.3-2.67" />
      <path d="m2 2 20 20" />
    </svg>
  );
}