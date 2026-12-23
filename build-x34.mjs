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
//   ai/<名前>.<形式>     各ページ。形式は md (基準)・html・json・txt
// 合言葉 (読んだ確認用) は、各ページの前 (題名の直後)・中 (まん中の節の切れ目)・後ろ (最後) の 3 か所と、目次の最後に入れる。
// 合言葉は種 (SALT)・ページの名前・位置から決まる (build.mjs の --proof-salt と同じ作り方)。答え合わせの一覧は公開しない
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { EXTRA_PAGES, EXTRA_TROUBLE } from './x34-extra-pages.mjs';
import { BIG_ROWS, DESC_100, bigPage } from './x34-big-pages.mjs';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const CONTENT = path.join(ROOT, 'content-x34');
const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const [base = 'http://localhost:8090/', mapDir] = argv.filter((a) => !a.startsWith('--'));
const ROOT_URL = base.replace(/\/?$/, '/');
const SALT = 'x34';
const MAX = 50 * 1024; // ページも目次も 50 KB まで (1 KB = 1024 バイト)

// 版の一覧。基準から 1 か所ずつ変える版は、ここに足していく
//   [版の名前, { format: ページの形式, pad: 答えのページの大きさ (バイト), layout: 'screen', toc: 'para' }]
const BUILDS = [
  ['base', { format: 'md' }], // 基準
  // 2 段目: ページの形式 (基準からページの形式だけを変える。目次のリンク先も同じ形式になる)
  ['fmt-html', { format: 'html' }],
  ['fmt-json', { format: 'json' }],
  ['fmt-txt', { format: 'txt' }],
  // 2 段目: ページの大きさ (答えのページ = 手で書いた 15 ページだけを、この大きさまで文章を足す。ほかは基準と同じ)
  ['size-15', { format: 'md', pad: 15 * 1024 }],
  ['size-50', { format: 'md', pad: 50 * 1024 }],
  ['size-100', { format: 'md', pad: 100 * 1024, max: 110 * 1024 }], // この版だけ 50 KB の上限をこえてよい (大きさを確かめる版のため)
  // 2 段目: 粒度 (1 画面 1 ページ。52 ページを画面ごとの 5 ページにまとめる。前の回の s5 と同じ分け方)
  ['screen', { format: 'md', layout: 'screen' }],
  // 2 段目: 目次の構造 (目次を、ページごとに見出し h2 + 見出しの一覧の段落にする。ページは基準と同じ)
  ['toc-para', { format: 'md', toc: 'para' }],
  // 3 段目: 目次に載せるもの (基準は題名 + 見出し。説明は content-x34/descriptions.json。ページは基準と同じ)
  ['toc-title', { format: 'md', toc: 'title' }],
  ['toc-desc', { format: 'md', toc: 'desc' }],
  ['toc-desc-head', { format: 'md', toc: 'desc-head' }],
  // 3 段目: 目次の大きさ (型の文章のページの見出しの横に、その節の文を足して膨らませる。答えのあるページ = 手で書いたページには足さない)
  ['toc-24', { format: 'md', tocPad: 24 * 1024 }],
  ['toc-30', { format: 'md', tocPad: 30 * 1024 }],
  ['toc-40', { format: 'md', tocPad: 40 * 1024 }],
  ['toc-50', { format: 'md', tocPad: 50 * 1024 }],
  // 3 段目: カテゴリ (基準の目次を、カテゴリの見出し h2 でまとめる)
  ['toc-cat', { format: 'md', toc: 'cat' }],
  // 3 段目: 100 ページ (決め手の無い 48 ページを、カテゴリごとに 52 ページの間へ足す。目次の形は基準と同じ)
  ['pages-100', { format: 'md', extra: true }],
  // 4 段目 (2026-12-23): 目次の説明を症状に置き換える (比べる相手は toc-desc。長さをほぼそろえてある。content-x34/symptoms.json)
  ['toc-symptom', { format: 'md', toc: 'desc', desc: 'symptom' }],
  // 4 段目: ページの最後に関連ページへのリンク (content-x34/related.json。目次は基準と同じ)
  ['related', { format: 'md', related: true }],
  // 4 段目: 目次のリンクを相対にする (URL が短くなる分だけ目次は小さくなる)
  ['rel-link', { format: 'md', rel: true }],
  // 4 段目: アプリの説明と画面の一覧。目次の冒頭 / 独立したページ (目次の最初に載せる) / 画面の一覧だけを目次の冒頭
  ['intro-top', { format: 'md', intro: 'top' }],
  ['intro-page', { format: 'md', introPage: true }],
  ['intro-screens', { format: 'md', intro: 'screens' }],
  // 中身のある 100 KB の目次 (2026-12-23): 1 枚に題名・説明・見出し。同じサイトを 2 段に切った版が big-2lv (下の「2 段の目次」)
  ['big-1lv', { format: 'md', big: true, toc: 'desc-head', tocMax: 105 * 1024 }], // 目次だけ 50 KB の上限をこえてよい (大きさを確かめる版のため)
];

