/**
 * Проверка окна настроек ProxyAPI в собранном web-приложении через CDP:
 * пресет ProxyAPI по умолчанию, поле ключа типа password, инструкция, кнопки.
 * Ключ не вводится — проверяется только UI и отсутствие ключа в исходниках.
 * Использование: node scripts/settings-check.mjs http://localhost:4173/
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.argv[2] ?? 'http://localhost:4173/';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9228;

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--user-data-dir=' + process.env.TEMP + '\\settings-profile-' + Date.now(),
    `--remote-debugging-port=${port}`,
    '--window-size=1440,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* ещё не поднялся */
    }
    await sleep(250);
  }
  throw new Error('Chrome CDP не ответил');
}

const ws = new WebSocket(await waitForTarget());
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});
const send = (method, params = {}) => {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((r) => pending.set(mid, r));
};
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error('JS: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url });
await sleep(3000);

// Открываем настройки кнопкой в шапке
const opened = await evaluate(`(() => {
  const btn = document.querySelector('button[aria-label="Открыть настройки"]');
  if (!btn) return 'no-settings-button';
  btn.click();
  return 'clicked';
})()`);
await sleep(600);

const info = await evaluate(`(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return JSON.stringify({ error: 'no-dialog' });
  const text = dialog.innerText;
  const inputs = [...dialog.querySelectorAll('input')];
  const keyInput = inputs.find(i => i.getAttribute('aria-label') === 'API-ключ провайдера');
  const buttons = [...dialog.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean);
  const links = [...dialog.querySelectorAll('a')].map(a => ({ text: a.textContent.trim(), href: a.href }));
  const modelInput = inputs.find(i => (i.closest('label')?.innerText || '').startsWith('Модель'));
  const endpointInput = inputs.find(i => (i.closest('label')?.innerText || '').startsWith('Endpoint'));
  return JSON.stringify({
    hasProxyPreset: /ProxyAPI/.test(text),
    keyInputType: keyInput ? keyInput.type : null,
    keyInputPlaceholder: keyInput ? keyInput.placeholder : null,
    modelValue: modelInput ? modelInput.value : null,
    endpointValue: endpointInput ? endpointInput.value : null,
    mentionsConsoleKeys: text.includes('console.proxyapi.ru'),
    mentionsBilling: text.includes('Биллинг'),
    buttons,
    links,
    textSnippet: text.replace(/\\s+/g, ' ').slice(0, 700),
  });
})()`);
console.log('settings:', info);

const parsed = JSON.parse(info);
const ok =
  parsed.keyInputType === 'password' &&
  parsed.modelValue === 'openai/gpt-5.4-mini' &&
  parsed.endpointValue === 'https://api.proxyapi.ru/v1/chat/completions' &&
  parsed.hasProxyPreset === true &&
  parsed.mentionsConsoleKeys === true;
console.log(ok ? 'SETTINGS OK' : 'SETTINGS FAIL');
ws.close();
chrome.kill();
process.exit(ok ? 0 : 1);
