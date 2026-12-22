/**
 * Центральное состояние приложения (zustand).
 * Один рабочий экран: ввод → настройки → результат, история внизу.
 */
import { create } from 'zustand';
import type {
  AppSettings,
  HistoryItem,
  OutputView,
  ProcessMode,
  ProcessRequest,
  ProcessingError,
  ProcessingStatus,
  ProgressInfo,
  ProtectedTerm,
  ToneTemplate,
} from '../domain/models';
import { defaultSettings } from '../domain/models';
import { HistoryService } from '../application/history/historyService';
import { ToneTemplateService } from '../application/templates/toneTemplates';
import {
  getApiKey,
  setApiKey,
  detectPlatform,
  saveFile,
} from '../infrastructure/platform/bridge';
import { loadSettings, saveSettings, createHistoryStorage, createToneTemplateStore } from '../infrastructure/storage/db';
import type { ToastData } from '../ui/components/ui';

export type ViewMode = 'work' | 'history';

interface AppState {
  // ---- Платформа ----
  platform: ReturnType<typeof detectPlatform>;

  // ---- Настройки ----
  settings: AppSettings;
  settingsOpen: boolean;
  apiKey: string;

  // ---- Ввод ----
  inputText: string;
  sourceFileName: string | null;
  fileLoading: boolean;
  fileError: string | null;
  termInput: string;
  protectedTerms: ProtectedTerm[];

  // ---- Настройки обработки ----
  mode: ProcessMode;
  toneId: string;
  audience: string;
  purpose: string;
  outputView: OutputView;
  diffLayout: 'side' | 'inline';

  // ---- Обработка ----
  status: ProcessingStatus;
  progressPart: number;
  progressTotal: number;
  progressMessage: string;
  resultText: string;
  originalText: string;
  resultChanges: HistoryItem['changes'];
  resultNotes: string[];
  resultWarnings: string[];
  unchanged: boolean;
  offlineRuleBased: boolean;
  error: ProcessingError | null;
  canceled: boolean;

  // ---- История ----
  history: HistoryItem[];
  historyExpanded: boolean;
  activeView: ViewMode;
  lastPurgedByTimer: { at: number; count: number } | null;

  // ---- Шаблоны тона ----
  tones: ToneTemplate[];
  toneManagerOpen: boolean;
  tempTone: { id: string | null; name: string; description: string; instruction: string };

  // ---- UI ----
  toasts: ToastData[];
  copied: boolean;
  loadingTones: boolean;

  // ---- Сервисы ----
  historyService: HistoryService | null;

  // ---- Действия ----
  init(): Promise<void>;
  setInputText(t: string): void;
  setSourceFileName(n: string | null): void;
  setFileLoading(v: boolean): void;
  setFileError(e: string | null): void;
  setTermInput(v: string): void;
  addProtectedTerm(v: string): void;
  removeProtectedTerm(id: string): void;
  setMode(m: ProcessMode): void;
  setToneId(id: string): void;
  setAudience(v: string): void;
  setPurpose(v: string): void;
  setOutputView(v: OutputView): void;
  setDiffLayout(v: 'side' | 'inline'): void;
  toggleOnlineMode(): Promise<void>;
  openSettings(): void;
  closeSettings(): void;
  setSettingsPartial(p: Partial<AppSettings>): Promise<void>;
  setApiKeyValue(v: string): Promise<void>;

  runProcessing(): Promise<void>;
  cancelProcessing(): void;
  clearResult(): void;

  copyResult(): Promise<void>;
  downloadResult(format: 'txt' | 'docx' | 'pdf'): Promise<void>;

  refreshHistory(): Promise<void>;
  toggleHistory(): void;
  setActiveView(v: ViewMode): void;
  openHistoryItem(id: string): Promise<void>;
  deleteHistoryItem(id: string): Promise<void>;
  clearHistory(): Promise<void>;
  purgeExpired(): Promise<void>;

  openToneManager(): void;
  closeToneManager(): void;
  refreshTones(): Promise<void>;
  setTempTone(p: Partial<AppState['tempTone']>): void;
  saveTempTone(): Promise<void>;
  deleteTone(id: string): Promise<void>;
  duplicateTone(id: string): Promise<void>;

  showToast(text: string, kind?: ToastData['kind']): void;
  hideToast(id: number): void;
}