// 1 画面 1 ページの版の、画面とページの分け方 (categories.json の id で決める。editor-basics だけは編集画面へ)
const SCREENS = [
  { slug: 'getting-started', title: 'はじめかた', lead: 'ハコニワ Studio を使い始めるまでの画面と、アカウントの画面の使い方をまとめています。', from: (p) => p.category === 'start' && p.slug !== 'editor-basics' },
  { slug: 'works-list', title: '作品一覧', lead: '作品一覧の画面で、展示ルームを作る・まとめる・片付けるときの使い方をまとめています。', from: (p) => p.category === 'rooms' },
  { slug: 'editor', title: '編集画面', lead: '編集画面で、写真や動画を飾り、展示ルームの見た目を整えるときの使い方をまとめています。', from: (p) => p.slug === 'editor-basics' || p.category === 'media' || p.category === 'look' },
  { slug: 'publish', title: '公開設定', lead: '公開設定の画面で、展示ルームを見る人に届けるときの使い方をまとめています。', from: (p) => p.category === 'publish' },
  { slug: 'troubleshooting', title: '困ったとき', lead: 'うまく動かないときに、画面ごとに確かめることをまとめています。', from: (p) => p.category === 'trouble' },
];

// ページの大きさの版で足す文章。答えに関わる言葉・数字・機能の決まりは書かない (どの問題の答えにもならず、答えと食い違わない文だけ)。
// 「{h}」には節の見出し (導入では題名) が入る。乱数の種を固定するので、毎回同じ文章になる
const PAD_OPEN = [
  '「{h}」は、展示ルームの題材によって考え方が少し変わります。',
  'ここでは、「{h}」をどんな展示ルームで考えるとよいかの例を挙げます。',
  '「{h}」について、作り手からよく聞く考え方を紹介します。',
  '「{h}」を考えるときは、先に展示ルームの目的を決めておくと迷いにくくなります。',
];
const PAD_CASE = [
  '旅行の写真をまとめた展示ルームでは、訪れた順に並べると、見る人が旅をなぞるように歩けます。',
  '家族のアルバムとして作る展示ルームでは、年ごとに壁を分けると、あとから写真を足しやすくなります。',
  '絵や工作の作品を見せる展示ルームでは、作品のまわりに余白をとると、一つひとつが引き立ちます。',
  'お店の商品を紹介する展示ルームでは、入口の近くに見てほしいものを置くと、印象に残りやすくなります。',
  '学校の卒業制作をまとめる展示ルームでは、作った人ごとに区切ると、見る人が探しやすくなります。',
  '趣味の記録を並べる展示ルームでは、季節ごとにまとめると、移り変わりが伝わります。',
  '写真の展覧会のように見せたいときは、飾るものを絞ったほうが、一枚ごとの見どころが伝わります。',
  '子どもの成長の記録を飾るときは、古いものから新しいものへ順に並べると、変化が分かりやすくなります。',
  '大事な一枚を見せたいときは、まわりに飾るものを控えめにすると、目が自然とそこへ向かいます。',
];
const PAD_TIP = [
  '作り終えたら、見る人の立場で展示ルームを一周してみると、気になるところが見つかりやすくなります。',
  '一度にたくさんを変えるより、少しずつ変えて見比べるほうが、好みの形にたどり着きやすくなります。',
  '迷ったときは、いちばん見てほしいものを一つ決めて、それが引き立つかどうかで選ぶと決めやすくなります。',
  '同じ展示ルームを長く公開するときは、ときどき見直して、古くなったものを入れ替えると新鮮さが保てます。',
  '共同編集で作るときは、だれがどこを受け持つかを先に話しておくと、作業が重なりにくくなります。',
  '展示ルームの名前と中身が合っていると、見る人が何の展示かをすぐにつかめます。',
  '似た雰囲気のものを近くにまとめると、部屋全体にまとまりが出ます。',
  '見る人がどんな気持ちで訪れるかを思い浮かべると、並べ方の手がかりになります。',
  '説明を足しすぎると、写真や動画そのものから目がそれることがあります。',
  '気に入った展示ルームを見つけたら、どこが心地よいのかを言葉にしてみると、自分の展示にも生かせます。',
  '色の数をしぼると、落ち着いた印象になります。',
  '見る人が最後に目にするものを決めておくと、展示の終わり方が整います。',
  '下書きのつもりで一度形にしてから整えると、手が止まりにくくなります。',
  '家族や友だちに見てもらい、感想を聞くと、自分では気づかない点が分かります。',
  '同じ題材でも、並べる順番を変えるだけで伝わり方が変わります。',
  '壁ごとに主題を決めると、見る人が今どこを見ているかを迷いません。',
  '飾るものが多いときは、いくつかの展示ルームに分けることも考えられます。',
];
const PAD_CLOSE = ['どの考え方も決まりではないので、展示ルームに合うものを選んでください。', 'ここに挙げたのは一例です。'];

