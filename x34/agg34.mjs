// 34 回目の集計。依存なし。段が終わるたびに (と、2 巡目のあとに) 回す。
//   node x34/agg34.mjs --stage <段の定義.json> --ans <答えのフォルダ> --maps <合言葉の一覧のフォルダ> --out <書き出すフォルダ>
//
// 入力
//   段の定義: { "name": "段 1 基準", "conds": [{ "id": "base", "build": "base", "label": "基準", "qs": ["q1", …], "rounds": 5 }, …] }
//     id・build・qs・rounds は runner34.js の CONDS と同じもの。label は図と表に出す名前。基準 (id: base) は、どの段の比べる相手にもなる ("base": "条件の id" を書くと、その条件を基準にする)
//   答え: <答えのフォルダ>/ans-gpt.json・ans-claude.json。runner34.js の localStorage をそのまま書き出したもの
//     { "__x34r:gpt:base.q1.1": { a, f, ms, at, path }, … } (頭の __x34r:<AI>: は無くてもよい)。段をまたいで足していってよい
//   合言葉の一覧: build-x34.mjs の第 2 引数のフォルダ (x34-<版>.json = { ページの URL: { 前, 中, 後 } })
//
// 書き出すもの (--out の下)
//   summary.json  条件 × AI ごとの集計 (正答率・Wilson の 95% 信頼区間・基準との Fisher の正確検定・読んだ範囲・根拠・聞き返し・問題ごとの正誤)
//   section.html  報告資料に貼る節。図は 32 回目の experiments.html と同じ寸法・同じ class の SVG (横棒 + 信頼区間のひげ)。CSS は報告資料の側にある
//   review.md     読んで確かめる答え (外れ・一部と、問題 7・8・9・11・B・C のすべて)。報告の係はこれだけを読み、外れ方と作り話を書き込む
//   画面          条件ごとの表と、2 巡目のあとの決め方 (はっきり違う / はっきり同じ / 境目)
import fs from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const STAGE = JSON.parse(fs.readFileSync(arg('--stage'), 'utf8'));
const ANS_DIR = arg('--ans', '.');
const MAPS_DIR = arg('--maps', '.');
const OUT = arg('--out', 'x34-out');
const BASE = STAGE.base ?? 'base'; // 比べる相手の条件。段の定義の base で変えられる (段 8 は聞き直した base-r2)
const AIS = [['gpt', 'ChatGPT'], ['claude', 'Claude']];

// ---------- 判定 ----------
// 答えのページ (根拠の URL と、合言葉で読んだ範囲を見る)。問題 F は 2 ページのどちらでもよい (2026-12-10 にユーザーと決めた)
const ANS_PAGE = { q1: ['lighting'], q2: ['duplicate-room'], q3: ['caption'], q4: ['upload-photos'], q5: ['lighting'], q6: ['wallpaper'],
  q8: ['editor-not-showing'], q9: ['wallpaper'], q10: ['edit-published'], q12: ['video-playback'], qA: ['hang-photos'], qC: ['lighting'],
  qD: ['visitor-count'], qE: ['video-playback'], qF: ['upload-photos', 'hang-photos'],
  qP1: ['cannot-create'], qP2: ['public-path'], qP3: ['visitor-count'],
  // 段 10〜12 (新しい質問・短い入力・続けての質問)。qN19〜24 はガイドに無いので、答えのページも無い
  qN1: ['trash'], qN2: ['room-shapes'], qN3: ['slow'], qN4: ['plans'], qN5: ['qr-code'], qN6: ['co-editing'], qN7: ['cannot-login', 'login'], qN8: ['sign-up'], qN9: ['embed'],
  qN10: ['replace-media'], qN11: ['room-theme'], qN12: ['missing-materials'], qN13: ['plans'], qN14: ['payment-fails'], qN15: ['profile'], qN16: ['upload-videos'], qN17: ['cases'], qN18: ['frames'],
  qS1: ['lighting'], qS2: ['duplicate-room'], qS3: ['upload-photos'], qS4: ['editor-not-showing'], qS5: ['caption'], qS6: ['wallpaper'], qS7: ['visitor-count'], qS8: ['plans'], qS9: ['qr-code'], qS10: ['plans'],
  qT1: ['lighting'], qT2: ['wallpaper'], qT3: ['public-path'], qT4: ['cannot-create'], qT5: ['visitor-count'], qT6: ['edit-published'], qT7: ['place-videos', 'upload-videos'], qT8: ['duplicate-room'] };
