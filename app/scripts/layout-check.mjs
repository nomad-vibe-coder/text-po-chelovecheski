/**
 * Проверка вёрстки через Chrome DevTools Protocol:
 * запускает headless Chrome, открывает приложение и измеряет
 * переполнение по горизонтали, видимость элементов и состояние.
 * Использование: node scripts/layout-check.mjs <url> <width> <height>
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const url = process.argv[2] ?? 'http://localhost:4173/';
const width = Number(process.argv[3] ?? 390);
const height = Number(process.argv[4] ?? 844);
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9223;

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--remote-debugging-port=${port}`,
    `--window-size=${width},${height}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForTarget() {
  for (let i = 0; i < 40; i++) {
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

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: 2,
  mobile: width < 600,
});
await send('Page.navigate', { url });
await sleep(3500);

const expr = `(() => {
  const de = document.documentElement;
  const header = document.querySelector('header');
  const sections = [...document.querySelectorAll('section')].map(s => s.getAttribute('aria-label'));
  const buttons = [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean);
  const textarea = document.querySelector('textarea');
  const overflowEls = [...document.querySelectorAll('body *')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.right > window.innerWidth + 1 && r.width > 0;
  }).slice(0, 8).map(el => ({ tag: el.tagName, cls: el.className?.toString?.().slice(0, 40), right: Math.round(el.getBoundingClientRect().right) }));
  return JSON.stringify({
    innerWidth: window.innerWidth,
    scrollWidth: de.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    horizontalOverflow: de.scrollWidth > window.innerWidth + 1,
    title: document.title,
    headerHeight: header ? Math.round(header.getBoundingClientRect().height) : null,
    sections,
    buttonsCount: buttons.length,
    hasTextarea: !!textarea,
    textareaHeight: textarea ? Math.round(textarea.getBoundingClientRect().height) : null,
    overflowEls,
    font: getComputedStyle(document.body).fontFamily,
    bg: getComputedStyle(document.body).backgroundColor,
  });
})()`;
const result = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(result.result?.result?.value ?? JSON.stringify(result));
ws.close();
chrome.kill();
process.exit(0);