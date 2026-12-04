import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9223;
const profile = mkdtempSync(join(tmpdir(), 'pt-ui-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(250);
  }
  throw new Error(`Cannot reach ${url}`);
}

const targets = await getJson(`http://127.0.0.1:${PORT}/json/list`);
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no page target');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let nextId = 0;
const pending = new Map();
const pageErrors = [];
const consoleErrors = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id) {
    const slot = pending.get(msg.id);
    if (!slot) return;
    pending.delete(msg.id);
    if (msg.error) slot.reject(new Error(JSON.stringify(msg.error)));
    else slot.resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    pageErrors.push(msg.params.exceptionDetails?.exception?.description || 'exception');
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  }
};

function send(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || 'evaluate failed');
  }
  return res.result.value;
}

async function waitFor(expression, label, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(expression)) return;
    } catch {}
    await sleep(200);
  }
  throw new Error(`Timeout waiting for ${label}`);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});

await send('Page.navigate', { url: 'http://localhost:5173/login' });
await waitFor(`document.readyState === 'complete' && !!document.querySelector('input[type=email]')`, 'login form');

const setter = `function setValue(el, value) {
  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}`;

await evaluate(`(() => {
  ${setter}
  setValue(document.querySelector('input[type=email]'), 'n1@demo.local');
  setValue(document.querySelector('input[type=password]'), 'Demo123!');
  return true;
})()`);
await evaluate(`(() => {
  const form = document.querySelector('form');
  const btn = [...document.querySelectorAll('button')].find((b) => b.type === 'submit');
  if (btn) btn.click(); else form?.requestSubmit();
  return true;
})()`);

await waitFor(`location.pathname !== '/login'`, 'login redirect', 25000);
await send('Page.navigate', { url: 'http://localhost:5173/emploi-du-temps' });
await waitFor(
  `document.body.innerText.includes('Nouvelle séance') && !document.querySelector('.MuiDialog-root')`,
  'timetable page',
  25000,
);

await evaluate(`(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Nouvelle séance'));
  btn.click();
  return true;
})()`);
await waitFor(`!!document.querySelector('.MuiDialog-root')`, 'session dialog');

await evaluate(`(() => {
  ${setter}
  const inputs = [...document.querySelectorAll('.MuiDialog-root input')];
  const date = inputs.find((i) => i.type === 'date');
  const time = inputs.filter((i) => i.type === 'time');
  setValue(date, '2026-08-17');
  setValue(time[0], '09:00');
  setValue(time[1], '10:30');
  return { date: date.value, times: time.map((t) => t.value) };
})()`);

await waitFor(
  `(() => {
    const btn = [...document.querySelectorAll('.MuiDialog-root button')].find((b) => b.textContent.includes('Créer le brouillon'));
    return !!btn && !btn.disabled;
  })()`,
  'enabled create button',
  25000,
);
const submitInfo = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('.MuiDialog-root button')].find((b) => b.textContent.includes('Créer le brouillon'));
  btn.click();
  return { label: btn.textContent, disabled: btn.disabled };
})()`);
console.log('SUBMIT', JSON.stringify(submitInfo));

try {
  await waitFor(
    `document.body.innerText.includes('Créneaux libres proposés')`,
    'conflict suggestions',
    25000,
  );
} catch (error) {
  const text = await evaluate(`document.querySelector('.MuiDialog-root')?.innerText || document.body.innerText`);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const failPath = join(tmpdir(), 'opencode', `session-suggestions-fail-${Date.now()}.png`);
  writeFileSync(failPath, Buffer.from(shot.data, 'base64'));
  console.log('FAILED_DIALOG_TEXT_START');
  console.log(text);
  console.log('FAILED_DIALOG_TEXT_END');
  console.log('FAILED_SCREENSHOT', failPath);
  console.log('PAGE_ERRORS', JSON.stringify(pageErrors));
  console.log('CONSOLE_ERRORS', JSON.stringify(consoleErrors));
  ws.close();
  chrome.kill();
  process.exit(1);
}

const dialogText = await evaluate(`document.querySelector('.MuiDialog-root').innerText`);
const suggestionButtons = await evaluate(
  `[...document.querySelectorAll('.MuiDialog-root button')].map((b) => b.textContent.trim()).filter((t) => /\\d{2}:\\d{2}/.test(t))`,
);

const shot = await send('Page.captureScreenshot', { format: 'png' });
const shotPath = join(tmpdir(), 'opencode', `session-suggestions-${Date.now()}.png`);
writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));

console.log('DIALOG_TEXT_START');
console.log(dialogText);
console.log('DIALOG_TEXT_END');
console.log('SUGGESTION_BUTTONS', JSON.stringify(suggestionButtons));
console.log('PAGE_ERRORS', JSON.stringify(pageErrors));
console.log('CONSOLE_ERRORS', JSON.stringify(consoleErrors));
console.log('SCREENSHOT', shotPath);

ws.close();
chrome.kill();
process.exit(0);
