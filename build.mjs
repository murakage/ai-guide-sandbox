// content/*.md (情報源) から公開用のサイトを public/ に作る。依存なし。
//   node build.mjs                       … ローカル確認用 (目次などの URL が http://localhost:8090/ になる)
//   node build.mjs --base https://<ユーザー>.github.io/<リポジトリ>/   … 公開用
//   node build.mjs --content content-big --out public/big --base <公開の URL>/big/   … 10 倍版 (原稿は gen-big.mjs が作る)
//   --bundles            … 検証用: カテゴリごとのまとめ (tags/)・目次のテキスト版 (llms.txt)・全文 (llms-full.txt) も作る。標準のガイドでは作らない
//   --bundle-max 50000   … まとめ 1 つの上限 (バイト)。既定は 200000 (--bundles のときだけ)
//   --proof-salt <文字列> [--proof-map <ファイル>]   … 検証用の合言葉を入れる。答え合わせの一覧は --proof-map に書く
//
// 原稿 1 つから、人向けのサイトと AI 向けのサイトを作る (2026-12-03〜)。手で直すのは原稿 (content/) だけ。
// 作るもの:
//   人向け: public/index.html      トップ (原稿の index.md。「ガイドの構成」の表は、全ページの題名・説明から自動で作る)
//           public/<ページ>.html   各ページ (右上に「AI に聞く」メニュー)
//   AI 向け: public/ai/index.html   トップ = 目次 (各ページの .md へのリンクを題名・説明・カテゴリつきで)
//           public/ai/<ページ>.md  各ページの Markdown 版 (「出典」の行は付けない。根拠の URL はこの .md 自身。2026-12-04)
//   public/pages.json      ページの一覧 (題名・説明・カテゴリ)
//   (--bundles のときだけ) public/tags/ カテゴリごとのまとめ、public/llms.txt 目次のテキスト版、public/llms-full.txt 全文
//     llms.txt は 2026-12-07 から標準では作らない。ChatGPT はこの中の URL を開けず (15 回目)、質問文は ai/index.html を渡すため。
//     束の形の質問文 (pagePromptBundles・appPromptBundles) が llms.txt を書くので、検証用の版だけに残す
//   public/app/            ダミーのアプリ (app/ をそのまま写す)
//   public/assets/         共通の CSS と「AI に聞く」の部品
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const CONTENT = path.join(ROOT, arg('--content', 'content'));
const OUT = path.join(ROOT, arg('--out', 'public'));
const BASE = arg('--base', 'http://localhost:8090/').replace(/\/?$/, '/');

// 読んだ確認用の合言葉 (検証用。--proof-salt を渡したときだけ)。
// AI が URL を本当に開いて、どこまで読んだかを確かめるため、各ページの終わりと、束の前・中・後に入れる。
// 合言葉は salt とファイル名から決まる (salt を変えれば全部変わる)。答え合わせ用の一覧は --proof-map に書く (公開しない)
const PROOF_SALT = arg('--proof-salt', '');
const PROOF_MAP = arg('--proof-map', '');
const proofMap = {};
const PROOF_WORDS = ['すずらん', 'かもめ', 'こはく', 'つばき', 'やまびこ', 'ささぶね', 'ほたる', 'みずうみ', 'こだま', 'はやぶさ',
  'あさがお', 'いちょう', 'うぐいす', 'かざぐるま', 'きりん', 'くるみ', 'けやき', 'さくらんぼ', 'しらかば', 'たんぽぽ',
  'ちどり', 'つくし', 'とんぼ', 'なでしこ', 'ひばり', 'ふくろう', 'へちま', 'まつぼっくり', 'もみじ', 'わたげ'];
function proof(file, pos) {
  if (!PROOF_SALT) return [];
  const h = createHash('sha256').update(`${PROOF_SALT}:${file}:${pos}`).digest();
  const word = `${PROOF_WORDS[h[0] % PROOF_WORDS.length]}-${String(h.readUInt16BE(1) % 1000).padStart(3, '0')}`;
  (proofMap[file] ??= {})[pos] = word;
  return ['', `合言葉 (読んだ確認用): ${word}`, ''];
}

const SITE = {
  name: 'ハコニワ Studio',
  summary: '写真や動画を飾った「展示ルーム」を作って Web で公開するツールの利用者ガイド (AI 経由の案内を試すための架空のアプリ)。',
};
// サイドバーと目次に並べる順番。原稿のフォルダに order.json があればそれを使う (10 倍版)
const ORDER_FILE = path.join(CONTENT, 'order.json');
const ORDER = fs.existsSync(ORDER_FILE)
  ? JSON.parse(fs.readFileSync(ORDER_FILE, 'utf8'))
  : ['index', 'getting-started', 'works-list', 'editor', 'publish', 'troubleshooting', 'terminology'];