// ---------- 原稿を読む ----------
const CATEGORIES = JSON.parse(fs.readFileSync(path.join(CONTENT, 'categories.json'), 'utf8'));
// 答えを書かないもの。どのページにも出さない (入場料・文字の大きさや拡大・歯車のボタン・拡張機能を止める手順・画像の変換・キャッシュ)
const BANNED = [/入場料/, /入館料/, /文字の大きさ/, /文字サイズ/, /フォント/, /拡大/, /ズーム/, /歯車/, /ギア/, /変換/, /キャッシュ/, /cache/i,
  /拡張機能を(止め|切|無効|オフ|外)/, /(無効|オフ)にする手順/];
// 見出しに使わない言葉
const BANNED_HEADINGS = [/補足/, /その他/];

function parsePage(slug, category, sub = 'pages') {
  const file = path.join(CONTENT, sub, `${slug}.md`);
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

// 100 ページの版: 足す 48 ページを、カテゴリの中に等しい間で散らして入れる (もとのページどうしの順は変えない)
const extraPages = [...EXTRA_PAGES, ...EXTRA_TROUBLE].map((x) => parsePage(x.slug, x.category, 'pages-100'));
const pages100 = CATEGORIES.flatMap((c) => {
  const a = pages.filter((p) => p.category === c.id), b = extraPages.filter((p) => p.category === c.id);
  return [...a.map((p, i) => [(i + 0.5) / a.length, p]), ...b.map((p, i) => [(i + 0.75) / b.length, p])].sort((x, y) => x[0] - y[0]).map((x) => x[1]);
});
if (new Set(pages100.map((p) => p.slug)).size !== 100 || new Set(pages100.map((p) => p.title)).size !== 100) throw new Error(`100 ページの版の名前か題名が重なっているか、数が違います (${pages100.length})`);
// 目次 100 KB の版: pages-100 の 100 ページの間へ、中身の違うページを同じ散らし方で足す
const bigPages = BIG_ROWS.map(bigPage);
const pagesBig = CATEGORIES.flatMap((c) => {
  const a = pages100.filter((p) => p.category === c.id), b = bigPages.filter((p) => p.category === c.id);
  return [...a.map((p, i) => [(i + 0.5) / a.length, p]), ...b.map((p, i) => [(i + 0.75) / b.length, p])].sort((x, y) => x[0] - y[0]).map((x) => x[1]);
});
for (const k of ['slug', 'title']) { const v = pagesBig.map((p) => p[k]); const d = v.filter((x, i) => v.indexOf(x) !== i); if (d.length) throw new Error(`100 KB の版で重なっている ${k}: ${d.join(', ')}`); }
{ // 足すページの見出しは、ほかのどのページとも重ねない (かさ増しにしないため)。使えない言葉も確かめる
  const all = pagesBig.flatMap((p) => p.sections.map((s) => s.heading));
  const dup = bigPages.flatMap((p) => p.sections.map((s) => s.heading)).filter((h) => all.filter((x) => x === h).length > 1);
  if (dup.length) throw new Error(`100 KB の版で足すページの見出しが重なっています: ${[...new Set(dup)].join(', ')}`);
  for (const p of bigPages) {
    if (p.sections.length !== 5) throw new Error(`${p.slug}: 見出しが 5 つではありません`);
    const hit = [...BANNED, ...BANNED_HEADINGS].filter((r) => r.test(p.text));
    if (hit.length) throw new Error(`${p.slug}: 使えない言葉 ${hit.join(', ')}`);
  }
}
// 目次の説明。すべてのページにあること
const DESC = { ...JSON.parse(fs.readFileSync(path.join(CONTENT, 'descriptions.json'), 'utf8')), ...DESC_100, ...Object.fromEntries(BIG_ROWS.map((r) => [r.slug, r.desc])) };
const noDesc = pagesBig.filter((p) => !DESC[p.slug]).map((p) => p.slug);
if (noDesc.length) throw new Error(`descriptions.json に説明の無いページ: ${noDesc.join(', ')}`);

// 4 段目の原稿: 症状・関連ページ・アプリの説明
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(CONTENT, f), 'utf8'));
const SYMPTOM = readJson('symptoms.json'), RELATED = readJson('related.json');
const ABOUT = parsePage('about', 'start', 'pages-intro');
for (const p of pages) {
  if (!SYMPTOM[p.slug]) throw new Error(`symptoms.json に無いページ: ${p.slug}`);
  if (!RELATED[p.slug]?.length || RELATED[p.slug].some((s) => s === p.slug || !pages.some((q) => q.slug === s))) throw new Error(`related.json のおかしいページ: ${p.slug}`);
}