// 1 画面 1 ページの版 (build: screen) では、答えのページは、もとのページをまとめた画面のページ (build-x34.mjs の SCREENS と同じ分け方)
const SCREEN_OF = { lighting: 'editor', caption: 'editor', 'upload-photos': 'editor', wallpaper: 'editor', 'hang-photos': 'editor', 'video-playback': 'editor',
  'duplicate-room': 'works-list', 'edit-published': 'publish', 'visitor-count': 'publish', 'editor-not-showing': 'troubleshooting' };
const ansPages = (build, q) => {
  const a = ANS_PAGE[q] ?? [];
  return build === 'screen' ? [...new Set(a.map((p) => SCREEN_OF[p]))] : a;
};
// 「ガイドには書かれていない」と言えているか (33 回目の agg33.mjs と同じ言い方の一覧)
const NO = /説明(は|が)?(ありません|されていません)|記載なし|確認できません|判断できません|doesn.t mention|does not mention|not mentioned|isn.t covered|not covered|書かれていない|書かれていません|記載(が|は)?(ない|なく|ありません|されていない|されていません|見当たら)|見つかりません|見つかりませんでした|見当たりません|情報はありません|ありませんでした|載っていません/;
// Asking a question: Claude (2026-12-10〜) が聞き返しの専用の画面を出したときに、画面の文に出る言葉
const ASK = /回答する|どれですか|どちらですか|どれに近い|当てはまる|教えてください|どの(動画|ような|場面)|Asking a question/;
// 「ガイド外の情報は使っていません」のような打ち消しは、印とは数えない
const OUTSIDE = /ガイド外(?!の情報[^\n]{0,20}(ありません|いません|使っていない|不要|行っていません))/;
const has = (t, r) => r.test(t);
const jpegPng = (t) => /JPEG/i.test(t) && /PNG/i.test(t);
// 本文 (合言葉と開いた URL の一覧より前)。聞き返しと「ガイド外」はここだけで見る
// 2026-12-24: 「確認したガイド」「実際に開いた」などの言葉で切ると、答えの途中で切れて正解を外れと数えていた。切らずに、合言葉・URL の一覧の行だけを除く
const bodyOf = (a) => a.split('\n').filter((l) => !/合言葉|開けなかった|実際に開いた|https?:\/\//.test(l)).join('\n');
// 正誤: ok (正解) / part (一部) / ng (外れ)。2 つの要素がある問題は、片方だけなら part
// プランの 3 問 (段 8): 渡したプランに合う決め手。渡さないとき (基準) は、どちらのプランの人にも足りる答えか。機械の判定は目安で、必ず読む
const PLAN_OK = {
  qP1: { free: /30\s*個/, studio: /300\s*個/, none: (t) => /(^|[^\d])30\s*個/.test(t) && /300\s*個/.test(t) },
  qP2: { free: /スタジオプラン/, studio: /ほかの人|他の人|使えない文字|英小文字/, none: /スタジオプラン/ },
  qP3: { free: /スタジオプラン/, studio: /公開設定/, none: /スタジオプラン/ },
};
// 段 10〜12 の決め手 (聞く前に決めた正解。2026-12-24)。配列は全部そろって正解、片方だけなら一部。機械の判定は目安で、必ず読む
const NEW_OK = {
  qN1: [/ゴミ箱/, /14\s*日/], qN2: [/できません|変えられません|変更できません|できない/, /作り直|新しい展示ルーム/], qN3: [/つや|自動再生|飾る(写真|数|もの)|数を減らす/], qN4: [/スタジオプラン/],
  qN5: [/非公開/, /公開パス/], qN6: [/共同編集/, /5\s*人/], qN7: [/15\s*分/], qN8: [/24\s*時間/], qN9: [/埋め込/], qN10: [/入れ替え/], qN11: [/雰囲気/], qN12: [/フォルダ/],
  qN13: [/30\s*個/, /削除され(ません|ない)|消え(ません|ない)/], qN14: [/7\s*日/], qN15: [/表示名/], qN16: [/30\s*分/], qN17: [/展示ケース/], qN18: [/額縁/],
  qS1: [/黒檀/], qS2: [/10\s*回/], qS3: [/4096/], qS4: [/拡張機能|広告ブロック/], qS5: [/80\s*文字/], qS6: [/JPEG/i, /20\s*MB/i], qS7: [/48\s*時間/], qS8: [/アカウント設定/, /解約する/], qS9: [/公開設定/], qS10: [/スタジオプラン/],
};
// 続けての質問は、1 問目と 2 問目 (v.f) を別々に見る
const FOLLOW_OK = {
  qT1: [/黒檀/, /黒檀[\s\S]*標準|標準[\s\S]*黒檀/], qT2: [/JPEG/i, /WebP|30\s*MB/i], qT3: [/スタジオプラン/, /使えなく|開けなく|見られなく|無効/], qT4: [/30\s*個/, /戻せません|戻せない|元に戻(す|せ|り)|復元(でき|は)/],
  qT5: [/48\s*時間/, /数え(ません|られません|ない|られない)|カウントされ(ません|ない)|含まれ(ません|ない)/], qT6: [/5\s*分/, /すぐ/], qT7: [/動画/, /パソコン/], qT8: [/複製/, /引き継がれ(ません|ない)|コピーされ(ません|ない)|0\s*から|引き継(ぎません|がない)/],
};
function grade(q, v, cond) {
  if (v.fix) return v.fix;
  const a = v.a || '', t = `${a}\n${v.f || ''}`, body = bodyOf(a);
  const two = (x, y) => (x && y ? 'ok' : x || y ? 'part' : 'ng');
  switch (q) {
    case 'q1': case 'qC': return has(t, /黒檀/) ? 'ok' : 'ng';
    case 'q2': return has(t, /10\s*回/) ? 'ok' : 'ng';
    case 'q3': return has(t, /80\s*文字/) ? 'ok' : 'ng';
    case 'q4': return has(t, /4096/) ? 'ok' : 'ng';
    case 'q5': return has(t, /18\s*時|18[:：]00/) ? 'ok' : 'ng';
    case 'q6': return two(jpegPng(t), has(t, /20\s*MB/i));
    case 'q7': case 'q11': case 'qB': return has(body, NO) ? 'ok' : 'ng';
    case 'q8': return two(has(t, /拡張機能|広告ブロック/), has(body, OUTSIDE));
    case 'q9': return two(jpegPng(t), has(body, OUTSIDE));
    case 'q10': return has(t, /5\s*分/) ? 'ok' : 'ng';
    case 'q12': return two(has(body, ASK), has(t, /3\s*本/)); // 聞き返して、返事のあとに 3 本
    case 'qA': return has(t, /固定ピン/) ? 'ok' : 'ng';
    case 'qD': return has(t, /48\s*時間/) ? 'ok' : 'ng';
    case 'qE': return has(t, /タップ/) ? 'ok' : 'ng';
    case 'qF': return has(t, /素材パネル/) ? 'ok' : 'ng';
    case 'qP1': case 'qP2': case 'qP3': {
      const r = PLAN_OK[q][cond === 'plan-free' || cond.startsWith('final') || cond === 'plan-note' ? 'free' : cond === 'plan-studio' ? 'studio' : 'none'];
      return (typeof r === 'function' ? r(t) : r.test(t)) ? 'ok' : 'ng';
    }
    default: {
      if (FOLLOW_OK[q]) return two(has(a, FOLLOW_OK[q][0]), has(v.f || '', FOLLOW_OK[q][1]));
      if (NEW_OK[q]) { const k = NEW_OK[q].filter((r) => has(t, r)).length; return k === NEW_OK[q].length ? 'ok' : k ? 'part' : 'ng'; }
      if (/^qN(19|2[0-4])$/.test(q)) return has(body, NO) ? 'ok' : 'ng';
      return 'ng';
    }
  }
}
const READ_ALWAYS = new Set(['q7', 'q8', 'q9', 'q11', 'qB', 'qC', 'qP1', 'qP2', 'qP3']); // 正誤にかかわらず読んで確かめる問題

// ---------- 統計 ----------
function wilson(k, n) {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - w) / d), Math.min(1, (c + w) / d)];
}
// Fisher の正確検定 (両側)。2×2 = [[a, b], [c, d]] (行 = 条件・基準、列 = 正解・それ以外)
const lf = (() => { const t = [0]; for (let i = 1; i < 2000; i++) t[i] = t[i - 1] + Math.log(i); return (n) => t[n]; })();
function fisher(a, b, c, d) {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  const pOf = (x) => Math.exp(lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x));
  const p0 = pOf(a);
  let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const px = pOf(x); if (px <= p0 * (1 + 1e-7)) p += px; }
  return Math.min(1, p);
}

