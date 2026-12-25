window.__x35 = (() => {
/*CONFIG*/
const G = AI === 'gpt';
if (location.host.includes('chatgpt') !== G) throw new Error('AI が違うタブ');
const prompt = (c, q) => TPL.replace('@@Q@@', () => Q[q][0]).replace('@@SCREEN@@', () => Q[q][1]).replace('@@TOC@@', () => `https://murakage.github.io/ai-guide-sandbox/${c.b}/ai/index.html`);
// 巡ごとに、条件 × 問題を決まった乱数でまぜる。1 つの巡を終えてから次へ
function rowsOf(round) {
  let seed = 3500 + round;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const rows = CONDS.filter((c) => c.rounds >= round).flatMap((c) => c.qs.map((q) => ({ id: `${c.id}.${q}.${round}`, prompt: prompt(c, q) })));
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows;
}
const rowsAll = () => Array.from({ length: Math.max(...CONDS.map((c) => c.rounds)) }, (_, i) => rowsOf(i + 1)).flat();
let worker = null, wid = 0; const waits = new Map();
try { worker = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>{setTimeout(()=>postMessage(e.data.id),e.data.ms)}'], { type: 'text/javascript' }))); worker.onmessage = (e) => { const r = waits.get(e.data); waits.delete(e.data); r && r(); }; } catch (e) { worker = null; }
const sleep = (ms) => new Promise((r) => { if (!worker) return setTimeout(r, ms); const id = ++wid; waits.set(id, r); worker.postMessage({ id, ms }); });
const vis = (x) => [...document.querySelectorAll(x)].find((e) => e.offsetParent !== null) || null;
const vmain = () => [...document.querySelectorAll('main')].find((m) => m.offsetParent !== null) || document.querySelector('main');
const ED = G ? '#prompt-textarea, .ProseMirror[contenteditable="true"]' : '.ProseMirror[contenteditable="true"]';
const BUSY = (G ? '[data-testid="stop-button"]' : '[data-is-streaming="true"]') + ', button[aria-label^="Stop"], button[aria-label*="停止"]';
const SEND = G ? '[data-testid="send-button"], button[aria-label="Send"], button[aria-label="Send prompt"], button[aria-label="送信"]' : 'button[aria-label="Send message"], button[aria-label*="送信"]';
const EX = 'button[aria-label="Exit incognito"], button[aria-label="シークレットモードを終了"]', INC = 'a[aria-label="Use incognito"], a[aria-label="シークレットモードを使用"]';
let lastSent = '';
const count = () => G ? (vmain()?.querySelectorAll('button[aria-label="Copy"]').length ?? 0) : document.querySelectorAll('[data-is-streaming]').length;
const text = () => {
  if (!G) return [...document.querySelectorAll('[data-is-streaming]')].map((x) => x.innerText).join('\n');
  const t = vmain()?.innerText ?? '', i = lastSent ? t.lastIndexOf(lastSent) : -1;
  return (i >= 0 ? t.slice(i + lastSent.length) : t).split('ChatGPT can make mistakes')[0].trim().replace(/^(Show (more|less)\s*)?(Analyzed\s*)?(ChatGPT said:\s*)?/, '');
};
async function newChat() {
  if (!G) {
    const ex = document.querySelector(EX);
    if (ex) { ex.click(); for (let i = 0; i < 20 && count(); i++) await sleep(500); }
    let inc; for (let i = 0; i < 20 && !(inc = document.querySelector(INC)); i++) await sleep(500);
    if (!inc) return false; inc.click();
    for (let i = 0; i < 30; i++) { await sleep(500); if (document.querySelector(EX) && vis(ED) && !count()) { await sleep(1000); return true; } }
    return false;
  }
  history.pushState({}, '', '/?temporary-chat=true'); dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  for (let i = 0; i < 40; i++) { await sleep(500); if (vis(ED) && count() === 0) { await sleep(1000); return true; } }
  return false;
}
async function send(s) {
  const e = vis(ED); if (!e) return false;
  lastSent = s.trim().split('\n').pop().trim();
  e.focus(); document.execCommand('selectAll'); document.execCommand('delete'); document.execCommand('insertText', false, s);
  await sleep(1000);
  for (let i = 0; i < 20; i++) { const b = vis(SEND); if (b && !b.disabled) { b.click(); return true; } await sleep(500); }
  return false;
}
const NORESP = /No response from ChatGPT|Something went wrong/, LIMIT = /usage limit|Usage credits|Stopped by|reached your|上限に達し|quick check to keep/i;
async function waitAnswer() {
  const t0 = Date.now(); let last = '', stable = 0;
  while (Date.now() - t0 < 600000) {
    await sleep(3000);
    if (G && NORESP.test(document.body.innerText.slice(-2000))) throw new Error('noresp');
    if (G && location.pathname.includes('local-chatgpt') && Date.now() - t0 > 120000) throw new Error('noresp');
    if (count() > 0 && !vis(BUSY)) {
      const x = text();
      if (x === last && x.length > 20) { if (++stable >= 2) { if (x.length < 400 && LIMIT.test(x)) throw new Error('limit'); return x; } } else stable = 0;
      last = x;
    }
  }
  throw new Error('noanswer');
}
async function loggedIn() {
  if (!G) return !location.pathname.startsWith('/login');
  if (location.pathname.startsWith('/uc/')) return false;
  try { return !!(await fetch('/api/auth/session').then((r) => r.json())).user; } catch (e) { return true; }
}
const state = { running: false, done: 0, err: 0, cur: null, msg: '', gap: GAP }, keyOf = (r) => `__x35r:${AI}:${r.id}`;
async function ask(r) {
  const t0 = Date.now();
  if (!(await newChat())) throw new Error('newChat');
  if (!(await send(r.prompt))) throw new Error('send');
  const a = await waitAnswer();
  const links = [...new Set([...((G ? vmain() : document)?.querySelectorAll('a[href*="ai-guide-sandbox"]') ?? [])].map((x) => x.href))];
  return { a, links, ms: Date.now() - t0, at: new Date().toISOString() };
}
// 上限の表示が出たら止める。続けて 5 回失敗したときも止める (回り続けて送り直さないように)
async function run() {
  if (state.running) return; state.running = true; window.__x35stop = false; let bad = 0;
  outer: for (let pass = 0; pass < 3; pass++) for (const r of rowsAll()) {
    if (localStorage.getItem(keyOf(r))) continue;
    if (window.__x35stop) { state.msg = 'stopped'; break outer; }
    if (!(await loggedIn())) { state.msg = 'logged out'; break outer; }
    state.cur = r.id;
    try { localStorage.setItem(keyOf(r), JSON.stringify(await ask(r))); state.done++; bad = 0; }
    catch (e) {
      state.err++; state.msg = `${r.id}: ${e.message} ${new Date().toTimeString().slice(0, 5)}`;
      if (e.message === 'limit' || LIMIT.test(document.body.innerText.slice(-2000))) { state.msg += ' LIMIT'; break outer; }
      if (++bad >= 5) { state.msg += ' 5 回続けて失敗'; break outer; }
      if (e.message === 'noresp') state.gap = Math.min(480000, state.gap * 2);
    }
    await sleep(state.gap);
  }
  state.running = false; state.cur = null;
}
const status = () => { const all = rowsAll(), has = all.filter((r) => localStorage.getItem(keyOf(r))).length; return JSON.stringify({ ...state, saved: has, all: all.length, vis: document.visibilityState }); };
const dump = () => JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith(`__x35r:${AI}:`)).map((k) => [k.split(':').slice(2).join(':'), JSON.parse(localStorage.getItem(k))])));
return { run, status, dump, ask, rowsAll };
})();