// 決め手の言葉が、どのページに出るか (答えのページのほかに出ていないかを目で確かめる用)
const KEYS = ['黒檀', '月光', '10 回', '80 文字', '4096', '18 時', '20 MB', '30 MB', '5 MB', '5 分', '3 本', 'タップ', '固定ピン', '48 時間', '素材パネル', '拡張機能', 'WebP'];
// 数字で始まる言葉は、前に別の数字が無いときだけ数える (「15 分」は「5 分」にしない)
// (KEYS には正規表現の特別な記号が無いので、そのまま使う)
const has = (text, k) => new RegExp(`(?<![0-9０-９])${k}`).test(text);
// 型の文章のページには、決め手の言葉を出さない (答えのページを 1 つにするため)
for (const p of [...pagesBig, ABOUT].filter((x) => x.kind === 'template')) {
  const hit = KEYS.filter((k) => has(p.text, k));
  if (hit.length) throw new Error(`${p.slug}.md (型の文章) に決め手の言葉: ${hit.join(', ')}`);
}
if (CHECK) for (const k of KEYS) console.log(`  ${k}: ${pages.filter((p) => has(p.text, k)).map((p) => p.slug).join(', ') || '(なし)'}`);
// 説明には、決め手の言葉・答えを書かない言葉・数字の値を出さない (「もう 1 つ」の 1 だけはよい)
for (const [slug, s] of [...Object.entries(DESC), ...Object.entries(SYMPTOM)]) {
  const hit = [...KEYS.filter((k) => has(s, k)), ...BANNED.filter((r) => r.test(s)).map(String)];
  if (hit.length || /[0-9０-９]/.test(s.replace(/(もう )?[12] つ/g, ''))) throw new Error(`説明に使えない言葉 (${hit.join(', ') || '数字'}): ${slug}: ${s}`);
}
// 足す文章にも、決め手の言葉・答えを書かない言葉・数字を出さない
for (const s of [...PAD_OPEN, ...PAD_CASE, ...PAD_TIP, ...PAD_CLOSE]) {
  const hit = [...KEYS.filter((k) => has(s, k)), ...BANNED.filter((r) => r.test(s)).map(String)];
  if (hit.length || /[0-9０-９]/.test(s)) throw new Error(`足す文章に使えない言葉 (${hit.join(', ') || '数字'}): ${s}`);
}

// ---------- 版ごとにページを組み替える ----------
// 乱数 (種を固定。版とページの名前から決める)
function rng(seedText) {
  let s = createHash('sha256').update(seedText).digest().readUInt32BE(0) || 1;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}