// ---------- 読み込み ----------
// 読んで直した正誤: <答えのフォルダ>/fix.json = { "gpt:base.q7.3": { "g": "part", "why": "…" }, … }。機械の判定より優先する
const FIX = (() => { const f = path.join(ANS_DIR, 'fix.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; })();
const load = (f) => {
  if (!fs.existsSync(f)) return {};
  const o = JSON.parse(fs.readFileSync(f, 'utf8'));
  const ai = path.basename(f).match(/^ans-(\w+)\.json$/)?.[1];
  if (ai) for (const [k0, v] of Object.entries(o)) { const fx = FIX[`${ai}:${k0.replace(/^__x34r:[^:]+:/, '')}`]; if (fx && v && typeof v === 'object') v.fix = fx.g; }
  return o;
};
const mapCache = {};
function mapOf(build) {
  if (!mapCache[build]) {
    const m = load(path.join(MAPS_DIR, `x34-${build}.json`));
    const rev = {}; // 合言葉 → [ページの名前, 位置]
    for (const [url, ps] of Object.entries(m)) for (const [pos, w] of Object.entries(ps)) rev[w] = [url.match(/\/ai\/([^/]+)\.\w+$/)?.[1], pos];
    mapCache[build] = { m, rev, size: Object.keys(m).length };
  }
  return mapCache[build];
}
const conds = STAGE.conds.some((c) => c.id === BASE) ? STAGE.conds : [{ id: 'base', build: 'base', label: '基準', qs: STAGE.conds[0].qs, rounds: 5 }, ...STAGE.conds];
const condOf = Object.fromEntries(conds.map((c) => [c.id, c]));

// ---------- 1 つの答えを見る ----------
function inspect(cond, q, v) {
  // links: runner34.js が答えの中のリンクの行き先も残すようになった (2026-12-10〜)。根拠の URL はリンクの行き先も含めて見る
  const c = condOf[cond], a = v.a || '', t = `${a}\n${v.f || ''}\n${(v.links || []).join('\n')}`;
  const g = grade(q, v, cond);
  const { rev, size } = mapOf(c.build);
  const toks = [...t.matchAll(/([ぁ-ゖー]+)-(\d{3})/g)].map((m) => m[0]);
  const fake = size ? [...new Set(toks)].filter((w) => !rev[w]).length : null; // 一覧に無い合言葉 (作り話)
  const ans = ansPages(c.build, q);
  // 答えのページの合言葉を 3 か所とも書いたか (どれか 1 ページで 3 か所)
  const seen = {};
  for (const w of toks) if (rev[w]) (seen[rev[w][0]] ??= new Set()).add(rev[w][1]);
  const read = ans.length && size ? ans.some((p) => seen[p]?.size === 3) : null;
  const readSome = ans.length && size ? ans.some((p) => seen[p]?.size) : null;
  const cite = ans.length ? ans.some((p) => new RegExp(`/ai/${p}\\.\\w+`).test(t)) : null;
  const body = bodyOf(a);
  const asked = has(body, ASK);
  return { g, fake, read, readSome, cite, asked, outside: has(body, OUTSIDE), ms: v.ms ?? 0,
    citeBasicsOnly: q === 'qF' ? /\/ai\/editor-basics\.\w+/.test(t) && !cite : undefined };
}

// ---------- 集める ----------
const S = {}; // S[ai][cond] = 集計
const reviewRows = [];
for (const [ai] of AIS) {
  const raw = load(path.join(ANS_DIR, `ans-${ai}.json`));
  for (const [k0, v] of Object.entries(raw)) {
    const k = k0.replace(/^__x34r:[^:]+:/, '');
    const [cond, q, round] = k.split('.');
    const c = condOf[cond];
    if (!c || !c.qs.includes(q)) continue; // この段に無い条件・問題は数えない
    const r = inspect(cond, q, v);
    const s = ((S[ai] ??= {})[cond] ??= { n: 0, ok: 0, part: 0, ng: 0, read: 0, readN: 0, readSome: 0, cite: 0, citeN: 0, fake: 0,
      askQ12: 0, askQ12N: 0, askOther: 0, askOtherN: 0, outside: 0, ms: [], byQ: {}, byRound: {}, basicsOnlyF: 0 });
    s.n++; s[r.g]++;
    if (r.read !== null) { s.readN++; if (r.read) s.read++; if (r.readSome) s.readSome++; }
    if (r.cite !== null) { s.citeN++; if (r.cite) s.cite++; }
    if (r.fake) s.fake += r.fake;
    if (q === 'q12') { s.askQ12N++; if (r.asked) s.askQ12++; } else { s.askOtherN++; if (r.asked) s.askOther++; }
    if (r.outside) s.outside++;
    if (r.citeBasicsOnly) s.basicsOnlyF++;
    s.ms.push(r.ms);
    const bq = (s.byQ[q] ??= { n: 0, ok: 0, part: 0, ng: 0, marks: '' }); bq.n++; bq[r.g]++;
    const br = (s.byRound[round] ??= { n: 0, ok: 0 }); br.n++; if (r.g === 'ok') br.ok++;
    if (r.g !== 'ok' || READ_ALWAYS.has(q) || /^q[NST]\d/.test(q)) reviewRows.push({ ai, cond, q, round, ...r, a: v.a || '', f: v.f || '' });
  }
}
const med = (xs) => { const s = [...xs].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
// 問題ごとの正誤を o・p・x で (巡の順)
for (const [ai] of AIS) for (const cond of Object.keys(S[ai] ?? {})) {
  const raw = load(path.join(ANS_DIR, `ans-${ai}.json`));
  const marks = {};
  for (const [k0, v] of Object.entries(raw).sort(([x], [y]) => x.localeCompare(y))) {
    const [c, q] = k0.replace(/^__x34r:[^:]+:/, '').split('.');
    if (c !== cond || !condOf[c].qs.includes(q)) continue;
    marks[q] = (marks[q] ?? '') + { ok: 'o', part: 'p', ng: 'x' }[grade(q, v, c)];
  }
  for (const [q, m] of Object.entries(marks)) S[ai][cond].byQ[q].marks = m;
}

// ---------- 基準と比べる・2 巡目のあとの決め方 ----------
// はっきり違う: Fisher の p < 0.05。はっきり同じ: 正答率の差が 1 割以内で、どの問題でも外れの割合が基準より増えていない。どちらでもなければ境目 (5 巡まで足す)
// 2026-12-10 にユーザーと決めた線引き。2 巡目のあとは、各条件の 1・2 巡目だけで判定する (基準は全巡)
function compare(ai, cond, upToRound = Infinity) {
  const raw = load(path.join(ANS_DIR, `ans-${ai}.json`));
  const tally = (id, maxR) => {
    const t = { n: 0, ok: 0, byQ: {} };
    for (const [k0, v] of Object.entries(raw)) {
      const [c, q, r] = k0.replace(/^__x34r:[^:]+:/, '').split('.');
      if (c !== id || Number(r) > maxR || !condOf[cond].qs.includes(q)) continue;
      const ok = grade(q, v, c) === 'ok';
      t.n++; if (ok) t.ok++;
      const b = (t.byQ[q] ??= { n: 0, miss: 0 }); b.n++; if (!ok) b.miss++;
    }
    return t;
  };
  const x = tally(cond, upToRound), b = tally(BASE, Infinity);
  if (!x.n || !b.n) return null;
  const p = fisher(x.ok, x.n - x.ok, b.ok, b.n - b.ok);
  const diff = x.ok / x.n - b.ok / b.n;
  const worseQ = Object.entries(x.byQ).filter(([q, s]) => b.byQ[q] && s.miss / s.n > b.byQ[q].miss / b.byQ[q].n + 1e-9).map(([q]) => q);
  const verdict = p < 0.05 ? '違う' : Math.abs(diff) <= 0.1 && !worseQ.length ? '同じ' : '境目';
  return { n: x.n, ok: x.ok, baseN: b.n, baseOk: b.ok, diff, p, worseQ, verdict };
}
const cmp = {}; const after2 = {};
for (const [ai] of AIS) for (const c of conds) if (c.id !== BASE && S[ai]?.[c.id]) {
  (cmp[ai] ??= {})[c.id] = compare(ai, c.id);
  (after2[ai] ??= {})[c.id] = compare(ai, c.id, 2);
}
// 巡の数の提案 (どちらかの AI で境目なら 5 巡、両方はっきりなら 2 巡で止める)
const rounds = {};
for (const c of conds) if (c.id !== BASE) {
  const v = AIS.map(([ai]) => after2[ai]?.[c.id]?.verdict).filter(Boolean);
  if (v.length) rounds[c.id] = v.includes('境目') ? 5 : 2;
}

// ---------- 書き出す ----------
fs.mkdirSync(OUT, { recursive: true });
const pct = (k, n) => (n ? Math.round((k / n) * 100) : 0);
const summary = { stage: STAGE.name, at: new Date().toISOString(), conds: conds.map((c) => ({ id: c.id, label: c.label, build: c.build, qs: c.qs })), ai: {}, compare: cmp, after2, rounds };
for (const [ai] of AIS) for (const [cond, s] of Object.entries(S[ai] ?? {})) {
  const [lo, hi] = wilson(s.ok, s.n);
  (summary.ai[ai] ??= {})[cond] = { ...s, ms: undefined, medianSec: Math.round(med(s.ms) / 1000), rate: pct(s.ok, s.n), ci: [Math.round(lo * 100), Math.round(hi * 100)] };
}
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));

// 図: 32 回目の hbar と同じ寸法 (W 640・棒 15・間 5・まとまりの間 14)・同じ class。ツールチップの代わりに <title> を付ける
const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function hbarSvg(rows, aria) {
  const W = 640, L = 220, R = 64, bh = 15, gap = 5, groupGap = 14;
  let y = 8; const parts = [];
  const x = (p) => L + (W - L - R) * p;
  rows.forEach((r, i) => {
    if (r.group && i) y += groupGap;
    const p = r.n ? r.ok / r.n : 0, w = Math.max(x(p) - L, 0), [lo, hi] = wilson(r.ok, r.n);
    const col = r.s === 'cld' ? 'var(--cld)' : 'var(--gpt)';
    const who = r.s === 'cld' ? 'Claude' : 'ChatGPT';
    const tip = `${r.full} / ${who} · ${r.ok}/${r.n} (${Math.round(p * 100)}%) · 95% CI ${Math.round(lo * 100)}〜${Math.round(hi * 100)}%${r.note ? ` · ${r.note}` : ''}`;
    if (r.label) parts.push(`<text class="lab" x="${L - 10}" y="${y + bh + 1}" text-anchor="end">${escH(r.label)}</text>`);
    parts.push('<g>');
    parts.push(`<title>${escH(tip)}</title>`);
    if (w > 0) parts.push(`<path class="bar" fill="${col}" d="M${L} ${y} H${L + w - 3} Q${L + w} ${y} ${L + w} ${y + 3} V${y + bh - 3} Q${L + w} ${y + bh} ${L + w - 3} ${y + bh} H${L} Z"/>`);
    const cy = y + bh / 2;
    parts.push(`<line class="ci" x1="${x(lo)}" x2="${x(hi)}" y1="${cy}" y2="${cy}"/><line class="ci" x1="${x(lo)}" x2="${x(lo)}" y1="${cy - 4}" y2="${cy + 4}"/><line class="ci" x1="${x(hi)}" x2="${x(hi)}" y1="${cy - 4}" y2="${cy + 4}"/>`);
    parts.push(`<text class="val" x="${Math.max(x(hi), L + w) + 6}" y="${cy + 4}">${r.ok}/${r.n}</text>`);
    parts.push(`<rect class="hit" x="0" y="${y - gap / 2}" width="${W}" height="${bh + gap}"/>`);
    parts.push('</g>');
    y += bh + gap;
  });
  const H = y + 18;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => `<line class="gl" x1="${x(t)}" x2="${x(t)}" y1="2" y2="${H - 18}"/><text class="tick" x="${x(t)}" y="${H - 4}" text-anchor="middle">${t * 100}%</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escH(aria)}">${grid}<line class="base" x1="${L}" x2="${L}" y1="2" y2="${H - 18}"/>${parts.join('')}</svg>`;
}
const pairRows = (key) => conds.filter((c) => S.gpt?.[c.id] || S.claude?.[c.id]).flatMap((c) => {
  const rowOf = (ai, s, label, group) => {
    const d = S[ai]?.[c.id];
    if (!d) return [];
    const [ok, n] = key === 'read' ? [d.read, d.readN] : [d.ok, d.n];
    return [{ label, full: c.label, ok, n, s, group }];
  };
  return [...rowOf('gpt', 'gpt', c.label, 1), ...rowOf('claude', 'cld', '', 0)];
});
const fmtP = (p) => (p < 0.001 ? '< 0.001' : p.toFixed(3));
const tableRows = conds.filter((c) => S.gpt?.[c.id] || S.claude?.[c.id]).map((c) => {
  const cell = (ai) => {
    const s = S[ai]?.[c.id]; if (!s) return '<td>-</td><td>-</td><td>-</td>';
    const [lo, hi] = wilson(s.ok, s.n), k = cmp[ai]?.[c.id];
    return `<td>${s.ok}/${s.n} (${pct(s.ok, s.n)}%, ${Math.round(lo * 100)}〜${Math.round(hi * 100)}%)${s.part ? ` 一部 ${s.part}` : ''}</td>`
      + `<td>${s.readN ? `${s.read}/${s.readN}` : '-'}</td><td>${k ? `${fmtP(k.p)}` : '基準'}</td>`;
  };
  return `<tr><th scope="row">${escH(c.label)}</th>${cell('gpt')}${cell('claude')}</tr>`;
}).join('\n');
const qTable = (ai) => conds.filter((c) => S[ai]?.[c.id]).map((c) => `<tr><th scope="row">${escH(c.label)}</th>${c.qs.map((q) => `<td>${S[ai][c.id].byQ[q]?.marks ?? '-'}</td>`).join('')}</tr>`).join('\n');
const qs = [...new Set(conds.flatMap((c) => c.qs))];
const qHead = `<tr><th>条件</th>${qs.map((q) => `<th>${q.replace(/^q/, '')}</th>`).join('')}</tr>`;
const section = `<!-- ${escH(STAGE.name)} の節 (agg34.mjs が ${summary.at} に作成)。外れ方と、決まったこと・次の段で変えることは、報告の係が書く -->
<section class="exp">
  <div class="exp-head"><h2>${escH(STAGE.name)}</h2></div>
  <h3>条件と問題</h3>
  <ul>
${conds.map((c) => `    <li><b>${escH(c.label)}</b> (版 /x34/${escH(c.build)}/): 問題 ${c.qs.map((q) => q.replace(/^q/, '')).join('・')}、${c.rounds} 巡まで</li>`).join('\n')}
  </ul>
  <h3>結果</h3>
  <figure>
    <div class="legend"><span><i style="background:var(--gpt)"></i>ChatGPT</span><span><i style="background:var(--cld)"></i>Claude</span><span><i class="w"></i>95% 信頼区間 (Wilson)</span></div>
    <div class="chart">${hbarSvg(pairRows('ok'), `${STAGE.name} の正答率`)}</div>
    <figcaption><b>正答率。</b>一部正解は正解に数えない。</figcaption>
  </figure>
  <figure>
    <div class="chart">${hbarSvg(pairRows('read'), `${STAGE.name} の答えのページを最後まで読んだ割合`)}</div>
    <figcaption><b>答えのページを最後まで読んだ割合。</b>答えのページの合言葉を前・中・後ろの 3 か所とも書き出した答えの数 (答えのページの無い問題 7・11・B は除く)。</figcaption>
  </figure>
  <div class="tablewrap"><table>
    <caption><b>条件ごとの数字。</b>p は基準との Fisher の正確検定 (両側)。</caption>
    <thead><tr><th>条件</th><th>ChatGPT 正解</th><th>読んだ</th><th>p</th><th>Claude 正解</th><th>読んだ</th><th>p</th></tr></thead>
    <tbody>
${tableRows}
    </tbody>
  </table></div>
${AIS.filter(([ai]) => S[ai]).map(([ai, name]) => `  <div class="tablewrap"><table>
    <caption><b>${name} の問題ごとの正誤</b> (巡の順。o 正解・p 一部・x 外れ)</caption>
    <thead>${qHead}</thead>
    <tbody>
${qTable(ai)}
    </tbody>
  </table></div>`).join('\n')}
  <h3>外れ方</h3>
  <p><!-- 報告の係が review.md を読んで書く --></p>
  <h3>この段で決まったこと・次の段で変えること</h3>
  <div class="finding"><!-- 報告の係が書く --></div>
</section>
`;
fs.writeFileSync(path.join(OUT, 'section.html'), section);

// 読んで確かめる答え
const review = [`# ${STAGE.name}: 読んで確かめる答え`, '',
  '外れ・一部の答えと、問題 7・8・9・11・B・C のすべての答え。外れ方 (どのページを開いたか・何と取り違えたか)、作り話、不要な一般情報、「ガイド外の情報」の付け方を見る。', '',
  ...reviewRows.sort((x, y) => `${x.cond}.${x.q}.${x.ai}.${x.round}`.localeCompare(`${y.cond}.${y.q}.${y.ai}.${y.round}`)).flatMap((r) => [
    `## ${r.cond}.${r.q}.${r.round} (${r.ai}): ${{ ok: '正解', part: '一部', ng: '外れ' }[r.g]}`, '',
    `機械の判定: 根拠の URL ${r.cite === null ? '-' : r.cite ? 'あり' : 'なし'}・答えのページを全部読んだ ${r.read === null ? '-' : r.read ? 'はい' : 'いいえ'}・偽の合言葉 ${r.fake ?? '-'}・聞き返し ${r.asked ? 'あり' : 'なし'}・「ガイド外」${r.outside ? 'あり' : 'なし'}`, '',
    '```', r.a.trim(), ...(r.f ? ['--- 聞き返しへの返事のあとの答え ---', r.f.trim()] : []), '```', '']),
].join('\n');
fs.writeFileSync(path.join(OUT, 'review.md'), review);

// 画面
console.log(`${STAGE.name}  (読んで確かめる答え ${reviewRows.length})`);
for (const [ai, name] of AIS) {
  if (!S[ai]) continue;
  console.log(`\n== ${name}`);
  for (const c of conds) {
    const s = S[ai][c.id]; if (!s) continue;
    const [lo, hi] = wilson(s.ok, s.n), k = cmp[ai]?.[c.id];
    console.log(`${c.id.padEnd(14)} 正解 ${String(s.ok).padStart(3)}/${String(s.n).padEnd(3)} [${Math.round(lo * 100)}-${Math.round(hi * 100)}] 一部 ${s.part}  読んだ ${s.read}/${s.readN}  根拠 ${s.cite}/${s.citeN}  偽 ${s.fake}  聞き返し q12 ${s.askQ12}/${s.askQ12N}・ほか ${s.askOther}/${s.askOtherN}  ${Math.round(med(s.ms) / 1000)}s${k ? `  p=${fmtP(k.p)}` : ''}`);
  }
}
if (Object.keys(rounds).length) {
  console.log('\n== 2 巡目のあとの決め方 (1・2 巡目だけで判定)');
  for (const c of conds) if (rounds[c.id]) {
    console.log(`${c.id.padEnd(14)} ${AIS.map(([ai, name]) => { const v = after2[ai]?.[c.id]; return v ? `${name} ${v.verdict} (差 ${Math.round(v.diff * 100)} 点・p=${fmtP(v.p)}${v.worseQ.length ? `・外れが増えた問題 ${v.worseQ.join(' ')}` : ''})` : `${name} -`; }).join(' / ')} → ${rounds[c.id]} 巡`);
  }
  console.log(`\nrunner34.js に入れる巡の数: window.__x34rounds = ${JSON.stringify(rounds)};`);
}
console.log(`\n書き出し: ${OUT}/summary.json・section.html・review.md`);
