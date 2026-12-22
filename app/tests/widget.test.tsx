/**
 * Widget-тесты: один рабочий экран, переключение видов вывода,
 * состояния ошибок и загрузки, адаптивная компоновка.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../src/App';
import { useAppStore } from '../src/store/appStore';
import { BUILTIN_TONES } from '../src/application/templates/toneTemplates';

// idb-keyval в jsdom отсутствует — подменяем на in-memory.
const mem = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (k: string) => mem.get(k),
  set: async (k: string, v: unknown) => void mem.set(k, v),
  del: async (k: string) => void mem.delete(k),
  clear: async () => void mem.clear(),
  entries: async () => [...mem.entries()],
  keys: async () => [...mem.keys()],
}));

const OFFLINE_SETTINGS = {
  mode: 'offline',
  providerConfigured: false,
  endpoint: 'https://api.proxyapi.ru/v1/chat/completions',
  model: 'openai/gpt-5.4-mini',
  localModelPath: '',
  theme: 'light',
  defaultMode: 'fix_errors',
  defaultToneId: 'neutral',
  defaultOutputView: 'text',
  language: 'ru',
  temperature: 0.2,
  maxAttempts: 2,
  chunkSize: 4000,
} as const;

describe('App (widget-тесты)', () => {
  beforeEach(() => {
    mem.clear();
    // Настройки «как сохранённые» — init() подхватит их из хранилища.
    mem.set('settings', { ...OFFLINE_SETTINGS });
    // Широкий десктопный viewport: все три колонки рендерятся.
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true, writable: true });
    useAppStore.setState({
      settings: { ...OFFLINE_SETTINGS },
      tones: BUILTIN_TONES,
      platform: 'web',
      status: 'idle',
      history: [],
      resultText: '',
      error: null,
    });
  });

  it('показывает ошибку при обработке пустого текста', async () => {
    render(<App />);
    // Ждём завершения асинхронного init() (настройки загружены из хранилища)
    await waitFor(() => {
      expect(useAppStore.getState().historyService).not.toBeNull();
    });
    const procBtn = screen.getByRole('button', { name: /Обработать/i });
    fireEvent.click(procBtn);
    await waitFor(() => {
      expect(useAppStore.getState().status).toBe('error');
    });
    await new Promise((r) => setTimeout(r, 250));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
  });

  it('показывает один рабочий экран: ввод, настройки и результат без отдельных страниц', () => {
    render(<App />);
    expect(screen.getByText('Текст по-человечески')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Текст' })).toBeInTheDocument();
  });

  it('показывает пустое состояние результата', () => {
    render(<App />);
    expect(screen.getByText('Здесь появится результат')).toBeInTheDocument();
  });

  it('отображает индикатор онлайн/офлайн', async () => {
    render(<App />);
    await waitFor(() => {
      // Индикатор в шапке + подпись в настройках — проверяем, что хотя бы один есть
      expect(screen.getAllByText('Офлайн').length).toBeGreaterThan(0);
    });
  });

  it('после ввода текста и обработки (офлайн) показывает результат', async () => {
    render(<App />);
    const textarea = screen.getByLabelText('Текст для обработки');
    fireEvent.change(textarea, { target: { value: 'Привет  ,мир' } });

    const procBtn = screen.getByRole('button', { name: /Обработать/i });
    fireEvent.click(procBtn);

    await waitFor(
      () => {
        expect(useAppStore.getState().status).toBe('done');
      },
      { timeout: 5000 },
    );
    const result = useAppStore.getState().resultText;
    expect(result.length).toBeGreaterThan(0);
    expect(useAppStore.getState().offlineRuleBased).toBe(true);
    // Исправленный текст появился в области результата
    const resultSections = screen
      .getAllByRole('tablist')
      .map((el) => el.closest('section'));
    const resultSection = resultSections[resultSections.length - 1];
    expect(resultSection).toBeTruthy();
    expect(resultSection!.textContent).toContain('Привет');
  });

  it('переключает вид вывода «Правки»', () => {
    useAppStore.setState({
      status: 'done',
      resultText: 'Текст результата.',
      originalText: 'исходный текст',
      resultChanges: [
        { category: 'punctuation', before: 'Правка', after: 'Исправление', reason: 'пример причины' },
      ],
      resultNotes: [],
      resultWarnings: [],
      unchanged: false,
    });
    render(<App />);
    // Вкладки результата — в секции «Результат» (последний tablist после настроек)
    const tablists = screen.getAllByRole('tablist');
    const resultTabs = tablists[tablists.length - 1];
    const editsTab = within(resultTabs as HTMLElement).getByRole('tab', { name: 'Правки' });
    fireEvent.click(editsTab);
    expect(screen.getByText('Пунктуация')).toBeInTheDocument();
    expect(screen.getByText('пример причины')).toBeInTheDocument();
  });

  it('блокирует «Переписать» без аудитории/цели', async () => {
    render(<App />);
    // На широком десктопе настройки рендерятся в отдельной колонке —
    // «Переписать» из группы «Режим» (первый tablist).
    const modeTabs = screen.getAllByRole('tablist')[0];
    const rewriteTab = within(modeTabs as HTMLElement).getByRole('tab', { name: 'Переписать' });
    fireEvent.click(rewriteTab);
    fireEvent.change(screen.getByLabelText('Текст для обработки'), {
      target: { value: 'какой-то текст для переписывания' },
    });
    const procBtn = screen.getByRole('button', { name: /Обработать/i });
    fireEvent.click(procBtn);
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      const alert = screen.getByRole('alert');
      expect(alert.textContent).toContain('аудиторию');
    });
  });

  it('защита терминов: добавление чипа с иконкой shield', () => {
    render(<App />);
    const input = screen.getByLabelText('Добавить защищённый термин');
    fireEvent.change(input, { target: { value: 'АО «Ромашка»' } });
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(screen.getByText('АО «Ромашка»')).toBeInTheDocument();
  });

  it('сохраняет запись в истории после обработки', async () => {
    render(<App />);
    const textarea = screen.getByLabelText('Текст для обработки');
    fireEvent.change(textarea, { target: { value: 'Текст   с   пробелами' } });
    const procBtn = screen.getByRole('button', { name: /Обработать/i });
    fireEvent.click(procBtn);
    await waitFor(
      () => {
        expect(useAppStore.getState().status).toBe('done');
      },
      { timeout: 5000 },
    );
    const history = useAppStore.getState().history;
    expect(history.length).toBeGreaterThan(0);
    expect(history[0].originalText).toContain('Текст');
  });
});

