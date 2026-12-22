/**
 * Проверка окна настроек ProxyAPI в Android-приложении через WebView CDP.
 * Требуется: adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
 * Ключ не вводится — проверяется только UI и значения по умолчанию.
 */
const port = process.argv[2] ?? '9222';
const res = await fetch(`http://127.0.0.1:${port}/json`);
const targets = await res.json();
const page = targets.find((t) => t.type === 'page' && /localhost/.test(t.url)) ?? targets[0];
if (!page?.webSocketDebuggerUrl) throw new Error('WebView target не найден');
console.log('target:', page.title, page.url);

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
await new Promise((r, j) => {
  ws.addEventListener('open', r, { once: true });
  ws.addEventListener('error', j, { once: true });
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Runtime.enable');

// Возвращаемся на «Работа», если открыта история
await evaluate(`(() => {
  const t = [...document.querySelectorAll('[role="tab"]')].find(t => t.textContent.trim() === 'Работа');
  if (t) t.click();
})()`);
await sleep(400);

// Открываем настройки
const opened = await evaluate(`(() => {
  const btn = document.querySelector('button[aria-label="Открыть настройки"]');
  if (!btn) return 'no-button';
  btn.click();
  return 'clicked';
})()`);
await sleep(700);

const info = await evaluate(`(() => {
  const dialog = document.querySelector('[role="dialog"]');
  if (!dialog) return JSON.stringify({ error: 'no-dialog', opened: ${JSON.stringify(opened)} });
  const text = dialog.innerText;
  const inputs = [...dialog.querySelectorAll('input')];
  const keyInput = inputs.find(i => i.getAttribute('aria-label') === 'API-ключ провайдера');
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
    hasSaveKeyButton: [...dialog.querySelectorAll('button')].some(b => b.textContent.trim() === 'Сохранить ключ'),
    hasCheckButton: [...dialog.querySelectorAll('button')].some(b => /Проверить подключение/.test(b.textContent)),
    overflow: dialog.scrollWidth > dialog.clientWidth + 2,
  });
})()`);
console.log('android settings:', info);
const p = JSON.parse(info);
const ok =
  p.keyInputType === 'password' &&
  p.modelValue === 'openai/gpt-5.4-mini' &&
  p.endpointValue === 'https://api.proxyapi.ru/v1/chat/completions' &&
  p.hasProxyPreset === true &&
  p.hasSaveKeyButton === true &&
  p.hasCheckButton === true;
console.log(ok ? 'ANDROID SETTINGS OK' : 'ANDROID SETTINGS FAIL');
ws.close();
process.exit(ok ? 0 : 1);
