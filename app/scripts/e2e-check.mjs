/**
 * E2E-проверка собранного web-приложения в headless Chrome через CDP:
 * переключаем офлайн-режим, вводим текст с ошибками, запускаем обработку,
 * проверяем результат в области «Результат» и запись в истории.
 *
 * Использование: node scripts/e2e-check.mjs http://localhost:4173/
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.argv[2] ?? 'http://localhost:4173/';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9225;

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--user-data-dir=' + process.env.TEMP + '\\e2e-profile-' + Date.now(),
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

const wsUrl = await waitForTarget();
const ws = new WebSocket(wsUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});
function send(method, params = {}) {
  const msgId = ++id;
  ws.send(JSON.stringify({ id: msgId, method, params }));
  return new Promise((resolve) => pending.set(msgId, resolve));
}
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    throw new Error('JS error: ' + JSON.stringify(r.result.exceptionDetails));
  }
  return r.result?.result?.value;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url });
await sleep(3000);

const log = (...a) => console.log(...a);

// 1. Переключаемся в офлайн-режим (только если сейчас онлайн)
const headerMode = await evaluate(`(() => { const h = document.querySelector('header'); return h ? h.innerText : ''; })()`);
if (headerMode.includes('Онлайн')) {
  const switched = await evaluate(`(() => {
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const offlineTab = tabs.find(t => t.textContent.trim() === 'Офлайн');
    if (!offlineTab) return 'no-offline-tab';
    offlineTab.click();
    return 'clicked';
  })()`);
  log('1. офлайн-режим:', switched);
  await sleep(400);
} else {
  log('1. офлайн-режим: уже включён');
}
const indicator = await evaluate(`document.body.innerText.includes('Офлайн')`);
log('2. индикатор офлайн:', indicator);

// 2. Вводим текст в textarea (React controlled input — через нативный сеттер)
const typed = await evaluate(`(() => {
  const ta = document.querySelector('textarea');
  if (!ta) return 'no-textarea';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, 'Привет  ,мир! Это  тест   офлайн-режима.');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed:' + ta.value.length;
})()`);
log('3. ввод текста:', typed);
await sleep(300);

// 3. Нажимаем «Обработать»
const clicked = await evaluate(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const proc = btns.find(b => /Обработать/i.test(b.textContent));
  if (!proc) return 'no-button';
  proc.click();
  return 'clicked';
})()`);
log('4. запуск обработки:', clicked);

// 4. Ждём появления результата в области «Результат»
let resultText = '';
for (let i = 0; i < 40; i++) {
  await sleep(250);
  resultText = await evaluate(`(() => {
    const sections = [...document.querySelectorAll('section')];
    const res = sections.find(s => s.getAttribute('aria-label') === 'Результат');
    return res ? res.innerText : '';
  })()`);
  if (resultText.includes('Привет, мир!')) break;
}
log('5. результат в области «Результат»:', resultText.replace(/\\n/g, ' | ').slice(0, 220));

// 5. Проверяем историю (на десктопе панель свёрнута — разворачиваем кликом по заголовку)
const history = await evaluate(`(() => {
  const sections = [...document.querySelectorAll('section')];
  const hist = sections.find(s => s.getAttribute('aria-label') === 'История обработок');
  if (!hist) return 'no-history-section';
  const toggle = hist.querySelector('[role="button"][aria-expanded]');
  if (toggle && toggle.getAttribute('aria-expanded') === 'false') toggle.click();
  return hist.innerText.slice(0, 260);
})()`);
log('6. история:', JSON.stringify(history));
await sleep(300);
const historyAfter = await evaluate(`(() => {
  const sections = [...document.querySelectorAll('section')];
  const hist = sections.find(s => s.getAttribute('aria-label') === 'История обработок');
  return hist ? hist.innerText.slice(0, 260) : 'no-history-section';
})()`);
log('6b. история после раскрытия:', JSON.stringify(historyAfter));

// 6. Проверяем вкладки результата (Правки) и наличие кнопок
const controls = await evaluate(`(() => {
  const sections = [...document.querySelectorAll('section')];
  const res = sections.find(s => s.getAttribute('aria-label') === 'Результат');
  const tabs = res ? [...res.querySelectorAll('[role="tab"]')].map(t => t.textContent.trim()) : [];
  const hasCopy = res ? /Копировать/.test(res.innerText) : false;
  const hasDownload = res ? /Скачать/.test(res.innerText) : false;
  return JSON.stringify({ tabs, hasCopy, hasDownload });
})()`);
log('7. вкладки/кнопки результата:', controls);

const ok = resultText.includes('Привет, мир!') && (historyAfter.includes('Привет') || history.includes('Привет'));
log(ok ? 'E2E OK' : 'E2E FAIL');
ws.close();
chrome.kill();
process.exit(ok ? 0 : 1);