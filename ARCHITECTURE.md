# Архитектура приложения «Текст по-человечески»

Документ описывает слои, модули, потоки данных и принятые решения. Визуальные требования — в `design.md`, функциональные — в `tz.md`.

## 1. Обзор

Одно SPA-приложение (React + TypeScript + Vite) с чистой архитектурой внутри и двумя оболочками:

- **Web** — открывается в браузере, сборка `vite build` в `app/dist`.
- **Android** — та же web-сборка упакована Capacitor в нативный проект `app/android`; APK собирается Gradle.

Бизнес-логика не зависит от UI и от платформы. Онлайн- и офлайн-обработка спрятаны за общим интерфейсом провайдера, поэтому взаимозаменяемы.

```
┌───────────────────────────────────────────────────────────────┐
│ presentation (ui/)                                            │
│  App.tsx — единый рабочий экран                               │
│  InputPanel / SettingsPanel / ResultPanel / HistoryPanel      │
│  SettingsModal / ToneManagerModal / DiffView / ui-компоненты  │
├───────────────────────────────────────────────────────────────┤
│ store/ (appStore.ts, zustand) — состояние экрана и действия   │
├───────────────────────────────────────────────────────────────┤
│ application/ — use cases                                      │
│  pipeline/  chunking, placeholders, anchors, validation,      │
│             responseParser, prompts, diff, offlineCorrector,  │
│             processor (оркестрация)                           │
│  import/    importer (TXT/DOCX/PDF)                           │
│  export/    exporter (TXT/DOCX/PDF)                           │
│  history/   historyService (TTL 12 ч, fake clock)             │
│  templates/ toneTemplates (7 встроенных + пользовательские)   │
├───────────────────────────────────────────────────────────────┤
│ domain/ — модели и типы (HistoryItem, Change, ToneTemplate,   │
│           AppSettings, ProcessRequest/Result, ошибки)         │
├───────────────────────────────────────────────────────────────┤
│ infrastructure/                                               │
│  llm/       LLMProvider (интерфейс), OnlineLLMProvider        │
│  storage/   IndexedDB (idb-keyval): настройки, история, тона, │
│             секреты (API-ключ)                                │
│  platform/  bridge: файловые диалоги, сохранение, Capacitor   │
└───────────────────────────────────────────────────────────────┘
```

Зависимости направлены внутрь: `ui → store → application → domain`, `infrastructure → domain/application` (интерфейсы хранилища и провайдера определены на уровне application/domain).

## 2. Доменная модель (`src/domain/models.ts`)

- `HistoryItem` — запись истории: `id`, `createdAt`, `expiresAt`, режим, тон, аудитория, цель, защищённые термины, исходный и итоговый текст, `changes`, `notes`, `warnings`, статус, ошибка, имя исходного файла, флаги очистки по таймеру.
- `Change` — правка: `category` (`orthography | punctuation | style | tone | clarity | structure | other`), `before`, `after`, `reason`.
- `ToneTemplate` — шаблон тона: `name`, `description`, `instruction`, `builtin`, `custom`, даты.
- `AppSettings` — настройки: режим онлайн/офлайн, endpoint, модель, тема, режим/тон/вид вывода по умолчанию, температура, лимит попыток, размер части.
- `ProcessRequest` / `ProcessResult` / `ProgressInfo` / `ProcessingError` (с кодами `empty_text`, `no_provider`, `no_local_model`, `network`, `auth`, `timeout`, `invalid_response`, `content_loss`, `canceled`, `unsupported_format`, `corrupted_file`, `unknown`).

## 3. Пайплайн обработки (`src/application/pipeline/processor.ts`)

```
вход → валидация → нормализация → якоря → плейсхолдеры → чанкинг
     → вызов провайдера (LLM или офлайн-корректор) с ретраями
     → валидация сохранности → восстановление плейсхолдеров
     → сборка частей → diff → changes → результат
```

Шаги:

