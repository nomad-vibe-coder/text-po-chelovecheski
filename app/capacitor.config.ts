import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ru.chelovecheski.text',
  appName: 'Текст по-человечески',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    Filesystem: {
      // Результаты сохраняем в каталог документов приложения
    },
    Share: {},
  },
};

export default config;