export const useAppStore = create<AppState>((set, get) => ({
  platform: detectPlatform(),
  settings: defaultSettings(),
  settingsOpen: false,
  apiKey: '',

  inputText: '',
  sourceFileName: null,
  fileLoading: false,
  fileError: null,
  termInput: '',
  protectedTerms: [],

  mode: 'fix_errors',
  toneId: 'neutral',
  audience: '',
  purpose: '',
  outputView: 'text',
  diffLayout: 'side',

  status: 'idle',
  progressPart: 0,
  progressTotal: 0,
  progressMessage: '',
  resultText: '',
  originalText: '',
  resultChanges: [],
  resultNotes: [],
  resultWarnings: [],
  unchanged: false,
  offlineRuleBased: false,
  error: null,
  canceled: false,

  history: [],
  historyExpanded: false,
  activeView: 'work',
  lastPurgedByTimer: null,

  tones: [],
  toneManagerOpen: false,
  tempTone: { id: null, name: '', description: '', instruction: '' },

  toasts: [],
  copied: false,
  loadingTones: false,

  historyService: null,

  init: async () => {
    const settings = await loadSettings();
    const apiKey = (await getApiKey()) ?? '';
    // Флаг «провайдер настроен» всегда соответствует наличию ключа.
    const settingsWithKey = { ...settings, providerConfigured: apiKey.trim().length > 0 };
    const historyStorage = createHistoryStorage();
    const historyService = new HistoryService({
      storage: historyStorage,
      onPurgedByTimer: (count, at) => set({ lastPurgedByTimer: { at, count } }),
    });
    const tones = new ToneTemplateService(createToneTemplateStore());
    const toneList = await tones.list();
    await historyService.purgeExpired();
    const historyAfter = await historyService.list();

    set({
      settings: settingsWithKey,
      apiKey,
      historyService,
      tones: toneList,
      mode: settings.defaultMode,
      toneId: settings.defaultToneId,
      outputView: settings.defaultOutputView,
      history: historyAfter,
      platform: detectPlatform(),
    });
  },

  setInputText: (t) => set({ inputText: t, fileError: null }),
  setSourceFileName: (n) => set({ sourceFileName: n }),
  setFileLoading: (v) => set({ fileLoading: v }),
  setFileError: (e) => set({ fileError: e }),
  setTermInput: (v) => set({ termInput: v }),
  addProtectedTerm: (v) => {
    const value = v.trim();
    if (!value) return;
    const already = get().protectedTerms.some((t) => t.value.toLowerCase() === value.toLowerCase());
    if (already) return;
    set({
      protectedTerms: [
        ...get().protectedTerms,
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, value },
      ],
      termInput: '',
    });
  },
  removeProtectedTerm: (id) =>
    set({ protectedTerms: get().protectedTerms.filter((t) => t.id !== id) }),
  setMode: (m) => set({ mode: m }),
  setToneId: (id) => set({ toneId: id }),
  setAudience: (v) => set({ audience: v }),
  setPurpose: (v) => set({ purpose: v }),
  setOutputView: (v) => set({ outputView: v }),
  setDiffLayout: (v) => set({ diffLayout: v }),

  toggleOnlineMode: async () => {
    const next: AppSettings['mode'] = get().settings.mode === 'online' ? 'offline' : 'online';
    const settings = { ...get().settings, mode: next };
    await saveSettings(settings);
    set({ settings });
    get().showToast(
      next === 'offline'
        ? 'Офлайн-режим: текст не покидает устройство'
        : 'Онлайн-режим: текст отправляется выбранному провайдеру',
    );
  },

  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  setSettingsPartial: async (p) => {
    const settings = { ...get().settings, ...p };
    await saveSettings(settings);
    set({ settings });
  },
  setApiKeyValue: async (v) => {
    const key = v.trim();
    await setApiKey(key);
    const settings = { ...get().settings, providerConfigured: key.length > 0 };
    await saveSettings(settings);
    set({ apiKey: key, settings });
  },

  runProcessing: async () => {
    const s = get();
    const text = s.inputText;
    const mode = s.mode;
    if (!text.trim()) {
      set({ error: { code: 'empty_text', message: 'Вставьте текст или загрузите файл перед обработкой.' } as ProcessingError, status: 'error' });
      return;
    }
    if (mode === 'rewrite' && (!s.audience.trim() || !s.purpose.trim())) {
      set({
        error: {
          code: 'empty_text',
          message: 'Для режима «переписать» укажите аудиторию и цель текста.',
          hint: 'Это нужно, чтобы переписать текст под задачу.',
        } as ProcessingError,
        status: 'error',
      });
      return;
    }

    const tone = s.tones.find((t) => t.id === s.toneId) ?? s.tones[0];

    // Динамический импорт пайплайна и провайдера (тяжёлые модули — lazy).
    const { runPipeline } = await import('../application/pipeline/processor');
    const { createOnlineProvider } = await import('../infrastructure/llm/onlineProvider');

    const canceledRef = { value: false };
    let offlineProviderMode: ProcessMode | null = null;

    set({
      status: 'processing',
      error: null,
      canceled: false,
      progressPart: 0,
      progressTotal: 0,
      resultText: '',
      resultChanges: [],
      resultNotes: [],
      resultWarnings: [],
      originalText: text,
    });

    try {
      const request: ProcessRequest = {
        text,
        mode,
        tone,
        audience: s.audience,
        purpose: s.purpose,
        protectedTerms: s.protectedTerms,
        sourceFileName: s.sourceFileName ?? undefined,
      };

      const deps = {
        provider: () => {
          if (get().settings.mode === 'offline') return null;
          // Ключ — единственный обязательный секрет: если его нет, провайдер не готов.
          if (!get().apiKey.trim()) return null;
          return createOnlineProvider(
            () => get().settings,
            () => get().apiKey,
          );
        },
        temperature: () => get().settings.temperature,
        maxAttempts: () => get().settings.maxAttempts,
        chunkSize: () => get().settings.chunkSize,
        isOffline: () => get().settings.mode === 'offline',
        onProgress: (info: ProgressInfo) => {
          set({
            status: info.status,
            progressPart: info.part ?? 0,
            progressTotal: info.totalParts ?? 0,
            progressMessage: info.message ?? '',
          });
        },
        isCanceled: () => canceledRef.value,
      };

      const result = await runPipeline(request, deps);

      if (canceledRef.value) {
        set({ status: 'canceled', resultText: '', error: null });
        return;
      }

      set({
        status: 'done',
        resultText: result.finalText,
        resultChanges: result.changes,
        resultNotes: result.notes,
        resultWarnings: result.warnings,
        unchanged: result.result.unchanged,
        offlineRuleBased: result.result.offlineRuleBased ?? false,
        canceled: false,
      });

      // Сохранение в историю.
      const hs = get().historyService;
      if (hs && result.finalText) {
        const item = hs.createItem({
          mode,
          toneId: tone.id,
          toneName: tone.name,
          audience: s.audience,
          purpose: s.purpose,
          protectedTerms: s.protectedTerms,
          originalText: text,
          resultText: result.finalText,
          changes: result.changes,
          notes: result.notes,
          warnings: result.warnings,
          sourceFileName: s.sourceFileName ?? undefined,
        });
        await hs.add(item);
        await get().refreshHistory();
      }
    } catch (e) {
      set({ status: 'error', error: e as ProcessingError, canceled: canceledRef.value });
    } finally {
      void offlineProviderMode;
      void canceledRef;
    }
  },

  cancelProcessing: () => {
    set({ canceled: true, status: 'canceled' });
  },

  clearResult: () =>
    set({
      resultText: '',
      originalText: '',
      resultChanges: [],
      resultNotes: [],
      resultWarnings: [],
      unchanged: false,
      offlineRuleBased: false,
      status: 'idle',
      error: null,
    }),

  copyResult: async () => {
    const text = get().resultText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback для Electron/старых браузеров
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    set({ copied: true });
    get().showToast('Результат скопирован', 'success');
    setTimeout(() => set({ copied: false }), 2000);
  },

  downloadResult: async (format) => {
    const s = get();
    const text = s.resultText;
    if (!text) return;
    const { exportResult } = await import('../application/export/exporter');
    const { resultToExplainedText, changeCategoryLabel } = await import('../application/pipeline/processor');

    const editsList = s.resultChanges
      .map(
        (c, i) =>
          `${i + 1}. [${changeCategoryLabel(c.category)}] «${c.before}» → «${c.after}»: ${c.reason}`,
      )
      .join('\n');
    const baseName = s.sourceFileName?.replace(/\.(txt|docx|pdf)$/i, '') || 'result';

    const file = await exportResult(format, baseName, {
      title: 'Текст по-человечески',
      text,
      explainedText: resultToExplainedText({
        text,
        changes: s.resultChanges,
        notes: s.resultNotes,
        warnings: s.resultWarnings,
        unchanged: s.unchanged,
      }),
      editsList,
      notes: s.resultNotes.join('\n'),
    });

    const { saved } = await saveFile(file.fileName || baseName, file.mime, file.data);
    if (saved) get().showToast(`Файл ${file.fileName} сохранён`, 'success');
  },

  refreshHistory: async () => {
    const hs = get().historyService;
    if (!hs) return;
    await hs.purgeExpired();
    const history = await hs.list();
    set({ history });
  },

  toggleHistory: () => set({ historyExpanded: !get().historyExpanded }),
  setActiveView: (v) => set({ activeView: v }),

  openHistoryItem: async (id) => {
    const hs = get().historyService;
    if (!hs) return;
    const item = await hs.get(id);
    if (!item) return;
    if (item.status === 'ready') {
      set({
        resultText: item.resultText,
        originalText: item.originalText,
        resultChanges: item.changes,
        resultNotes: item.notes,
        resultWarnings: item.warnings,
        unchanged: item.originalText === item.resultText,
        status: 'done',
        inputText: item.originalText,
        sourceFileName: item.sourceFileName ?? null,
        mode: item.mode,
        toneId: item.toneId,
        audience: item.audience,
        purpose: item.purpose,
        protectedTerms: item.protectedTerms,
      });
    } else {
      set({ error: { code: 'unknown', message: item.errorMessage ?? 'Запись недоступна' } as ProcessingError, status: 'error' });
    }
  },

  deleteHistoryItem: async (id) => {
    const hs = get().historyService;
    if (!hs) return;
    await hs.delete(id);
    await get().refreshHistory();
    get().showToast('Запись удалена');
  },

  clearHistory: async () => {
    const hs = get().historyService;
    if (!hs) return;
    await hs.clearHistory();
    await get().refreshHistory();
    get().showToast('История очищена');
  },

  purgeExpired: async () => {
    const hs = get().historyService;
    if (!hs) return;
    await hs.purgeExpired();
    await get().refreshHistory();
  },

  openToneManager: () => get().refreshTones().then(() => set({ toneManagerOpen: true })),
  closeToneManager: () => set({ toneManagerOpen: false }),

  refreshTones: async () => {
    const tones = new ToneTemplateService(createToneTemplateStore());
    set({ tones: await tones.list() });
  },

  setTempTone: (p) => set({ tempTone: { ...get().tempTone, ...p } }),

  saveTempTone: async () => {
    const { tempTone } = get();
    const service = new ToneTemplateService(createToneTemplateStore());
    if (tempTone.id) {
      const existing = get().tones.find((t) => t.id === tempTone.id);
      if (existing) await service.update({ ...existing, name: tempTone.name, description: tempTone.description, instruction: tempTone.instruction });
    } else {
      await service.create({ name: tempTone.name, description: tempTone.description, instruction: tempTone.instruction });
    }
    await get().refreshTones();
    set({ toneManagerOpen: false, tempTone: { id: null, name: '', description: '', instruction: '' } });
    get().showToast('Шаблон сохранён', 'success');
  },

  deleteTone: async (id) => {
    const service = new ToneTemplateService(createToneTemplateStore());
    await service.delete(id);
    await get().refreshTones();
    get().showToast('Шаблон удалён');
  },

  duplicateTone: async (id) => {
    const service = new ToneTemplateService(createToneTemplateStore());
    const tone = get().tones.find((t) => t.id === id);
    if (tone) {
      await service.duplicate(tone);
      await get().refreshTones();
      get().showToast('Шаблон скопирован', 'success');
    }
  },

  showToast: (text, kind = 'info') => {
    const id = Date.now() + Math.random();
    set({ toasts: [...get().toasts, { id, text, kind }] });
    setTimeout(() => get().hideToast(id), 3000);
  },
  hideToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));