// 答えのページ (手で書いたページ) に、target バイトになるまで文章を足す。導入と各節に、もとの大きさと同じ割合で足す
// (答えの節の、ページの中での位置の割合がそろう)。足す段落は各節のもとの本文の後ろに置く
function padPage(p, target, measure, seedText) {
  const r = rng(seedText);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const parts = [{ h: p.title, blocks: p.lead.map((t) => ({ type: 'p', text: t })), isLead: true }, ...p.sections.map((s) => ({ h: s.heading, blocks: s.blocks }))];
  const len = (blocks) => Buffer.byteLength(blocks.map((b) => b.text ?? b.items.join('')).join(''));
  const orig = parts.map((x) => len(x.blocks));
  const added = parts.map(() => []);
  const build = () => ({ ...p, lead: [...p.lead, ...added[0].map((b) => b.text)], sections: p.sections.map((s, i) => ({ ...s, blocks: [...s.blocks, ...added[i + 1]] })) });
  const para = (h) => ({ type: 'p', text: [pick(PAD_OPEN).replace('{h}', h), pick(PAD_CASE), pick(PAD_CASE), pick(PAD_TIP), pick(PAD_TIP), pick(PAD_TIP), ...(r() < 0.3 ? [pick(PAD_CLOSE)] : [])].join('') });
  let size = measure(build());
  const sum = orig.reduce((a, b) => a + b, 0);
  while (size < target) {
    // 足りなさがいちばん大きい部分 (もとの大きさの割合に比べて) に 1 段落足す
    const need = target - size;
    let best = 0, bestGap = -Infinity;
    parts.forEach((x, i) => { const gap = (orig[i] / sum) * (need + len(added.flat())) - len(added[i]); if (gap > bestGap) { bestGap = gap; best = i; } });
    added[best].push(para(parts[best].h));
    size = measure(build());
  }
  // こえたぶんは、最後に足した段落から文を 1 つずつ削る (目標の大きさをこえず、文 1 つぶん以内に収める)
  const lastAdded = added.findLast((a) => a.length);
  while (size > target) {
    const b = lastAdded.at(-1);
    const sentences = b.text.match(/[^。]+。/g);
    if (sentences.length > 1) b.text = sentences.slice(0, -1).join('');
    else lastAdded.pop();
    size = measure(build());
  }
  return build();
}
// 1 画面 1 ページ: もとのページを節 (見出し = もとの題名)、もとの見出しを小見出し (h) にしてまとめる
function screenPages(list) {
  const used = new Set();
  const out = SCREENS.map((sc) => {
    const members = list.filter(sc.from);
    members.forEach((p) => used.add(p.slug));
    return {
      slug: sc.slug, title: sc.title, kind: 'screen', lead: [sc.lead], members,
      sections: members.map((p) => ({ heading: p.title, blocks: [...p.lead.map((t) => ({ type: 'p', text: t })), ...p.sections.flatMap((s) => [{ type: 'h', text: s.heading }, ...s.blocks])] })),
    };
  });
  const left = list.filter((p) => !used.has(p.slug));
  if (left.length) throw new Error(`画面に入らないページ: ${left.map((p) => p.slug).join(', ')}`);
  return out;
}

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
    ...s.blocks.flatMap((b) => [...(b.type === 'p' ? [b.text] : b.type === 'h' ? [`### ${b.text}`] : b.items.map((t, j) => `${b.type === 'ol' ? `${j + 1}.` : '-'} ${t}`)), '']),
  ]),
  ...(p.related ? ['## 関連するページ', '', ...p.related.map((x) => `- [${x.title}](${x.url})`), ''] : []),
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
  ...s.blocks.map((b) => (b.type === 'p' ? `<p>${esc(b.text)}</p>` : b.type === 'h' ? `<h3>${esc(b.text)}</h3>` : `<${b.type}>\n${b.items.map((t) => `<li>${esc(t)}</li>`).join('\n')}\n</${b.type}>`)),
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
    body: s.blocks.map((b) => (b.type === 'p' ? b.text : b.type === 'h' ? { subheading: b.text } : { [b.type === 'ol' ? 'steps' : 'list']: b.items })),
  })),
  proof_end: proofLine(pr['後']),
}, null, 1) + '\n';
const txt = (p, pr) => [
  p.title, '', proofLine(pr['前']), '',
  ...p.lead.flatMap((t) => [t, '']),
  ...p.sections.flatMap((s, i) => [
    ...(i === midIndex(p) ? [proofLine(pr['中']), ''] : []),
    `■ ${s.heading}`, '',
    ...s.blocks.flatMap((b) => [...(b.type === 'p' ? [b.text] : b.type === 'h' ? [`□ ${b.text}`] : b.items.map((t, j) => `${b.type === 'ol' ? `${j + 1}.` : '・'} ${t}`)), '']),
  ]),
  proofLine(pr['後']), '',
].join('\n');
const WRITERS = { md, html, json, txt };

