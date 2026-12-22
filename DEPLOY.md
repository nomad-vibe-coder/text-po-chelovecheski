# Как сделать, чтобы приложение работало постоянно (GitHub Pages)

Веб-версия — это статический сайт (папка `app/dist`). Его можно бесплатно и постоянно
разместить на **GitHub Pages**: получится постоянный адрес вида
`https://<ваш-логин>.github.io/<репозиторий>/`, доступный с любого устройства.
APK при этом можно скачивать из GitHub Releases или из Actions.

В репозитории лежит только исходный код и документация — **API-ключ в него не попадает**
(ключ вы вводите в настройках приложения, он хранится локально в браузере/на телефоне).

## Что уже подготовлено

- `.github/workflows/deploy-pages.yml` — автосборка и публикация веб-версии на GitHub Pages
  при каждом пуше в ветку `main` (плюс ручной запуск кнопкой в Actions). Workflow
  запускает тесты, собирает `app/dist` и выкладывает его на Pages.
- `.github/workflows/android-apk.yml` — сборка Android APK в GitHub Actions:
  - запуск вручную (Actions → Android APK → Run workflow) — APK появится в артефактах;
  - при пуше тега вида `v1.0.0` APK прикрепляется к GitHub Release.
- `.gitignore` — исключает `node_modules`, `dist`, сборочные папки Android, `release/` и ключи.

## Шаг 1. Создайте репозиторий на GitHub

1. Зайдите на <https://github.com/new>.
2. Имя: например `text-po-chelovecheski`.
3. Видимость: **Public** (бесплатный GitHub Pages работает для публичных репозиториев;
   для приватных нужен GitHub Pro). В исходниках секретов нет — публичность безопасна.
4. Не добавляйте README/`.gitignore` при создании (они уже есть в проекте).
5. Нажмите **Create repository**.

## Шаг 2. Загрузите проект (один раз)

Откройте терминал в папке проекта (`Pravka teksta`, где лежат `README.md` и папка `app`).

Вариант А — через GitHub CLI (проще, если установлен `gh`):

```bash
gh auth login                 # вход в ваш аккаунт GitHub (по браузеру или токену)
git init
git add .
git commit -m "Текст по-человечески: веб-приложение и Android"
git branch -M main
gh repo create text-po-chelovecheski --public --source=. --remote=origin --push
```

Вариант Б — вручную через git:

```bash
git init
git add .
git commit -m "Текст по-человечески: веб-приложение и Android"
git branch -M main
git remote add origin https://github.com/<ваш-логин>/text-po-chelovecheski.git
git push -u origin main
```

> При первом пуше GitHub попросит логин и **Personal Access Token** (вместо пароля):
> Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token,
> права `repo` (или Fine-grained token с доступом к репозиторию). Токен в код и чат не вставляйте.

## Шаг 3. Включите GitHub Pages

1. Откройте репозиторий → **Settings** → **Pages**.
2. В разделе **Build and deployment** → **Source** выберите **GitHub Actions**
   (не «Deploy from a branch»).
3. Перейдите в **Actions** → workflow **Deploy web app to GitHub Pages** → дождитесь зелёной
   галочки (или запустите **Run workflow**, если он не стартовал сам).
4. Адрес сайта появится в логе деплоя и в Settings → Pages:
   `https://<ваш-логин>.github.io/<репозиторий>/`.

С этого момента веб-приложение доступно постоянно по этому адресу с любого устройства.
Чтобы обновить версию — достаточно запушить изменения в `main`: сайт пересоберётся сам.

## Шаг 4. Android APK

- **Через Actions (без установки Android Studio):** Actions → **Android APK** →
  **Run workflow**. После завершения скачайте артефакт
  `text-po-chelovecheski-debug-apk` (внутри `app-debug.apk`) и установите на телефон.
- **Через Release:** создайте тег и запушьте его:

  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```

  Workflow соберёт APK и прикрепит `text-po-chelovecheski-debug.apk` к релизу
  (страница Releases репозитория — постоянная ссылка для скачивания).
- **Локально:** APK уже лежит в `release/text-po-chelovecheski-debug.apk`
  (он не коммитится в git, см. `.gitignore`).

## Как это работает и что важно знать

- **Сайт статический** — серверная часть не нужна. GitHub Pages отдаёт `app/dist`
  по HTTPS; приложение работает в браузере, а запросы к ProxyAPI идут напрямую из браузера.
- **Данные — локальные для каждого устройства.** История, шаблоны тона, настройки и
  API-ключ хранятся в IndexedDB браузера/WebView и не синхронизируются между устройствами.
  На новом устройстве ключ нужно вставить заново (⚙ → «API-ключ» → «Сохранить ключ»).
- **Офлайн-режим** работает и на Pages: после первой загрузки страницы обработка
  «Только исправить ошибки» идёт без сети. Если сайт не открыт и нет интернета — страница
  не загрузится; для полной автономности используйте Android-приложение (APK).
- **Ключ не в репозитории.** В коде нет секретов; ключ вводится вручную в настройках.
- **Обновление модели/провайдера** — только через настройки или новый коммит с правкой
  `app/src/domain/providers.ts`.

## Альтернативы GitHub Pages (если не подходит)

- **Vercel / Netlify / Cloudflare Pages** — бесплатный хостинг статики: подключите
  репозиторий, укажите корень `app`, команду сборки `npm run build:web`, папку публикации
  `dist`. Дают постоянный HTTPS-адрес и авто-деплой из GitHub.
- **Локальный компьютер как сервер** — `npm run preview -- --host` или любой статический
  сервер, но тогда адрес доступен только в вашей сети и пока компьютер включён.

## Если что-то не работает

| Проблема | Причина и решение |
|---|---|
| Pages не публикуется | Settings → Pages → Source = **GitHub Actions**; проверьте лог workflow в Actions |
| Сайт открывается, но белый экран | Откройте консоль браузера; убедитесь, что в `app/vite.config.ts` `base: './'` и что сборка шла через `npm run build:web` |
| Ошибка 401/402/403/404 от API | Ключ/баланс/модель: см. `PROXYAPI.md`; ключ введите в ⚙ на этом устройстве |
| APK не собирается в Actions | Проверьте лог шага «Build debug APK»; локальная сборка описана в `INSTALL_APK.md` |
