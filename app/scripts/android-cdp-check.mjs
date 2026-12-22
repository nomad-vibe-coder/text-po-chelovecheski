/**
 * Проверка Android-приложения на эмуляторе/устройстве через WebView CDP.
 * Требуется: adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
 * Использование: node scripts/android-cdp-check.mjs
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

// На мобильной ширине экран может быть на вкладке «История» — переключаемся на «Работа».
await evaluate(`(() => {
  const workTab = [...document.querySelectorAll('[role="tab"]')].find(t => t.textContent.trim() === 'Работа');
  if (workTab) workTab.click();
  return workTab ? 'switched-to-work' : 'no-work-tab';
})()`);
await sleep(500);

const initial = await evaluate(`JSON.stringify({
  title: document.title,
  w: window.innerWidth, h: window.innerHeight,
  sections: [...document.querySelectorAll('section')].map(s => s.getAttribute('aria-label')),
  hasTextarea: !!document.querySelector('textarea'),
  tabs: [...document.querySelectorAll('[role="tab"]')].map(t => t.textContent.trim()),
  buttons: [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean).slice(0, 12),
  overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
})`);
console.log('1. экран:', initial);

// офлайн (только если сейчас онлайн — иначе клик переключит обратно в онлайн)
const headerMode = await evaluate(`(() => {
  const h = document.querySelector('header');
  return h ? h.innerText : '';
})()`);
if (headerMode.includes('Онлайн')) {
  await evaluate(`(() => { const t = [...document.querySelectorAll('[role="tab"]')].find(t => t.textContent.trim()==='Офлайн'); if (t) t.click(); })()`);
  await sleep(300);
}
console.log('0. режим в шапке:', headerMode.replace(/\\n/g, ' ').slice(0, 60));

// ввод текста
await evaluate(`(() => {
  const ta = document.querySelector('textarea');
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, 'Привет  ,мир! Это  тест   на андроид.');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(300);

// запуск обработки
await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => /Обработать/i.test(b.textContent)); if (b) b.click(); })()`);

let resultText = '';
for (let i = 0; i < 40; i++) {
  await sleep(250);
  resultText = await evaluate(`(() => {
    const s = [...document.querySelectorAll('section')].find(s => s.getAttribute('aria-label') === 'Результат');
    return s ? s.innerText : '';
  })()`);
  if (resultText.includes('Привет, мир!')) break;
}
console.log('2. результат:', resultText.replace(/\\n/g, ' | ').slice(0, 200));

// история (на мобильной ширине вкладка «История»)
const histBefore = await evaluate(`(() => {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const histTab = tabs.find(t => t.textContent.trim() === 'История');
  if (histTab) histTab.click();
  return histTab ? 'clicked' : 'no-history-tab';
})()`);
await sleep(500);
const histText = await evaluate(`(() => {
  const s = [...document.querySelectorAll('section')].find(s => s.getAttribute('aria-label') === 'История обработок');
  return s ? s.innerText.slice(0, 200) : 'no-history-section';
})()`);
console.log('3. история:', histBefore, '→', JSON.stringify(histText));

const ok = resultText.includes('Привет, мир!') && histText.includes('Привет');
console.log(ok ? 'ANDROID CDP OK' : 'ANDROID CDP FAIL');
ws.close();
process.exit(ok ? 0 : 1);