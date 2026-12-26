// localStorage がいっぱいのときの、答えの置き場所 (12/26)。前の答えは localStorage に残したまま、新しい答えだけを IndexedDB に書く
// 使い方: claude.ai/new の画面で、この全文を貼って実行する (文字列からの実行は CSP で止まるため)
await (async () => {
  if (window.__x35?.status && JSON.parse(window.__x35.status()).running) return 'もう動いている';
  const db = await new Promise((ok, ng) => { const q = indexedDB.open('x35', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
  const st = (m) => db.transaction('kv', m).objectStore('kv');
  const p = (q) => new Promise((ok, ng) => { q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
  const [ks, vs] = [await p(st('readonly').getAllKeys()), await p(st('readonly').getAll())];
  const mem = new Map(ks.map((k, i) => [k, vs[i]]));
  window.__x35S = {
    get: (k) => mem.get(k) ?? localStorage.getItem(k),
    put: async (k, v) => { await p(st('readwrite').put(v, k)); mem.set(k, v); },
    lock: new Map(),
    // 両方の置き場所の答えを合わせて返す
    dump: (re) => Object.fromEntries([...new Set([...Object.keys(localStorage), ...mem.keys()])].filter((k) => k.startsWith('__x35r:claude:') && re.test(k.slice(14))).map((k) => [k.slice(14), JSON.parse(window.__x35S.get(k))])),
  };
})();
const S = window.__x35S;
window.__x35 = (() => {
const C = () => JSON.parse(S.get('__x35cfg'));
const promptOf = (o, c, q) => o.TPL.replace('@@Q@@', () => o.Q[q][0]).replace('@@SCREEN@@', () => o.Q[q][1]).replace('@@TOC@@', () => `https://murakage.github.io/ai-guide-sandbox/${c.b}/ai/index.html`);
function rowsOf(o, round) {
  let seed = 3500 + round;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const rows = o.CONDS.filter((c) => c.rounds >= round).flatMap((c) => c.qs.map((q) => ({ id: `${c.id}.${q}.${round}`, prompt: promptOf(o, c, q) })));
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows;
}
const rowsAll = () => { const o = C(); return Array.from({ length: Math.max(...o.CONDS.map((c) => c.rounds)) }, (_, i) => rowsOf(o, i + 1)).flat(); };
let worker = null, wid = 0; const waits = new Map();
try { worker = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>{setTimeout(()=>postMessage(e.data.id),e.data.ms)}'], { type: 'text/javascript' }))); worker.onmessage = (e) => { const r = waits.get(e.data); waits.delete(e.data); r && r(); }; worker.onerror = () => { worker = null; for (const r of waits.values()) r(); waits.clear(); }; } catch (e) { worker = null; }
const sleep = (ms) => new Promise((r) => { if (!worker) return setTimeout(r, ms); const id = ++wid; waits.set(id, r); worker.postMessage({ id, ms }); });
const vis = (x) => [...document.querySelectorAll(x)].find((e) => e.offsetParent !== null) || null;
const ED = '.ProseMirror[contenteditable="true"]', BUSY = '[data-is-streaming="true"], button[aria-label^="Stop"], button[aria-label*="停止"]', SEND = 'button[aria-label="Send message"], button[aria-label*="送信"]';
const EX = 'button[aria-label="Exit incognito"], button[aria-label="シークレットモードを終了"]', INC = 'a[aria-label="Use incognito"], a[aria-label="シークレットモードを使用"]';
const count = () => document.querySelectorAll('[data-is-streaming]').length;
const text = () => [...document.querySelectorAll('[data-is-streaming]')].map((x) => x.innerText).join('\n');
async function newChat() {
  const ex = document.querySelector(EX);
  if (ex) { ex.click(); for (let i = 0; i < 20 && count(); i++) await sleep(500); }
  let inc; for (let i = 0; i < 20 && !(inc = document.querySelector(INC)); i++) await sleep(500);
  if (!inc) return false; inc.click();
  for (let i = 0; i < 30; i++) { await sleep(500); if (document.querySelector(EX) && vis(ED) && !count()) { await sleep(1000); return true; } }
  return false;
}
async function send(s) {
  const e = vis(ED); if (!e) return false;
  e.focus(); document.execCommand('selectAll'); document.execCommand('delete'); document.execCommand('insertText', false, s);
  await sleep(1000);
  for (let i = 0; i < 20; i++) { const b = vis(SEND); if (b && !b.disabled) { b.click(); return true; } await sleep(500); }
  return false;
}
const LIMIT = /usage limit|Usage credits|Stopped by|reached your|上限に達し|quick check to keep/i;
async function waitAnswer() {
  const t0 = Date.now(); let last = '', stable = 0;
  while (Date.now() - t0 < 600000) {
    await sleep(3000);
    if (count() > 0 && !vis(BUSY)) {
      const x = text();
      if (x === last && x.length > 20) { if (++stable >= 2) { if (x.length < 400 && LIMIT.test(x)) throw new Error('limit'); return x; } } else stable = 0;
      last = x;
    }
  }
  throw new Error('noanswer');
}
const state = { running: false, done: 0, err: 0, cur: null, msg: '' }, keyOf = (r) => `__x35r:claude:${r.id}`;
async function ask(r) {
  const t0 = Date.now();
  if (!(await newChat())) throw new Error('newChat');
  if (!(await send(r.prompt))) throw new Error('send');
  const a = await waitAnswer();
  const links = [...new Set([...document.querySelectorAll('a[href*="ai-guide-sandbox"]')].map((x) => x.href))];
  return { a, links, ms: Date.now() - t0, at: new Date().toISOString() };
}
async function run() {
  if (state.running) return; state.running = true; window.__x35stop = false; let bad = 0;
  outer: for (let pass = 0; pass < 40; pass++) { const todo = rowsAll().filter((r) => !S.get(keyOf(r))); if (!todo.length) break; for (const r of todo) {
    if (window.__x35stop) { state.msg = 'stopped'; break outer; }
    if (location.pathname.startsWith('/login')) { state.msg = 'logged out'; break outer; }
    state.cur = r.id;
    try { await S.put(keyOf(r), JSON.stringify(await ask(r))); state.done++; bad = 0; }
    catch (e) {
      state.err++; state.msg = `${r.id}: ${e.message} ${new Date().toTimeString().slice(0, 5)}`;
      if (e.message === 'limit' || LIMIT.test(document.body.innerText.slice(-2000))) { state.msg += ' LIMIT'; break outer; }
      if (++bad >= 5) { state.msg += ' 5 bad'; break outer; }
    }
    await sleep(C().GAP);
  } }
  state.running = false; state.cur = null;
}
const status = () => { const all = rowsAll(); return JSON.stringify({ ...state, saved: all.filter((r) => S.get(keyOf(r))).length, all: all.length, vis: document.visibilityState }); };
return { run, status, ask, rowsAll };
})();
window.__x35.run(); window.__x35.status() + JSON.parse(S.get('__x35cfg')).GAP