1. **Валидация**: пустой текст → `empty_text`; rewrite требует аудиторию и цель; в офлайне rewrite → `no_local_model`; в онлайне без ключа/модели → `no_provider`.
2. **Нормализация**: `\r\n → \n`, табы, пробелы в конце строк, сжатие пустых строк.
3. **Якоря** (`anchors.ts`): числа, даты, URL, аббревиатуры, имена (Unicode-lookaround вместо `\b`, т.к. `\b` не работает с кириллицей), повторяющиеся термины. Используются для проверки сохранности.
4. **Плейсхолдеры** (`placeholders.ts`): защищённые пользователем сущности заменяются на `⟦T1⟧…` (сначала длинные, границы слов), после обработки восстанавливаются. Потерянные плейсхолдеры → предупреждение.
5. **Чанкинг** (`chunking.ts`): по абзацам и предложениям, не разрывая слова и предложения; для rewrite каждая часть получает контекст (последние предложения предыдущей); `joinChunks` сохраняет содержание.
6. **Провайдер** (`LLMProvider.call`): онлайн — `OnlineLLMProvider` ([OI]-совместимый `/chat/completions`, `Authorization: Bearer`, `response_format: json_object`, таймаут 120 с); офлайн — `applyOfflineCorrection` (только `fix_errors`).
7. **Разбор ответа** (`responseParser.ts`): снятие ```json-обёртки, валидация схемы из Приложения A (`mode`, непустой `text`, `changes[].category/before/after/reason`, `notes`, `warnings`). Невалидный ответ → корректирующий запрос (`buildCorrectionPrompt`), ограниченное число попыток (`maxAttempts`, по умолчанию 2).
8. **Валидация сохранности** (`validation.ts`): все якоря исходника должны присутствовать в результате; защищённые сущности — точным вхождением; в `fix_errors` — эвристика на изменение лексики/длины. При нарушении — повтор с корректирующим промптом; критичная потеря (числа/имена/ссылки) → ошибка `content_loss`, результат не сохраняется как успешный.
9. **Сборка**: части склеиваются в порядке; в rewrite между частями — перевод строки.
10. **Diff и changes**: пословный LCS-diff (`diff.ts`, пробелы и переносы не токены). Если модель не вернула `changes`, а diff не пуст — `changes` строятся из diff (`buildChangesFromDiff`). Флаг `unchanged` — по фактическому равенству нормализованного исходника и результата (пробельные правки тоже считаются изменением).
11. **Отмена**: `isCanceled()` проверяется между шагами и частями; отмена → `canceled`, незавершённый результат не пишется в историю.

Системные промпты (`prompts.ts`) вынесены в отдельный модуль, версионированы (`PROMPT_VERSION = 'pipeline-v1.0'`) и покрыты тестами.

### Офлайн-корректор (`offlineCorrector.ts`)

Детерминированный набор правил: лишние пробелы, пробел перед знаком препинания, пробел после знака перед буквой (даты `01.03.2026` и числа `3,14` не ломаются), пробелы у скобок/кавычек, точка в конце строки, заглавная буква в начале предложения, кавычки-ёлочки, тире, словарь частых опечаток (границы слов через Unicode-lookaround). Стиль и лексика не меняются. Результат помечается `offlineRuleBased: true` и отображается в интерфейсе как «офлайн-корректор».

## 4. Импорт (`application/import/importer.ts`)

- Формат по расширению и сигнатуре (PDF `%PDF-`, DOCX `PK`).
- TXT: BOM UTF-8, UTF-16 LE/BE, валидный UTF-8, fallback windows-1251.
- DOCX: `mammoth` (ленивый динамический импорт).
- PDF: `pdfjs-dist` (worker через `?url`), до 500 страниц; сканы без текстового слоя → `corrupted_file`.
- Ошибки: `unsupported_format` («Формат не поддерживается. Допустимы TXT, DOCX, PDF»), `corrupted_file` с подсказкой «Выберите другой файл».

## 5. Экспорт (`application/export/exporter.ts`)

- TXT — UTF-8.
- DOCX — библиотека `docx` (`Packer.toBuffer` с fallback на `toBlob`), шрифт Times New Roman, заголовок и, при необходимости, разделы «Изменения»/«Пояснения».
- PDF — `pdf-lib` + `@pdf-lib/fontkit` + встроенный `DejaVuSans.ttf` (кириллица), перенос строк по ширине A4, разбиение на страницы.
- Имена файлов: `safeFileName` (запрещённые символы, длина ≤ 80) и `buildExportFileName` (базовое имя + расширение, опциональный суффикс).
- Работает без сети; в браузере — скачивание через blob, на Android — `Filesystem` (Cache/Documents) + системный `Share`.

## 6. История (`application/history/historyService.ts`)

- `HISTORY_TTL_MS = 12 ч`; `createItem` задаёт `expiresAt = now + 12 ч`.
- `purgeExpired()` удаляет записи с `expiresAt <= now`, уведомляет `onPurgedByTimer(count, at)` для плашки «История очищена по таймеру».
- Внедряемые часы `HistoryClock` (в тестах — fake clock).
- Очистка выполняется при запуске (`init`), при открытии/обновлении истории и по таймеру раз в 60 с в панели истории.
- Хранение — IndexedDB (`idb-keyval`): один object store `app-data` в базе `text-po-chelovecheski`; записи под ключами `history:<id>`, индекс `history:index`; настройки `settings`; тона `tone:<id>`. Секреты — отдельная база `text-po-chelovecheski-secrets` (idb-keyval не поддерживает несколько store в одной базе).

## 7. Шаблоны тона (`application/templates/toneTemplates.ts`)

7 встроенных шаблонов (не редактируются и не удаляются, можно дублировать) + пользовательские (создание, редактирование, удаление, дублирование). Хранятся локально.

## 8. Провайдеры LLM (`infrastructure/llm/`)

- `LLMProvider` — общий интерфейс: `isReady()`, `readinessMessage()`, `call({systemPrompt, userPrompt, temperature}) → {ok, raw} | {ok:false, code, message, hint}`.
- `OnlineLLMProvider` — [OI]-совместимый chat completions. **По умолчанию — ProxyAPI** (`https://api.proxyapi.ru/v1/chat/completions`, модель `openai/gpt-5.4-mini`, заголовок `Authorization: Bearer <ключ>`). Отправляет `temperature` и `response_format: {"type":"json_object"}`; если модель не поддерживает JSON-режим (400 с упоминанием `response_format`), запрос автоматически повторяется без него. Таймаут 120 с.
- `proxyapi.ts` — разбор ошибок ProxyAPI: тело `{"detail":"..."}` (проверки сервиса) и `{"error":{"message":"..."}}` (ошибки конечного сервиса) → коды `auth`/`balance`/`forbidden`/`model_not_found`/`rate_limit`/`server`/`bad_request` с русскими подсказками; маскирование секретов (`sk-***`, `Bearer ***`); `fetchProviderModels` — `GET /v1/models` для проверки ключа и списка моделей.
- Константы адресов и модели по умолчанию — `domain/providers.ts`. Миграция старых сохранённых настроек на ProxyAPI — `migrateSettings` в `infrastructure/storage/db.ts`.
- Офлайн-провайдер — `applyOfflineCorrection` (детерминированный, без сети). Тест с перехватом `fetch` подтверждает отсутствие сетевых вызовов в офлайне.