// ---------- 情報源を読む ----------
function readPage(slug) {
  const raw = fs.readFileSync(path.join(CONTENT, `${slug}.md`), 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = {};
  if (m) for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  const tags = (meta.tags ?? '').split(/[\s,、]+/).filter(Boolean);
  return { slug, title: meta.title ?? slug, description: meta.description ?? '', tags, body: m ? raw.slice(m[0].length) : raw };
}
const pages = ORDER.map(readPage);
// 検証用: --desc <JSON> で、ページの説明 (description) を差し替える ({ "p01": "説明", ... })。
// 説明の書き方の比較用 (20 回目: 問題を知らない人が書いた説明)
const DESC_FILE = arg('--desc', '');
if (DESC_FILE) {
  const d = JSON.parse(fs.readFileSync(path.resolve(ROOT, DESC_FILE), 'utf8'));
  for (const p of pages) if (d[p.slug]) p.description = d[p.slug];
}

// タグ (話題) の定義。label は利用者の言葉で書く (「AI に聞く」のチップにそのまま出る)
const TAGS = JSON.parse(fs.readFileSync(path.join(CONTENT, 'tags.json'), 'utf8'));
for (const p of pages) {
  const unknown = p.tags.filter((t) => !TAGS.some((x) => x.id === t));
  if (unknown.length) throw new Error(`${p.slug}.md: tags.json に無いタグ ${unknown.join(', ')}`);
  if (!p.tags.length) console.warn(`注意: ${p.slug}.md にタグがありません (どの束にも入りません)`);
}

// 「ガイドの構成」の表を原稿から作る。トップの原稿 (index.md) の「<!-- ガイドの構成 (自動) ... -->」の行を、
// 全ページの題名 (人向けのページへのリンク) と説明の表 (カテゴリごと) に置き換える。人向けと AI 向けの両方に入る。
// 以前は表を手で書いていたため、ページを足すと表から漏れた (2026-12-04)
const TOC_MARK = /^<!-- ガイドの構成 \(自動\).*-->$/m;
const cell = (s) => s.replace(/\|/g, '\\|');
const guideTableMd = () => TAGS.map((t) => {
  const ps = pages.filter((p) => p.slug !== 'index' && p.tags[0] === t.id);
  // 表ではなく箇条書きにする (ガイドは表を使わず文章で書く。2026-12-04)
  return ps.length ? [`### ${t.label}`, '', ...ps.map((p) => `- [${cell(p.title)}](${p.slug}.html): ${p.description}`), ''].join('\n') : '';
}).filter(Boolean).join('\n');
for (const p of pages) if (TOC_MARK.test(p.body)) p.body = p.body.replace(TOC_MARK, guideTableMd().trimEnd());

// ---------- 小さな Markdown 変換 (このガイドで使う書き方だけ) ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
}
function headingId(text) { return text.trim().replace(/[\s　]+/g, '-'); }
function toHtml(md) {
  const lines = md.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4}) (.*)$/);
    if (h) { out.push(`<h${h[1].length} id="${esc(headingId(h[2]))}">${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (line.startsWith('```')) {
      const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue;
    }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]).map((c) => `<th>${inline(c)}</th>`).join('');
      const body = rows.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('');
      out.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`); continue;
    }
    if (line.startsWith('> ')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('> ')) buf.push(lines[i++].slice(2));
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`); continue;
    }
    const li = line.match(/^(\d+\.|-) (.*)$/);
    if (li) {
      const tag = li[1] === '-' ? 'ul' : 'ol';
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\d+\.|-) (.*)$/);
        if (!m) break;
        items.push(`<li>${inline(m[2])}</li>`); i++;
      }
      out.push(`<${tag}>${items.join('')}</${tag}>`); continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#|```|\||> |\d+\. |- )/.test(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(''))}</p>`);
  }
  return out.join('\n');
}

