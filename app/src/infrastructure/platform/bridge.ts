/**
 * Мост платформы: определяет, где работает приложение (Capacitor / Web)
 * и предоставляет единый API для файловых диалогов, сохранения и секретов.
 */

export type PlatformKind = 'capacitor' | 'web';

declare global {
  interface Window {
    /** Объявлен Capacitor runtime при нативной сборке. */
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

export function detectPlatform(): PlatformKind {
  const w = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (typeof w.Capacitor !== 'undefined' && w.Capacitor.isNativePlatform?.()) {
    return 'capacitor';
  }
  return 'web';
}

/**
 * Получение файла. На Android (Capacitor) и в браузере используем
 * системный <input type="file"> — в WebView Android он открывает
 * системный file picker со scoped storage.
 */
export async function pickFile(): Promise<{ name: string; data: Uint8Array } | null> {
  return pickFileViaInput('.txt,.md,.docx,.pdf');
}

export function pickFileViaInput(
  accept = '.txt,.md,.docx,.pdf',
): Promise<{ name: string; data: Uint8Array } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const data = new Uint8Array(await file.arrayBuffer());
      resolve({ name: file.name, data });
    });
    document.body.appendChild(input);
    input.click();
    setTimeout(() => input.remove(), 60_000);
  });
}

/**
 * Сохранение файла. На Android — Filesystem + системный Share (сохранить
 * локально и/или отправить); в браузере — скачивание через blob.
 */
export async function saveFile(
  fileName: string,
  mime: string,
  data: Uint8Array,
): Promise<{ saved: boolean; shared?: boolean }> {
  if (detectPlatform() === 'capacitor') {
    try {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const base64 = uint8ToBase64(data);
      await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      const uri = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
      await Share.share({
        title: fileName,
        url: uri.uri,
        dialogTitle: 'Сохранить результат',
      });
      return { saved: true, shared: true };
    } catch (e) {
      // Fallback: пробуем сохранить в каталог документов
      try {
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        await Filesystem.writeFile({
          path: fileName,
          data: uint8ToBase64(data),
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
        });
        return { saved: true };
      } catch {
        downloadBlob(fileName, mime, data);
        return { saved: true };
      }
    }
  }

  downloadBlob(fileName, mime, data);
  return { saved: true };
}

/**
 * Секреты (API-ключ). В Web и на Android используем локальное хранилище
 * приложения (IndexedDB), ключ не логируется и не покидает устройство.
 * Примечание: в Web ключ хранится в браузерном хранилище сайта.
 */

export async function getApiKey(): Promise<string | null> {
  const { getSecretStore, API_KEY_SECRET } = await import('../storage/db');
  return getSecretStore().get(API_KEY_SECRET);
}

export async function setApiKey(value: string): Promise<void> {
  const { getSecretStore, API_KEY_SECRET } = await import('../storage/db');
  await getSecretStore().set(API_KEY_SECRET, value);
}

export async function deleteApiKey(): Promise<void> {
  const { getSecretStore, API_KEY_SECRET } = await import('../storage/db');
  await getSecretStore().delete(API_KEY_SECRET);
}

function downloadBlob(fileName: string, mime: string, data: Uint8Array): void {
  const blob = new Blob([data as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}