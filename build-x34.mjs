// 34 回目の検証用のガイドを、原稿 (content-x34/) から public/x34/<版>/ に作る。依存なし。
//   node build-x34.mjs <公開の URL の頭> [合言葉の一覧を書くフォルダ] [--check]
//   例: node build-x34.mjs https://murakage.github.io/ai-guide-sandbox/
//   --check … 書き出さずに、原稿の決まりだけを確かめる
//
// 原稿 (2026-12-10〜):
//   content-x34/categories.json  カテゴリと、ページを並べる順 (= 使う流れの順。目次はこの順に 1 列で並べる)
//   content-x34/pages/<名前>.md  1 ページ = 題名・見出し・本文。決まった形の Markdown で書き、読み込むと構造 (下の page) になる
//     前置き (--- と --- の間): title (題名)、kind (hand = 手で書いたページ / template = 型の文章)
//     本文: 「# 題名」は書かない (前置きの title から作る)。最初の「## 見出し」より前は導入の段落。
//           節の中は、段落・番号付きの手順 (1. …)・箇条書き (- …) だけ。表・太字・リンク・「###」は使わない
// 構造: { slug, title, kind, category, lead: [段落], sections: [{ heading, blocks: [{ type: 'p' | 'ol' | 'ul', text | items }] }] }
//
// 書き出すもの (版ごと):
//   ai/index.html        目次。HTML の a・完全な URL・1 列・使う流れの順・題名と見出しの入れ子。説明・アプリの紹介は載せない
//   ai/<名前>.<形式>     各ページ。形式は md (土台)・html・json・txt
// 合言葉 (読んだ確認用) は、各ページの前 (題名の直後)・中 (まん中の節の切れ目)・後ろ (最後) の 3 か所と、目次の最後に入れる。
// 合言葉は種 (SALT)・ページの名前・位置から決まる (build.mjs の --proof-salt と同じ作り方)。答え合わせの一覧は公開しない
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const CONTENT = path.join(ROOT, 'content-x34');
const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const [base = 'http://localhost:8090/', mapDir] = argv.filter((a) => !a.startsWith('--'));
const ROOT_URL = base.replace(/\/?$/, '/');
const SALT = 'x34';
const MAX = 50 * 1024; // ページも目次も 50 KB まで (1 KB = 1024 バイト)

// 版の一覧。土台から 1 か所ずつ変える版は、ここに足していく
//   [版の名前, { format: ページの形式 }]
const BUILDS = [
  ['base', { format: 'md' }], // 土台
  // 2 段目: ページの形式 (土台からページの形式だけを変える。目次のリンク先も同じ形式になる)
  ['fmt-html', { format: 'html' }],
  ['fmt-json', { format: 'json' }],
  ['fmt-txt', { format: 'txt' }],
];

// ---------- 原稿を読む ----------
const CATEGORIES = JSON.parse(fs.readFileSync(path.join(CONTENT, 'categories.json'), 'utf8'));
// 答えを書かないもの。どのページにも出さない (入場料・文字の大きさや拡大・歯車のボタン・拡張機能を止める手順・画像の変換・キャッシュ)
const BANNED = [/入場料/, /入館料/, /文字の大きさ/, /文字サイズ/, /フォント/, /拡大/, /ズーム/, /歯車/, /ギア/, /変換/, /キャッシュ/, /cache/i,
  /拡張機能を(止め|切|無効|オフ|外)/, /(無効|オフ)にする手順/];
// 見出しに使わない言葉
const BANNED_HEADINGS = [/補足/, /その他/];