// ---------- ページの HTML ----------
function pageHtml(p) {
  // 左の一覧は 2 段の階層: カテゴリ (大見出し) を開くと、そのカテゴリのページが並ぶ。
  // 全ページを平たく並べると、ページが増えたとき長くなりすぎるため (2026-12-04)。今いるページのカテゴリだけ開いておく
  const nav = [`<a href="index.html"${p.slug === 'index' ? ' class="current"' : ''}>トップ</a>`,
    ...TAGS.map((t) => {
      const ps = pages.filter((x) => x.slug !== 'index' && x.tags[0] === t.id);
      if (!ps.length) return '';
      const open = p.slug !== 'index' && p.tags[0] === t.id;
      return `<details${open ? ' open' : ''}><summary>${esc(t.label)}</summary>${ps.map((x) =>
        `<a href="${x.slug}.html"${x.slug === p.slug ? ' class="current"' : ''}>${esc(x.title)}</a>`).join('')}</details>`;
    })].join('');
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)} | ${esc(SITE.name)} ガイド</title>
<meta name="description" content="${esc(p.description)}">
<link rel="alternate" type="text/markdown" href="ai/${p.slug}.md" title="AI 向けの版">
<link rel="stylesheet" href="assets/site.css">
</head>
<body>
<header class="top">
  <a class="brand" href="index.html">🏠 ${esc(SITE.name)} <span>ガイド</span></a>
  <a class="toapp" href="app/">ダミーアプリを開く →</a>
</header>
<div class="layout">
  <nav class="side">${nav}<hr><a href="ai/">AI 向けのページ</a></nav>
  <main>
    <div class="pagebar">
      <a class="mdlink" href="ai/${p.slug}.md">AI 向けの版</a>
      <div class="askmenu" data-ask-page="ai/${p.slug}.md"></div>
    </div>
    <article>${toHtml(p.body)}</article>
  </main>
</div>
<script type="module">
  import { mountPageMenu } from './assets/ask-ai.js';
  mountPageMenu(document.querySelector('.askmenu'));
