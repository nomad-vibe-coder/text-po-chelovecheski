import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});

// jsdom не имеет clipboard — мок
Object.defineProperty(navigator, 'clipboard', {
  value: {
    writeText: vi.fn().mockResolvedValue(undefined),
  },
  configurable: true,
});

// crypto.randomUUID в jsdom недоступен в некоторых версиях
if (!('randomUUID' in crypto)) {
  Object.defineProperty(crypto, 'randomUUID', {
    value: () => `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`,
    configurable: true,
  });
}

// TextDecoder windows-1251 может отсутствовать в Node — заглушка тестами не нужна,
// но защитимся при использовании.
Object.defineProperty(globalThis, 'matchMedia', {
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }),
  configurable: true,
});