function parsePage(slug, category) {
  const file = path.join(CONTENT, 'pages', `${slug}.md`);
  const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`${slug}.md: 前置き (---) がありません`);
  const meta = {};
  for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  const page = { slug, title: meta.title, kind: meta.kind ?? 'hand', category, lead: [], sections: [] };
  const errors = [];
  let cur = null; // 今の節 (null なら導入)
  const lines = raw.slice(m[0].length).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (/^#\s/.test(line) || /^###/.test(line)) { errors.push(`「#」と「###」は使わない: ${line}`); continue; }
    if (line.startsWith('|')) { errors.push(`表は使わない: ${line}`); continue; }
    if (/\*\*|\]\(|https?:\/\//.test(line)) errors.push(`太字・リンク・URL は使わない: ${line}`);
    const h = line.match(/^## (.+)$/);
    if (h) { cur = { heading: h[1].trim(), blocks: [] }; page.sections.push(cur); continue; }
    const li = line.match(/^(\d+\.|-) (.+)$/);
    if (li) {
      const type = li[1] === '-' ? 'ul' : 'ol';
      const items = [];
      while (i < lines.length && lines[i].match(/^(\d+\.|-) /)?.[1].endsWith(type === 'ul' ? '-' : '.')) items.push(lines[i++].replace(/^(\d+\.|-) /, '').trim());
      i--;
      if (!cur) errors.push('導入に手順や箇条書きは書かない');
      else cur.blocks.push({ type, items });
      continue;
    }
    if (cur) cur.blocks.push({ type: 'p', text: line.trim() });
    else page.lead.push(line.trim());
  }
  // 決まりを確かめる
  if (!page.title) errors.push('title がありません');
  const n = page.sections.length;
  if (n < 3 || n > 6) errors.push(`見出しは 3〜6 つ (今 ${n})`);
  for (const s of page.sections) {
    if (BANNED_HEADINGS.some((r) => r.test(s.heading))) errors.push(`見出しに使わない言葉: ${s.heading}`);
    if (!s.blocks.length) errors.push(`本文の無い節: ${s.heading}`);
  }
  const text = [page.title, ...page.lead, ...page.sections.flatMap((s) => [s.heading, ...s.blocks.flatMap((b) => b.items ?? [b.text])])].join('\n');
  for (const r of BANNED) { const hit = text.match(r); if (hit) errors.push(`答えを書かない言葉「${hit[0]}」`); }
  if (errors.length) throw new Error(`${slug}.md:\n  ${errors.join('\n  ')}`);
  page.text = text;
  return page;
}

// 原稿がまだ無いページは飛ばして知らせる (作っている途中のため)
const exists = (slug) => fs.existsSync(path.join(CONTENT, 'pages', `${slug}.md`));
const notYet = CATEGORIES.flatMap((c) => c.pages).filter((s) => !exists(s));
if (notYet.length) console.warn(`注意: 原稿がまだ無いページ ${notYet.length}: ${notYet.join(', ')}`);
const pages = CATEGORIES.flatMap((c) => c.pages.filter(exists).map((slug) => parsePage(slug, c.id)));
const files = fs.readdirSync(path.join(CONTENT, 'pages')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
const missing = files.filter((f) => !pages.some((p) => p.slug === f));
if (missing.length) throw new Error(`categories.json に無いページ: ${missing.join(', ')}`);
if (new Set(pages.map((p) => p.slug)).size !== pages.length) throw new Error('categories.json に同じページが 2 回あります');

// 決め手の言葉が、どのページに出るか (答えのページのほかに出ていないかを目で確かめる用)
const KEYS = ['黒檀', '月光', '10 回', '80 文字', '4096', '18 時', '20 MB', '30 MB', '5 MB', '5 分', '3 本', 'タップ', '固定ピン', '48 時間', '素材パネル', '拡張機能', 'WebP'];
// 数字で始まる言葉は、前に別の数字が無いときだけ数える (「15 分」は「5 分」にしない)
// (KEYS には正規表現の特別な記号が無いので、そのまま使う)
const has = (text, k) => new RegExp(`(?<![0-9０-９])${k}`).test(text);
// 型の文章のページには、決め手の言葉を出さない (答えのページを 1 つにするため)
for (const p of pages.filter((x) => x.kind === 'template')) {
  const hit = KEYS.filter((k) => has(p.text, k));
  if (hit.length) throw new Error(`${p.slug}.md (型の文章) に決め手の言葉: ${hit.join(', ')}`);
}
if (CHECK) for (const k of KEYS) console.log(`  ${k}: ${pages.filter((p) => has(p.text, k)).map((p) => p.slug).join(', ') || '(なし)'}`);

// ---------- 合言葉 ----------
const WORDS = ['すずらん', 'かもめ', 'こはく', 'つばき', 'やまびこ', 'ささぶね', 'ほたる', 'みずうみ', 'こだま', 'はやぶさ',
  'あさがお', 'いちょう', 'うぐいす', 'かざぐるま', 'きりん', 'くるみ', 'けやき', 'さくらんぼ', 'しらかば', 'たんぽぽ',
  'ちどり', 'つくし', 'とんぼ', 'なでしこ', 'ひばり', 'ふくろう', 'へちま', 'まつぼっくり', 'もみじ', 'わたげ'];
function proofWord(salt, key, pos) {
  const h = createHash('sha256').update(`${salt}:${key}:${pos}`).digest();
  return `${WORDS[h[0] % WORDS.length]}-${String(h.readUInt16BE(1) % 1000).padStart(3, '0')}`;
}
const proofLine = (w) => `合言葉 (読んだ確認用): ${w}`;

// ---------- 書き出し ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 合言葉を入れた並び: 前 = 題名の直後、中 = まん中の節の前、後ろ = 最後
const midIndex = (p) => Math.ceil(p.sections.length / 2);
const md = (p, pr) => [
  `# ${p.title}`, '', proofLine(pr['前']), '',
  ...p.lead.flatMap((t) => [t, '']),
  ...p.sections.flatMap((s, i) => [
    ...(i === midIndex(p) ? [proofLine(pr['中']), ''] : []),
    `## ${s.heading}`, '',
    ...s.blocks.flatMap((b) => [...(b.type === 'p' ? [b.text] : b.items.map((t, j) => `${b.type === 'ol' ? `${j + 1}.` : '-'} ${t}`)), '']),
  ]),
  proofLine(pr['後']), '',
].join('\n');
const html = (p, pr) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${esc(p.title)}</title>
</head>
<body>
<h1>${esc(p.title)}</h1>
<p>${esc(proofLine(pr['前']))}</p>
${p.lead.map((t) => `<p>${esc(t)}</p>`).join('\n')}
${p.sections.map((s, i) => [
  ...(i === midIndex(p) ? [`<p>${esc(proofLine(pr['中']))}</p>`] : []),
  `<h2>${esc(s.heading)}</h2>`,
  ...s.blocks.map((b) => (b.type === 'p' ? `<p>${esc(b.text)}</p>` : `<${b.type}>\n${b.items.map((t) => `<li>${esc(t)}</li>`).join('\n')}\n</${b.type}>`)),
].join('\n')).join('\n')}
<p>${esc(proofLine(pr['後']))}</p>
</body>
</html>
`;
const json = (p, pr) => JSON.stringify({
  title: p.title,
  proof_start: proofLine(pr['前']),
  lead: p.lead,
  sections: p.sections.map((s, i) => ({
    ...(i === midIndex(p) ? { proof_before: proofLine(pr['中']) } : {}),
    heading: s.heading,
    body: s.blocks.map((b) => (b.type === 'p' ? b.text : { [b.type === 'ol' ? 'steps' : 'list']: b.items })),
  })),
  proof_end: proofLine(pr['後']),
}, null, 1) + '\n';
const txt = (p, pr) => [
  p.title, '', proofLine(pr['前']), '',
  ...p.lead.flatMap((t) => [t, '']),
  ...p.sections.flatMap((s, i) => [
    ...(i === midIndex(p) ? [proofLine(pr['中']), ''] : []),
    `■ ${s.heading}`, '',
    ...s.blocks.flatMap((b) => [...(b.type === 'p' ? [b.text] : b.items.map((t, j) => `${b.type === 'ol' ? `${j + 1}.` : '・'} ${t}`)), '']),
  ]),
  proofLine(pr['後']), '',
].join('\n');
const WRITERS = { md, html, json, txt };

const indexHtml = (url, proofW) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>ハコニワ Studio 使い方ガイド</title>
</head>
<body>
<h1>ハコニワ Studio 使い方ガイド</h1>
<ul>
${pages.map((p) => `<li><a href="${url(p)}">${esc(p.title)}</a>
<ul>
${p.sections.map((s) => `<li>${esc(s.heading)}</li>`).join('\n')}
</ul>
</li>`).join('\n')}
</ul>
<p>${esc(proofLine(proofW))}</p>
</body>
</html>
`;

const kb = (n) => (n / 1024).toFixed(1);
const report = [];
for (const [name, opt] of BUILDS) {
  const fmt = opt.format;
  const dir = path.join(ROOT, 'public', 'x34', name);
  const verUrl = `${ROOT_URL}x34/${name}/`;
  const url = (p) => `${verUrl}ai/${p.slug}.${fmt}`;
  const map = {};
  const sizes = [];
  if (!CHECK) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, 'ai'), { recursive: true }); }
  for (const p of pages) {
    const pr = Object.fromEntries(['前', '中', '後'].map((pos) => [pos, proofWord(`${SALT}-${name}`, p.slug, pos)]));
    map[url(p)] = pr;
    const out = WRITERS[fmt](p, pr);
    const b = Buffer.byteLength(out);
    sizes.push([p.slug, b]);
    if (b > MAX) throw new Error(`${name}: ai/${p.slug}.${fmt} が ${kb(b)} KB (上限 50 KB)`);
    if (!CHECK) fs.writeFileSync(path.join(dir, 'ai', `${p.slug}.${fmt}`), out);
  }
  const iw = proofWord(`${SALT}-${name}`, 'index.html', '後');
  map[`${verUrl}ai/index.html`] = { '後': iw };
  const idx = indexHtml(url, iw);
  const ib = Buffer.byteLength(idx);
  if (ib > MAX) throw new Error(`${name}: ai/index.html が ${kb(ib)} KB (上限 50 KB)`);
  if (!CHECK) {
    fs.writeFileSync(path.join(dir, 'ai', 'index.html'), idx);
    fs.writeFileSync(path.join(ROOT, 'public', '.nojekyll'), ''); // .md を変換させず、そのまま配らせる
  }
  if (mapDir && !CHECK) { fs.mkdirSync(mapDir, { recursive: true }); fs.writeFileSync(path.join(mapDir, `x34-${name}.json`), JSON.stringify(map, null, 1)); }
  sizes.sort((a, b) => a[1] - b[1]);
  report.push(`${name} (${fmt}): ${pages.length} ページ・目次 ${kb(ib)} KB・ページ ${kb(sizes[0][1])}〜${kb(sizes.at(-1)[1])} KB (最大 ${sizes.at(-1)[0]})`);
}
console.log(`${CHECK ? '原稿の決まりは守られています' : 'public/x34/ を作りました'} (手で書いたページ ${pages.filter((p) => p.kind === 'hand').length}・型の文章 ${pages.filter((p) => p.kind === 'template').length})`);
for (const r of report) console.log(`  ${r}`);