</script>
</body>
</html>
`;
}

// ---------- 書き出す ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'ai'), { recursive: true });
// AI に渡すファイル (各ページの .md と目次 ai/index.html) の大きさの上限。ページも目次も同じ 50 KB にそろえる (2026-12-07〜)。
// ページ: ChatGPT は 50 KB のページは最後まで読み、70・90 KB のページは 12 回とも最後まで読まなかった (24 回目)。
// 目次: 今の標準の形なら、約 59 KB (リンク 29 でも 126 でも) で ChatGPT 22〜24/24。リンクの数は効かなかった (31 回目)。
//   60 KB を超える目次は今の形では試していないので、上限として扱う。大きさは公開先の URL で作ったファイルそのもので測る
// 1 KB = 1024 バイトで数える (検証に使った「50 KB」版のページは 50.1〜51.0 KB (1000 バイト単位) あり、どれも最後まで読めたため)
const AI_FILE_MAX = 50 * 1024;
const kb = (n) => (n / 1024).toFixed(1);
const overMax = [];
for (const p of pages) {
  fs.writeFileSync(path.join(OUT, `${p.slug}.html`), pageHtml(p));
  // AI 向けの Markdown 版。前置き (front matter) は外す。
  // 2026-12-04: 先頭の「出典 (人向けのページ)」の行は外した。AI 向けを先に完璧にする方針で、根拠の URL はこの .md 自身にする
  // 合言葉 (検証用) は、ページの終わり (後) と、大きいページ (8 KB 以上) では先頭 (前) とまん中の節の切れ目 (中) にも入れる
  // ページの中の、ほかのページへのリンク (getting-started.html など) は、AI 向けの版では .md へのリンクにする。
  // そのままだと ai/ の中の .html を指してしまい、開けない (2026-12-04)
  let body = p.body.trim().replace(/\]\(([\w-]+)\.html(#[^)]*)?\)/g, ']($1.md)');
  if (PROOF_SALT && Buffer.byteLength(body) >= 8000) {
    const lines = body.split('\n');
    const h1 = lines.findIndex((l) => l.startsWith('# '));
    let half = 0, acc = 0, total = Buffer.byteLength(body);
    for (let i = 0; i < lines.length; i++) { if (acc >= total / 2 && lines[i].startsWith('## ')) { half = i; break; } acc += Buffer.byteLength(lines[i]) + 1; }
    if (half) lines.splice(half, 0, ...proof(`${p.slug}.md`, '中'));
    lines.splice(h1 + 1, 0, ...proof(`${p.slug}.md`, '前'));
    body = lines.join('\n');
  }
  const md = [body, ...proof(`${p.slug}.md`, '後')].join('\n') + '\n';
  fs.writeFileSync(path.join(OUT, 'ai', `${p.slug}.md`), md);
  if (Buffer.byteLength(md) > AI_FILE_MAX) overMax.push(`ai/${p.slug}.md (${kb(Buffer.byteLength(md))} KB)`);
}
if (overMax.length) console.warn(`注意: AI 向けのページが ${AI_FILE_MAX / 1024} KB を超えています: ${overMax.join(', ')}`);
// ページの一覧 (「AI に聞く」がページ単位で URL を渡すときに使う)
fs.writeFileSync(path.join(OUT, 'pages.json'), JSON.stringify({ proof: !!PROOF_SALT,
  pages: pages.map((p) => ({ slug: p.slug, title: p.title, description: p.description, tags: p.tags, bytes: Buffer.byteLength(p.body) })) }, null, 1));

// ---------- カテゴリ ----------
// ページの前置きの tags: がカテゴリ。名前 (label) と説明 (hint) は content/tags.json にある

// ---------- まとめ (tags/<タグ>.md)。--bundles のときだけ (8〜11 回目の検証用。標準のガイドでは作らない) ----------
// 2026-12-02: 本番の想定 (30 ページほど) ではページの URL を直接渡す形にしたので、標準ではまとめと全文を作らない。
// 同じタグのページを 1 つにつなげる。AI が 1 回で読み切れるよう、1 つ BUNDLE_MAX バイトまで。
// 超えるときはページの切れ目で分けて tags/<タグ>-1.md, -2.md … にする。
// 「AI に聞く」は tags/index.json を読んで、チップと質問文の URL を作る。
const BUNDLE_MAX = Number(arg('--bundle-max', 200_000)); // ChatGPT は約 190 KB の束の終わりを読めなかった (4 回目)
const bytes = (s) => Buffer.byteLength(s, 'utf8');
const BUNDLE_TOC = process.argv.includes('--bundle-toc');
// まとめの中のページの切れ目に、そのページの AI 向けの URL を書く (2026-12-04 までは人向けの URL を「出典」として書いていた)
function pageBlock(p) { return `<!-- ページ: ${BASE}ai/${p.slug}.md -->\n${p.body.trim()}\n`; }

const BUNDLES = process.argv.includes('--bundles');
// --llms: 目次のテキスト版 (llms.txt) を、まとめ (束) の節なしで作る (32 回目の取り直し: HTML の目次との比較用)
const LLMS = process.argv.includes('--llms');
const tagIndex = [];
if (BUNDLES) fs.mkdirSync(path.join(OUT, 'tags'));
for (const t of BUNDLES ? TAGS : []) {
  const chunks = [[]];
  let size = 0;
  for (const p of pages.filter((x) => x.tags.includes(t.id))) {
    const b = bytes(pageBlock(p));
    if (chunks.at(-1).length && size + b > BUNDLE_MAX) { chunks.push([]); size = 0; }
    chunks.at(-1).push(p);
    size += b;
  }
  const n = chunks.length;
  const names = chunks.map((_, i) => `tags/${t.id}${n > 1 ? `-${i + 1}` : ''}.md`);
  const files = chunks.map((ps, i) => {
    const others = names.filter((_, j) => j !== i).map((f) => `${BASE}${f}`);
    // 合言葉 (検証用): 前はページの一覧の直後、中はまん中のページの切れ目、後は最後
    const blocks = ps.map(pageBlock);
    if (PROOF_SALT && blocks.length > 1) {
      const mid = Math.floor(blocks.length / 2);
      blocks[mid] = [...proof(names[i], '中'), '---', '', blocks[mid]].join('\n');
    }
    const text = [
      `# 話題「${t.label}」のまとめ${n > 1 ? ` (${i + 1}/${n})` : ''}`,
      '',
      `> ${SITE.name} の使い方ガイドから、「${t.label}」(${t.hint}) に関係するページを集めたものです。`,
      ...(n > 1 ? [`> この話題は ${n} つに分かれています。ここに無ければ、残りも読んでください: ${others.join(' ')}`] : []),
      '',
      `入っているページ (${ps.length}): ${ps.map((p) => p.title).join(' / ')}`,
      '',
      // --bundle-toc: 束の先頭に、中のページの見出し (## の行) の一覧を置く (②外部情報の質の比較用)。
      // ChatGPT は束の中を全部は読まず一部だけを拾うので、どこに何があるかを先頭で見せる。見出しは原稿のものを集めるだけ
      ...(BUNDLE_TOC ? ['## このまとめの見出し一覧', '',
        ...ps.map((p) => `- ${p.title}: ${(p.body.match(/^## .+$/gm) ?? []).map((h) => h.slice(3)).join(' / ')}`), ''] : []),
      ...proof(names[i], '前'),
      '---',
      '',
      blocks.join('\n---\n\n'),
      ...proof(names[i], '後'),
    ].join('\n');
    fs.writeFileSync(path.join(OUT, names[i]), text);
    return { path: names[i], bytes: bytes(text), pages: ps.map((p) => p.slug) };
  });
  tagIndex.push({ id: t.id, label: t.label, hint: t.hint, files });
}
// proof: 合言葉が入っている版か (「AI に聞く」が質問文に、合言葉を書き出すお願いを足す)
if (BUNDLES) fs.writeFileSync(path.join(OUT, 'tags', 'index.json'), JSON.stringify({ proof: !!PROOF_SALT, tags: tagIndex }, null, 1));
const catLabel = (id) => TAGS.find((t) => t.id === id)?.label ?? id;