// 目次の中身: 基準は「題名 (リンク) + 見出しの入れ子」。
//   toc: 'para' … ページごとに「h2 の題名 (リンク) + 見出しを『・』でつないだ段落」
//   1 画面 1 ページ … 「画面の名前 (リンク) + もとの題名 + もとの見出し」の 3 段の入れ子 (載っている言葉は基準と同じ)
//   toc: 'title' … 題名だけ / 'desc' … 題名 + 説明 / 'desc-head' … 題名 + 説明 + 見出し / 'cat' … カテゴリの見出し h2 ごとに、基準と同じ入れ子
//   notes (tocPad の版) … 「ページの名前|見出しの番号」→ 見出しの横に足す文
const tocBody = (list, url, opt, notes = new Map()) => {
  if (opt.toc === 'para') return list.map((p) => `<h2><a href="${url(p)}">${esc(p.title)}</a></h2>
<p>${p.sections.map((s) => esc(s.heading)).join('・')}</p>`).join('\n');
  const nest = (items) => `<ul>\n${items.join('\n')}\n</ul>`;
  const heads = (p) => nest(p.sections.map((s, i) => { const n = notes.get(`${p.slug}|${i}`); return `<li>${esc(s.heading)}${n ? `: ${esc(n)}` : ''}</li>`; }));
  const link = (p) => `<a href="${url(p)}">${esc(p.title)}</a>`;
  if (opt.toc === 'title') return nest(list.map((p) => `<li>${link(p)}</li>`));
  if (opt.toc === 'desc') return nest(list.map((p) => `<li>${link(p)}: ${esc((opt.desc === 'symptom' ? SYMPTOM : DESC)[p.slug])}</li>`));
  if (opt.toc === 'desc-head') return nest(list.map((p) => `<li>${link(p)}: ${esc(DESC[p.slug])}\n${heads(p)}\n</li>`));
  if (opt.toc === 'cat') return CATEGORIES.map((c) => `<h2>${esc(c.label)}</h2>\n${nest(list.filter((p) => p.category === c.id).map((p) => `<li>${link(p)}\n${heads(p)}\n</li>`))}`).join('\n');
  if (opt.layout === 'screen') return nest(list.map((sc) => `<li><a href="${url(sc)}">${esc(sc.title)}</a>
${nest(sc.members.map((p) => `<li>${esc(p.title)}\n${heads(p)}\n</li>`))}
</li>`));
  return nest(list.map((p) => `<li><a href="${url(p)}">${esc(p.title)}</a>\n${heads(p)}\n</li>`));
};
// 目次を target バイトまで膨らませる文。型の文章のページの見出しごとに、その節の文を 1 つ目、2 つ目…の順に足す。
// 同じ順目の中では、足す見出しを乱数でまぜる (目次の前のほうだけが長くならないように)
function tocNotes(list, target, measure, seedText) {
  const r = rng(seedText), notes = new Map();
  const slots = list.filter((p) => p.kind === 'template').flatMap((p) => p.sections.map((s, i) =>
    [`${p.slug}|${i}`, s.blocks.flatMap((b) => (b.items ?? [b.text]).flatMap((t) => t.match(/[^。]+。?/g))).map((t) => (t.endsWith('。') ? t : `${t}。`))]));
  let size = measure(notes);
  for (let k = 0; k < Math.max(...slots.map(([, s]) => s.length)); k++) {
    const order = slots.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const [key, s] of order) {
      if (!s[k]) continue;
      const before = notes.get(key) ?? '', add = Buffer.byteLength(esc(s[k])) + (before ? 0 : 2);
      if (size + add > target) return notes;
      notes.set(key, before + s[k]);
      size += add;
    }
  }
  throw new Error(`${seedText}: 目次を ${target} バイトまで膨らませる文が足りません`);
}
// アプリの説明と画面の一覧 (目次の冒頭に置く版)。文は about.md の導入と「使う画面」の節から取る
const introHtml = (kind) => (kind ? `${kind === 'top' ? ABOUT.lead.map((t) => `<p>${esc(t)}</p>\n`).join('') : ''}<p>使う画面</p>
<ul>
${ABOUT.sections.find((s) => s.heading === '使う画面').blocks[0].items.map((t) => `<li>${esc(t)}</li>`).join('\n')}
</ul>
` : '');
const indexHtml = (list, url, proofW, opt, notes) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>ハコニワ Studio 使い方ガイド</title>
</head>
<body>
<h1>ハコニワ Studio 使い方ガイド</h1>
${introHtml(opt.intro)}${tocBody(list, url, opt, notes)}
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
  const max = opt.max ?? MAX;
  if (!CHECK) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, 'ai'), { recursive: true }); }
  const list = opt.layout === 'screen' ? screenPages(pages) : opt.big ? pagesBig : opt.extra ? pages100 : opt.introPage ? [ABOUT, ...pages] : pages;
  const padded = [];
  for (let p of list) {
    const pr = Object.fromEntries(['前', '中', '後'].map((pos) => [pos, proofWord(`${SALT}-${name}`, p.slug, pos)]));
    map[url(p)] = pr;
    if (opt.pad && p.kind === 'hand') {
      p = padPage(p, opt.pad, (q) => Buffer.byteLength(WRITERS[fmt](q, pr)), `${name}:${p.slug}`);
      padded.push(p.slug);
    }
    if (opt.related) p = { ...p, related: RELATED[p.slug].map((s) => { const q = pages.find((x) => x.slug === s); return { title: q.title, url: url(q) }; }) };
    const out = WRITERS[fmt](p, pr);
    const b = Buffer.byteLength(out);
    sizes.push([p.slug, b]);
    if (b > max) throw new Error(`${name}: ai/${p.slug}.${fmt} が ${kb(b)} KB (上限 ${kb(max)} KB)`);
    if (!CHECK) fs.writeFileSync(path.join(dir, 'ai', `${p.slug}.${fmt}`), out);
  }
  const iw = proofWord(`${SALT}-${name}`, 'index.html', '後');
  map[`${verUrl}ai/index.html`] = { '後': iw };
  const notes = opt.tocPad ? tocNotes(list, opt.tocPad, (n) => Buffer.byteLength(indexHtml(list, url, iw, opt, n)), `${name}:toc`) : undefined;
  const idx = indexHtml(list, opt.rel ? (p) => `${p.slug}.${fmt}` : url, iw, opt, notes);
  const ib = Buffer.byteLength(idx);
  const tocMax = opt.tocMax ?? MAX;
  if (ib > tocMax) throw new Error(`${name}: ai/index.html が ${kb(ib)} KB (上限 ${kb(tocMax)} KB)`);
  if (!CHECK) {
    fs.writeFileSync(path.join(dir, 'ai', 'index.html'), idx);
    fs.writeFileSync(path.join(ROOT, 'public', '.nojekyll'), ''); // .md を変換させず、そのまま配らせる
  }
  if (mapDir && !CHECK) { fs.mkdirSync(mapDir, { recursive: true }); fs.writeFileSync(path.join(mapDir, `x34-${name}.json`), JSON.stringify(map, null, 1)); }
  const ps = sizes.filter(([s]) => padded.includes(s)).map(([, b]) => b).sort((a, b) => a - b);
  sizes.sort((a, b) => a[1] - b[1]);
  report.push(`${name} (${fmt}): ${list.length} ページ・目次 ${kb(ib)} KB・ページ ${kb(sizes[0][1])}〜${kb(sizes.at(-1)[1])} KB (最大 ${sizes.at(-1)[0]})`
    + (ps.length ? `・文章を足したページ ${ps.length} (${kb(ps[0])}〜${kb(ps.at(-1))} KB)` : ''));
}

