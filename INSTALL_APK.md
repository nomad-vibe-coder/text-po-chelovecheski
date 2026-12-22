# Установка Android-приложения (APK)

## Готовый файл

Готовый APK лежит в двух местах (это один и тот же файл):

- `release/text-po-chelovecheski-debug.apk` — для удобства (5.3 МБ);
- `app/android/app/build/outputs/apk/debug/app-debug.apk` — стандартный выход Gradle.

Параметры сборки:

| Параметр | Значение |
|---|---|
| Package | `ru.chelovecheski.text` |
| Название | «Текст по-человечески» |
| Версия | 1.0 (versionCode 1) |
| minSdk | 22 (Android 5.1+) |
| targetSdk / compileSdk | 34 |
| Тип сборки | debug (подписан debug-сертификатом Android SDK) |
| Размер | ≈ 5.3 МБ |

## Установка на телефон

1. Скопируйте `text-po-chelovecheski-debug.apk` на устройство (по кабелю, через облако или мессенджер).
2. Откройте файл на устройстве. Если система спросит — разрешите установку из этого источника
   («Разрешить установку неизвестных приложений» для файлового менеджера/браузера).
3. Нажмите «Установить» → «Открыть».
4. Приложение откроется на русском языке; интерфейс адаптирован под узкий экран
   (вкладки «Работа» / «История», сворачиваемая панель настроек, кнопка «Обработать» закреплена внизу).

## Установка через ADB (для разработчика)

```bash
adb install -r release/text-po-chelovecheski-debug.apk
adb shell am start -n ru.chelovecheski.text/.MainActivity
```

## Что работает в Android-версии

Функциональность соответствует web-версии:

- ввод текста и загрузка файлов TXT/DOCX/PDF через системный file picker (scoped storage);
- режимы «Только исправить ошибки» / «Переписать», тона и шаблоны тона, аудитория и цель;
- защита терминов и имён;
- результат: «Текст» (diff «до/после», inline на узком экране), «Пояснения», «Правки», «Файл»;
- копирование в один клик;
- скачивание TXT/DOCX/PDF: файл сохраняется локально (кэш/Документы приложения) и предлагается системный
  экран «Поделиться» для сохранения или отправки;
- история обработок с автоудалением через 12 часов (вкладка «История»);
- онлайн/офлайн-режим; в офлайне сетевые запросы не выполняются;
- данные (настройки, история, шаблоны, API-ключ) хранятся локально на устройстве.

## Release-сборка (опционально)

Debug-APK достаточно для установки и проверки. Для публикации нужен release-ключ:

```bash
cd app/android
keytool -genkeypair -v -keystore release.keystore -alias textapp -keyalg RSA -keysize 2048 -validity 10000
# прописать signingConfigs в app/build.gradle (ключ и пароли не коммитить!)
gradlew.bat assembleRelease
# результат: app/android/app/build/outputs/apk/release/app-release.apk
```

Ключи и пароли не хранятся в репозитории.

## Пересборка APK из исходников

```bash
cd app
npm install
npm run build:web                 # web-ассеты в app/dist
npx cap sync android              # копирование в android-проект
cd android
gradlew.bat assembleDebug         # → app/build/outputs/apk/debug/app-debug.apk
```

Требования: JDK 17, Android SDK (переменная `ANDROID_HOME`), интернет для первого запуска Gradle.
Если путь к проекту содержит кириллицу — это уже учтено: в `android/gradle.properties` включён
`android.overridePathCheck=true`.

## Проверка установки (что зафиксировано)

- APK собран Gradle: `BUILD SUCCESSFUL` (134 задачи).
- `aapt2 dump badging`: package `ru.chelovecheski.text`, label «Текст по-человечески»,
  launchable-activity `ru.chelovecheski.text.MainActivity`, minSdk 22, targetSdk 34.
- Внутри APK: web-ассеты (`assets/public/index.html`, JS/CSS), шрифт `fonts/DejaVuSans.ttf`,
  `classes.dex`, `AndroidManifest.xml`, подпись `META-INF/CERT.RSA`.
- Установка на устройство/эмулятор описана в `TESTING.md` (раздел «Android»).