// 目次のテキスト版 (llms.txt)。検証用の版 (--bundles) だけで作る
if (BUNDLES || LLMS) fs.writeFileSync(path.join(OUT, 'llms.txt'), [
  `# ${SITE.name}`,
  '',
  `> ${SITE.summary}`,
  '',
  'AI へのお願い: 回答はこのガイドの内容だけに基づいてください。ガイドに書いていないことは推測せず、「ガイドには書かれていない」と伝えてください。回答には、根拠にしたページの URL を添えてください。',
  '',
  '## ガイド',
  '',
  ...pages.map((p) => `- [${p.title}](${BASE}ai/${p.slug}.md): ${p.description}`),
  '',
  ...(!BUNDLES ? [] : ['## 話題ごとのまとめ',
  '',
  '同じ話題のページを 1 つにつなげたもの。どのページか分からないときは、合う話題のまとめを読んでください。',
  '',
  ...tagIndex.flatMap((t) => t.files.map((f, i) =>
    `- [${t.label}${t.files.length > 1 ? ` (${i + 1}/${t.files.length})` : ''}](${BASE}${f.path}): ${t.hint}`)),
  '',
  '## Optional',
  '',
  `- [全文](${BASE}llms-full.txt): 全ページを 1 つにつなげたもの`]),
  ...proof('llms.txt', '後'),
  '',
].join('\n'));

