// 画面確認用：Chrome を裏で開き、大きさ・タッチを指定して操作・撮影する小さな道具（追加の部品なし）。
// 使い方の例は docs/mobile-review-guide.md を見る。
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open(url, { width = 375, height = 812, mobile = true, dpr = 2, offline = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sakaba-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws0 = await new Promise((res, rej) => {
    let out = '';
    proc.stderr.on('data', (d) => { out += d; const m = out.match(/ws:\/\/\S+/); if (m) res(m[0]); });
    proc.on('exit', () => rej(new Error('Chrome を開けない: ' + out)));
    setTimeout(() => rej(new Error('Chrome が応答しない')), 20000).unref();
  });
  const port = new URL(ws0).port;
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let n = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++n; const t = setTimeout(() => { waiting.delete(id); rej(new Error(`Chrome が60秒応答しない: ${method}`)); }, 60000); t.unref(); waiting.set(id, [(v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }]); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable');
  await send('Runtime.enable');
  const size = async (w, h, m = mobile) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: m });
    await send('Emulation.setTouchEmulationEnabled', { enabled: m, maxTouchPoints: 5 });
  };
  await size(width, height);
  if (mobile) await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  if (offline) await send('Network.enable');
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, replMode: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const touch = (type, x, y, id = 0) => send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  const page = {
    send, js, size, errors, sleep,
    async goto(u) { await send('Page.navigate', { url: u }); await sleep(400); },
    async until(expr, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr).catch(() => false)) return true; await sleep(60); } throw new Error('待ち時間切れ: ' + expr); },
    async shot(path, clip) { const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) }); writeFileSync(path, Buffer.from(r.data, 'base64')); },
    async tap(x, y) { await touch('touchStart', x, y); await touch('touchEnd', x, y); },
    /** 本物のタッチで、(x,y) から (dx,dy) へはじく */
    async flick(x, y, dx, dy) { await touch('touchStart', x, y); if (dx || dy) { await touch('touchMove', x + dx / 2, y + dy / 2); await touch('touchMove', x + dx, y + dy); } await touch('touchEnd', x + dx, y + dy); },
    async key(k) { const text = k.length === 1 ? k : k === 'Enter' ? '\r' : undefined; await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); },
    async close() { ws.close(); proc.kill(); await sleep(300); try { rmSync(dir, { recursive: true, force: true }); } catch { /* 使用中なら残す */ } },
  };
  await page.goto(url);
  return page;
}