## 9. Платформенный мост (`infrastructure/platform/bridge.ts`)

- `detectPlatform()` → `capacitor | web`.
- `pickFile()` — `<input type=file>` (в Android WebView открывает системный file picker, scoped storage).
- `saveFile()` — web: blob-download; capacitor: `Filesystem.writeFile` в Cache → `Share.share` (системный «Поделиться/Сохранить»), fallback — Documents, затем download.
- `getApiKey/setApiKey/deleteApiKey` — локальное хранилище (IndexedDB).

## 10. UI (`src/ui/`, `src/App.tsx`)

- Токены дизайна из `design.md` в `ui/theme.ts` и CSS-переменных (`ui/styles.css`); тёмная тема — через `[data-theme='dark']`.
- Переиспользуемые компоненты (`ui/components/ui.tsx`): Button, TextArea, InputField, Segmented, ShieldChip, Tabs, Modal, ToastStack, ProgressBar, Banner, StatusDot, иконки (инлайн SVG в стиле Lucide).
- `DiffView` — side-by-side (две колонки) и inline; пословная подсветка; легенда; виртуализация — ограничение выводимых строк (`maxLines`) с подсказкой; для пробельных правок (не видны пословному diff) — отдельная плашка и колонки «До/После».
- Адаптивность: ≥1200 px — три колонки (34% / 26% / 40%); 900–1199 — две колонки (40% / 60%); <900 — вертикально, настройки сворачиваемые; <600 — вкладки «Работа»/«История», sticky-кнопка «Обработать», поле ввода ≥140 px.
- Единый экран: ввод, настройки, результат и история — на одном экране; модальные окна — только для настроек приложения и управления шаблонами тона.
- Горячие клавиши: `Ctrl+Enter` — обработать, `Esc` — отменить/закрыть, `Ctrl+Shift+C` — копировать, `Ctrl+S` — скачать.

## 11. Состояние (`store/appStore.ts`)

Zustand-стор: платформа, настройки, ввод, настройки обработки, статус/прогресс/результат/ошибка, история, тона, тосты. Действия вызывают use cases; `init()` загружает настройки/ключ/тона/историю и запускает автоочистку. Во время обработки UI показывает прогресс и «Отмена»; введённый текст и настройки при ошибках и переключениях не теряются.

## 12. Сборка и платформы

- Web: `npm run build:web` (tsc + vite), артефакты в `app/dist`.
- Android: `npx cap sync android` копирует `dist` в `android/app/src/main/assets/public`; Gradle собирает APK. В `android/gradle.properties` включён `android.overridePathCheck=true` из-за кириллицы в пути.
- Иконка веб-приложения — `public/favicon.svg`.

## 13. Тестирование

См. `TESTING.md`: 12 файлов, 114 тестов (unit, интеграционные с fake LLM, widget). Дополнительно — проверки вёрстки и E2E в headless Chrome (`scripts/layout-check.mjs`, `scripts/e2e-check.mjs`).