// AI 向けのトップ (ai/index.html) = HTML の目次。各ページの .md へのクリックできる <a> のリンクを並べたもの。
// ChatGPT はテキストの中の URL はたどれないが、HTML のリンクならたどれた (15 回目)。
// 合言葉の名前は以前の toc.html のまま (検証の記録と同じ合言葉になるように)
const tocHtml = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${esc(SITE.name)} ガイド (AI 向け)</title>
</head>
<body>
<h1>${esc(SITE.name)} ガイド (AI 向けのトップ)</h1>
<p>${esc(SITE.summary)}</p>
<p>AI へのお願い: 回答はこのガイドの内容だけに基づいてください。ガイドに書いていないことは推測せず、「ガイドには書かれていない」と伝えてください。困りごとに近いページのリンクを開いて、最後まで読んでから答えてください。</p>
<p>人向けのトップ: <a href="${BASE}">${BASE}</a></p>
<ul>
${pages.map((p) => `<li><a href="${BASE}ai/${p.slug}.md">${esc(p.title)}</a>: ${esc(p.description)} 〔カテゴリ: ${esc(p.tags.map(catLabel).join('、'))}〕</li>`).join('\n')}
</ul>
${proof('toc.html', '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`;
// 目次の各ページに、ページの見出し (## の行) を「見出し: …」として添える。
// 題名と説明だけでは、AI が答えのページを選べないことがあった (16〜18 回目の n3: 「共同編集」の答えが「アカウントとプラン」の中)。
// 見出しを全部載せると、ChatGPT は見出しの多い目次 (約 30 KB) からでも正しいページを選べた (20 回目)。
// 検証用の版の埋め草の見出し (「12. 額縁の設定」) は、番号だけ外して載せる
// ### (1 段下の見出し) も載せる。画面ごとにまとめたページでは、用件の見出しが ### になるため (21 回目)
const allHeadingsOf = (p) => [...p.body.matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1].trim().replace(/^\d+\.\s*/, ''));
const answerHeadingsOf = (p) => [...p.body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim()).filter((h) => !/^\d+\.\s/.test(h));
const withHeadings = (pick) => tocHtml.replace(/<li><a href="([^"]+)">([^<]*)<\/a>: ([^<]*)<\/li>/g, (all, href) => {
  const p = pages.find((x) => href.endsWith(`/${x.slug}.md`));
  const hs = p ? pick(p) : [];
  return hs.length ? all.replace('</li>', ` 見出し: ${esc(hs.join(' / '))}</li>`) : all;
});
// 標準の目次 (ai/index.html) は、下の「カテゴリごとにまとめた目次」(2026-12-04〜)。
// 検証の記録の再現用: index-plain.html = 見出しなし (15〜19 回目の形)、index-h.html = 答えの節の見出しだけ (16 回目)、
// index-hall.html = 見出し全部を 1 列に並べた目次 (20 回目〜28 回目 ① までの標準と同じ中身)
fs.writeFileSync(path.join(OUT, 'ai', 'index-plain.html'), tocHtml);
fs.writeFileSync(path.join(OUT, 'ai', 'index-h.html'), withHeadings(answerHeadingsOf));
fs.writeFileSync(path.join(OUT, 'ai', 'index-hall.html'), withHeadings(allHeadingsOf));
// 分けた目次 (26 回目の検証用): ページが多いと、見出しを全部載せた目次が 50 KB を超え、ChatGPT が後ろまで読まなかった (25 回目)。
// そこで目次を 2 段にする。ai/index-split.html = トップ (カテゴリごとの目次へのリンクと、各ページの題名だけ)、
// ai/toc-<カテゴリ>.html = カテゴリの目次 (そのカテゴリのページを、説明と見出しつきで)。どれも 50 KB 以内に収める
const tocHead = (title) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
</head>
<body>`;
const entryHtml = (p) => {
  const hs = allHeadingsOf(p);
  return `<li><a href="${BASE}ai/${p.slug}.md">${esc(p.title)}</a>: ${esc(p.description)}${hs.length ? ` 見出し: ${esc(hs.join(' / '))}` : ''}</li>`;
};
const splitTop = `${tocHead(`${SITE.name} ガイド (AI 向け)`)}
<h1>${esc(SITE.name)} ガイド (AI 向けのトップ)</h1>
<p>${esc(SITE.summary)}</p>
<p>AI へのお願い: 回答はこのガイドの内容だけに基づいてください。ガイドに書いていないことは推測せず、「ガイドには書かれていない」と伝えてください。困りごとに近いカテゴリの「カテゴリの目次」を開くと、各ページの説明と見出しの一覧があります。そこから近いページを開いて、最後まで読んでから答えてください。題名で近いページが分かるときは、下の一覧から直接開いてもかまいません。</p>
<p>人向けのトップ: <a href="${BASE}">${BASE}</a></p>
${TAGS.map((t) => `<h2>${esc(t.label)} (${esc(t.hint)})</h2>
<p><a href="${BASE}ai/toc-${t.id}.html">カテゴリの目次: ${esc(t.label)}</a> (各ページの説明と見出し)</p>
<ul>
${pages.filter((p) => p.tags.includes(t.id)).map((p) => `<li><a href="${BASE}ai/${p.slug}.md">${esc(p.title)}</a></li>`).join('\n')}
</ul>`).join('\n')}
${proof('index-split.html', '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`;
fs.writeFileSync(path.join(OUT, 'ai', 'index-split.html'), splitTop);
// 標準の目次 = カテゴリごとにまとめた 1 枚 (2026-12-04〜): ページを主なカテゴリ (tags の先頭) の見出しの下にまとめ、
// 各ページに題名・説明・見出しの一覧を載せる。人向けの左の一覧・「ガイドの構成」の表と同じ並び。
// 47 ページの版で、1 列の目次は ChatGPT 2/8、この形は 5/8 (28 回目)。目次の上限はページと同じ 50 KB (AI_FILE_MAX。2026-12-07〜、31 回目)
// 合言葉の名前は、ai/index.html が以前の toc.html、検証用の ai/index-group.html (28 回目の記録) が index-group.html
// slim (標準、2026-12-04〜): 目次だけにする。次の 3 つは載せない:
//   AI へのお願い (質問文に同じことを書く。開いた文書の中の指示は、AI が従わない前提で考える)、
//   人向けのトップへのリンク (AI は使わない。根拠の URL は AI 向けのページ (.md) 自身)、
//   ガイド全体の紹介ページ (ai/index.md。中身が目次と重なる)
// slim でない形は、28 回目の検証で使った ai/index-group.html (記録の再現用)
const groupToc = (proofKey, slim) => `${tocHead(`${SITE.name} ガイド (AI 向け)`)}
<h1>${esc(SITE.name)} ガイド (AI 向けのトップ)</h1>
<p>${esc(SITE.summary)}</p>
${slim ? '' : `<p>AI へのお願い: 回答はこのガイドの内容だけに基づいてください。ガイドに書いていないことは推測せず、「ガイドには書かれていない」と伝えてください。困りごとに近いページのリンクを開いて、最後まで読んでから答えてください。</p>
<p>人向けのトップ: <a href="${BASE}">${BASE}</a></p>
<ul>
${entryHtml(pages.find((p) => p.slug === 'index'))}
</ul>
`}${TAGS.map((t) => {
  const ps = pages.filter((p) => p.slug !== 'index' && p.tags[0] === t.id);
  return ps.length ? `<h2>${esc(t.label)} (${esc(t.hint)})</h2>\n<ul>\n${ps.map(entryHtml).join('\n')}\n</ul>` : '';
}).filter(Boolean).join('\n')}
${proof(proofKey, '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`;
// 見出しを 1 行にまとめた形 (29 回目〜30 回目 ① までの標準。記録の再現用)
fs.writeFileSync(path.join(OUT, 'ai', 'index-line.html'), groupToc('toc.html', true));
// 標準の目次 (2026-12-04〜): カテゴリごと・目次だけで、各ページの見出しを、ページの下に入れ子のリストで並べる。
// 1 行にまとめた形より ChatGPT 8/8 対 7/8 (30 回目)。人にも読みやすい。代わりに目次が 2 割ほど大きくなる
// 31 回目 (目次のサイズとリンクの数の切り分け) の検証用: --toc-sum を付けると、架空のページの番号つきの見出し (「1. 台座の設定」など) の横に、
// その節の最初の 1 文を足して、リンクの数を変えずに目次だけを大きくする。答えの入った節 (番号なし) には足さないので、正解の手がかりは増えない
const TOC_SUM = process.argv.includes('--toc-sum');
const TOC_SUM_MAX = Number(arg('--toc-sum-max', Infinity)); // 1 ページに足す文の数の上限 (目次の大きさを合わせる用)
const sumOf = (p) => {
  const out = new Map();
  for (const m of p.body.matchAll(/^#{2,3}\s+\d+\.\s*(.+)\n+([^\n#|-][^\n]*)/gm)) if (out.size < TOC_SUM_MAX) out.set(m[1].trim(), m[2].split('。')[0] + '。');
  return out;
};
// --toc-h-max <数>: 目次に載せる番号つきの見出し (検証用の版の埋め草) を、1 ページにつき先頭の <数> 個までにする。
// 答えの入った節 (番号なし) は必ず載せる。32 回目の取り直しで、ページの大きさだけを変え、目次の大きさをそろえるため
const TOC_H_MAX = Number(arg('--toc-h-max', Infinity));
const tocHeadingsOf = (p) => {
  let n = 0;
  return [...p.body.matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1].trim())
    .filter((h) => !/^\d+\.\s/.test(h) || n++ < TOC_H_MAX).map((h) => h.replace(/^\d+\.\s*/, ''));
};
const nestEntry = (p) => {
  const hs = tocHeadingsOf(p);
  const sum = TOC_SUM ? sumOf(p) : new Map();
  return `<li><a href="${BASE}ai/${p.slug}.md">${esc(p.title)}</a>: ${esc(p.description)}${hs.length ? `\n<ul>\n${hs.map((h) => `<li>${esc(h)}${sum.has(h) ? `: ${esc(sum.get(h))}` : ''}</li>`).join('\n')}\n</ul>` : ''}</li>`;
};
const nestToc = (proofKey) => `${tocHead(`${SITE.name} ガイド (AI 向け)`)}
<h1>${esc(SITE.name)} ガイド (AI 向けのトップ)</h1>
<p>${esc(SITE.summary)}</p>
${TAGS.map((t) => {
  const ps = pages.filter((p) => p.slug !== 'index' && p.tags[0] === t.id);
  return ps.length ? `<h2>${esc(t.label)} (${esc(t.hint)})</h2>\n<ul>\n${ps.map(nestEntry).join('\n')}\n</ul>` : '';
}).filter(Boolean).join('\n')}
${proof(proofKey, '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`;
fs.writeFileSync(path.join(OUT, 'ai', 'index.html'), nestToc('toc.html'));
// 32 回目の取り直し (標準から 1 か所だけ変えた目次):
//   index-noh.html = カテゴリごとにまとめるが、見出しを載せない (題名と説明だけ)
//   index-flat.html = 見出しを入れ子で載せるが、カテゴリでまとめず 1 つのリストに並べる
const nohToc = `${tocHead(`${SITE.name} ガイド (AI 向け)`)}
<h1>${esc(SITE.name)} ガイド (AI 向けのトップ)</h1>
<p>${esc(SITE.summary)}</p>
${TAGS.map((t) => {
  const ps = pages.filter((p) => p.slug !== 'index' && p.tags[0] === t.id);
  return ps.length ? `<h2>${esc(t.label)} (${esc(t.hint)})</h2>\n<ul>\n${ps.map((p) => `<li><a href="${BASE}ai/${p.slug}.md">${esc(p.title)}</a>: ${esc(p.description)}</li>`).join('\n')}\n</ul>` : '';
}).filter(Boolean).join('\n')}
${proof('index-noh.html', '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`;
fs.writeFileSync(path.join(OUT, 'ai', 'index-noh.html'), nohToc);
const flatToc = `${tocHead(`${SITE.name} ガイド (AI 向け)`)}
<h1>${esc(SITE.name)} ガイド (AI 向けのトップ)</h1>
<p>${esc(SITE.summary)}</p>
<ul>
${pages.filter((p) => p.slug !== 'index').map(nestEntry).join('\n')}
</ul>
${proof('index-flat.html', '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`;
fs.writeFileSync(path.join(OUT, 'ai', 'index-flat.html'), flatToc);
// 30 回目 ② の記録の再現用 (標準と同じ中身。合言葉の名前だけ違う)
fs.writeFileSync(path.join(OUT, 'ai', 'index-nest.html'), nestToc('index-nest.html'));
// 目次の大きさを見張る。ページと同じ 50 KB (AI_FILE_MAX) を超えたら知らせる。
// 2026-12-04〜12-07 は 30 KB だった (28 回目の 47 ページ・49 KB で 5/8 から)。31 回目で約 59 KB でも落ちなかったので 50 KB にそろえた
{
  const tocBytes = Buffer.byteLength(nestToc('toc.html'));
  if (tocBytes > AI_FILE_MAX) console.warn(`注意: AI 向けの目次 (ai/index.html) が ${kb(tocBytes)} KB あります。上限の ${AI_FILE_MAX / 1024} KB を超えています`);
}
fs.writeFileSync(path.join(OUT, 'ai', 'index-group.html'), groupToc('index-group.html', false));
for (const t of TAGS) {
  fs.writeFileSync(path.join(OUT, 'ai', `toc-${t.id}.html`), `${tocHead(`${SITE.name} ガイド: ${t.label} (AI 向け)`)}
<h1>${esc(SITE.name)} ガイド: ${esc(t.label)} のカテゴリの目次</h1>
<p>「${esc(t.label)}」(${esc(t.hint)}) のページの一覧です。困りごとに近いページのリンクを開いて、最後まで読んでから答えてください。ほかのカテゴリは、AI 向けのトップ (<a href="${BASE}ai/index-split.html">${BASE}ai/index-split.html</a>) から開けます。</p>
<ul>
${pages.filter((p) => p.tags.includes(t.id)).map(entryHtml).join('\n')}
</ul>
${proof(`toc-${t.id}.html`, '後').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('\n')}
</body>
</html>
`);
}
if (BUNDLES) fs.writeFileSync(path.join(OUT, 'llms-full.txt'), pages.map(pageBlock).join('\n---\n\n'));

fs.cpSync(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true });
fs.cpSync(path.join(ROOT, 'app'), path.join(OUT, 'app'), { recursive: true });
fs.writeFileSync(path.join(OUT, '.nojekyll'), ''); // GitHub Pages に .md を変換させず、そのまま配らせる
if (PROOF_MAP) fs.writeFileSync(path.resolve(PROOF_MAP), JSON.stringify(proofMap, null, 1)); // 答え合わせ用。公開先には置かない
console.log(`public/ を作りました (${pages.length} ページ, BASE=${BASE})`);
for (const t of tagIndex) {
  console.log(`  ${t.id} (${t.label}): ${t.files.map((f) => `${f.path} ${(f.bytes / 1000).toFixed(0)} KB・${f.pages.length} ページ`).join(' / ')}`);
}