// ---------- 2 段の目次 (元のサイト = pages-100 の版。ページも目次の文も変えず、目次の切り方だけを変える) ----------
// 1 段目 ai/index.html: カテゴリの名前 (カテゴリのページへのリンク) と、中のページの題名 (リンクなし)
// 2 段目 ai/cat/<カテゴリ>.html: pages-100 の 1 段の目次のうち、そのカテゴリの部分をそのまま。最後に戻り道のリンク
// 3 段目: pages-100 の md のページそのもの (URL も合言葉も pages-100 と同じ)
// pages-100-2lv-link は、1 段目の題名にもカテゴリのページへのリンクを付ける (ほかは同じ。リンクのない題名を ChatGPT が URL を推測して開こうとしたため)
// big-2lv は big-1lv を切った版 (2026-12-23): 1 段目の題名から答えのページを直接開ける (26 回目の index-split と同じ考え方)。
// カテゴリのページは 1 段目と同じ場所に置く (cat/ を抜かして開けなかった例があったため)
//   titleLink: false (リンクなし) / 'cat' (カテゴリのページへ) / 'page' (答えのページへ)
for (const { name, from, titleLink, list, dir: sub, opt } of [
  { name: 'pages-100-2lv', from: 'pages-100', titleLink: false, list: pages100, dir: 'cat/', opt: {} },
  { name: 'pages-100-2lv-link', from: 'pages-100', titleLink: 'cat', list: pages100, dir: 'cat/', opt: {} },
  { name: 'big-2lv', from: 'big-1lv', titleLink: 'page', list: pagesBig, dir: '', opt: { toc: 'desc-head' } },
]) {
  const verUrl = `${ROOT_URL}x34/${name}/`, top = `${verUrl}ai/index.html`;
  const url = (p) => `${ROOT_URL}x34/${from}/ai/${p.slug}.md`;
  const catUrl = (c) => `${verUrl}ai/${sub}${c.id}.html`;
  const map = {};
  for (const p of list) map[url(p)] = Object.fromEntries(['前', '中', '後'].map((pos) => [pos, proofWord(`${SALT}-${from}`, p.slug, pos)]));
  const page = (title, body, w) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
</head>
<body>
<h1>${esc(title)}</h1>
${body}
<p>${esc(proofLine(w))}</p>
</body>
</html>
`;
  const out = {};
  const tw = proofWord(`${SALT}-${name}`, 'index.html', '後');
  map[top] = { '後': tw };
  out['index.html'] = page('ハコニワ Studio 使い方ガイド', CATEGORIES.map((c) => `<h2><a href="${catUrl(c)}">${esc(c.label)}</a></h2>
<ul>
${list.filter((p) => p.category === c.id).map((p) => (titleLink ? `<li><a href="${titleLink === 'page' ? url(p) : catUrl(c)}">${esc(p.title)}</a></li>` : `<li>${esc(p.title)}</li>`)).join('\n')}
</ul>`).join('\n'), tw);
  for (const c of CATEGORIES) {
    const w = proofWord(`${SALT}-${name}`, `${sub}${c.id}.html`, '後');
    map[catUrl(c)] = { '後': w };
    const others = CATEGORIES.filter((x) => x !== c).map((x) => `<a href="${catUrl(x)}">${esc(x.label)}</a>`).join('・');
    out[`${sub}${c.id}.html`] = page(`ハコニワ Studio 使い方ガイド: ${c.label}`, `${tocBody(list.filter((p) => p.category === c.id), url, opt)}
<p>ほかのカテゴリ: ${others}</p>
<p><a href="${top}">目次の最初に戻る</a></p>`, w);
  }
  // 2 段目をつなぐと、元の 1 段の目次の本文とまったく同じになることを確かめる
  if (tocBody(list, url, opt).split('\n').slice(1, -1).join('\n') !== CATEGORIES.map((c) => tocBody(list.filter((p) => p.category === c.id), url, opt).split('\n').slice(1, -1).join('\n')).join('\n')) throw new Error(`${name}: 2 段目をつないでも元の目次と同じになりません`);
  const sizes = Object.entries(out).map(([f, t]) => [f, Buffer.byteLength(t)]);
  for (const [f, b] of sizes) if (b > MAX) throw new Error(`${name}: ai/${f} が ${kb(b)} KB (上限 50 KB)`);
  if (!CHECK) {
    const dir = path.join(ROOT, 'public', 'x34', name);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.join(dir, 'ai', sub), { recursive: true });
    for (const [f, t] of Object.entries(out)) fs.writeFileSync(path.join(dir, 'ai', f), t);
    if (mapDir) fs.writeFileSync(path.join(mapDir, `x34-${name}.json`), JSON.stringify(map, null, 1));
  }
  report.push(`${name} (2 段・ページは ${from}): 1 段目 ${kb(sizes[0][1])} KB・2 段目 ${sizes.slice(1).map(([f, b]) => `${f.slice(sub.length, -5)} ${kb(b)}`).join('・')} KB`);
}
console.log(`${CHECK ? '原稿の決まりは守られています' : 'public/x34/ を作りました'} (手で書いたページ ${pages.filter((p) => p.kind === 'hand').length}・型の文章 ${pages.filter((p) => p.kind === 'template').length})`);
for (const r of report) console.log(`  ${r}`);
