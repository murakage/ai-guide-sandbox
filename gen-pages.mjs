// 「30 ページ・ページ単位」の検証用の原稿を作る。依存なし。毎回同じ中身になる (乱数の種を固定)。
//   node gen-pages.mjs 15000    … content-p15/ に、1 ページ約 15 KB の版を作る (数字は 1 ページのバイト数)
//
// 中身: content/ の 7 ページ (そのまま) + カテゴリごとの架空のページ 23 個 = 30 ページ。
// 架空のページは、指定の大きさまで「設定の一覧」の節を足して作る。
// 決め手は 6 つ (+ 2 つのページにまたがる n3)。ページの前 (10%)・中 (50%)・後 (90%) の位置に 1 つずつ置き、
// 3 つは初期のカテゴリ (写真・動画、見た目・部品の設定) のページ、3 つはそれ以外のカテゴリのページに入れる。
// AI がページのどこまで読めるか、選んでいないカテゴリのページを開くかを測るため。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const SIZE = Number(process.argv[2]) || 15_000;
// --cross: 2 つのページにまたがる n3 で、それぞれのページに相手側の要点も書き足す (22 回目: 2 ページにまたがる手順の書き方)。出力は content-p<N>x/
const CROSS = process.argv.includes('--cross');
// --at <決め手>:<位置>: その決め手だけをページの別の位置に動かす (23 回目: 答えをページのどこに置くか)。例: --at n2:0.1 → content-p200-n2at10/
//   決め手に all を書くと、すべての決め手を同じ位置に動かす (32 回目の取り直し)。例: --at all:0.9 → content-p50-allat90/
const AT = (() => { const i = process.argv.indexOf('--at'); if (i < 0) return null; const [q, at] = process.argv[i + 1].split(':'); return { q, at: Number(at) }; })();
// --extra <数>: 決め手のない架空のページを足す (25 回目: ページが 100 以上のとき)。足したページは目次の前のほうに並べ、決め手のページ (p01〜p23) を目次の後ろに回す。例: --extra 97 → content-p10-e97/
const EXTRA = (() => { const i = process.argv.indexOf('--extra'); return i < 0 ? 0 : Number(process.argv[i + 1]); })();
// --hard: 難しい問題 (h1〜h7) の決め手を足す (33 回目: 天井効果の確認)。決め手は「補足」という見出しの節に書き、見出しや題名からは分からないようにする。例: --hard → content-p30h/
const HARD = process.argv.includes('--hard');
const OUT = path.join(ROOT, `content-p${Math.round(SIZE / 1000)}${CROSS ? 'x' : ''}${HARD ? 'h' : ''}${AT ? `-${AT.q}at${Math.round(AT.at * 100)}` : ''}${EXTRA ? `-e${EXTRA}` : ''}`);
const SRC = path.join(ROOT, 'content');

// 架空のページ。q があるページに決め手を置く (at はページの中の位置)
const PAGES = [
  { tag: 'start', title: 'アカウントとプラン', q: 'n3a', at: 0.6, text: [
    '## 共同編集の招待コード', '',
    'ほかの人と一緒に展示ルームを編集するには、アカウント設定の「共同編集」で **8 桁の招待コード** を発行して、相手に伝えます。'],
    cross: ['', '受け取った人は、作品一覧画面の「コードで参加」から招待コードを入力します。有効期限は 7 日です (くわしくは「展示ルームのテンプレート」のページの「招待コードで参加する」)。'] },
  { tag: 'start', title: 'ログインと二段階認証' },
  { tag: 'start', title: '表示名とプロフィール' },
  { tag: 'rooms', title: '展示ルームのテンプレート', q: 'n3b', at: 0.4, text: [
    '## 招待コードで参加する', '',
    '招待コードを受け取った人は、作品一覧画面の **「コードで参加」** から入力すると、その展示ルームを一緒に編集できます。招待コードの有効期限は **7 日** です。'],
    cross: ['', '招待コードは、招待する側がアカウント設定の「共同編集」で発行する 8 桁のコードです (くわしくは「アカウントとプラン」のページの「共同編集の招待コード」)。'] },
  { tag: 'rooms', title: '複製の回数', q: 'n2', at: 0.5, text: [
    '## 複製できる回数', '',
    '展示ルームの複製は、1 つのアカウントで **1 日 10 回まで** です。11 回目からは「複製」が灰色になります。回数は毎日午前 0 時に戻ります。'] },
  { tag: 'rooms', title: 'ゴミ箱と復元' },
  { tag: 'rooms', title: '展示ルームの並べ替え' },
  { tag: 'media', title: '写真のアップロード' },
  { tag: 'media', title: '動画の再生', q: 'b2', at: 0.5, text: [
    '## 動画の自動再生の本数', '',
    '1 つの展示ルームで自動再生できる動画は **3 本まで** です。4 本目からは「自動再生」を選んでいても、見る人が再生ボタンを押したときだけ再生されます。',
    'どの 3 本が自動再生になるかは、壁に置いた順番で決まります。'] },
  { tag: 'media', title: '壁紙と画像', q: 'n4', at: 0.9, text: [
    '## 壁紙に使う画像', '',
    '壁紙に自分の画像を使うときは、**JPEG と PNG** が使えます (WebP は使えません)。1 枚 **20 MB** までです。'] },
  { tag: 'media', title: '素材パネルの整理' },
  { tag: 'look', title: '床と照明', q: 'b1', at: 0.1, text: [
    '## 照明プリセット「月光」', '',
    '照明プリセット「月光」は、床の色を **「黒檀」** にした展示ルームでだけ選べます。ほかの床の色では、照明の一覧に出てきません。',
    '床の色を「黒檀」から変えると、照明は自動で「標準」に戻ります。'],
    // n4 の取り違えの元 (床の画像は 5 MB)。壁紙より先に出てくるように、同じカテゴリの前のほうのページに置く
    extra: { at: 0.6, text: ['## 床に使う画像', '', '床に自分の画像を使うときは、**PNG** だけが使えます。1 枚 **5 MB** までです。'] } },
  { tag: 'look', title: '壁と額縁' },
  { tag: 'look', title: '案内板とキャプション' },
  { tag: 'look', title: '展示ケースと台座' },
  { tag: 'publish', title: '公開範囲の使い分け' },
  { tag: 'publish', title: '共有リンクの設定' },
  { tag: 'publish', title: '公開後の表示', q: 'b3', at: 0.9, text: [
    '## 訪問者カウンター', '',
    '訪問者カウンターは、展示ルームを公開してから **48 時間** たつと表示されます。それまでは「集計中」と出ます。',
    '公開範囲を「非公開」に戻すと、カウンターは 0 に戻ります。'] },
  { tag: 'publish', title: '埋め込みと QR コード' },
  { tag: 'trouble', title: '編集画面の読み込み', q: 'n5', at: 0.1, text: [
    '## 編集画面が真っ白のまま', '',
    '編集画面が真っ白のまま何も出ないときは、ブラウザの **広告ブロック** などの拡張機能が読み込みを止めていることがあります。拡張機能を切るか、hakoniwa.example を除外してください。'] },
  { tag: 'trouble', title: '保存できない' },
  { tag: 'trouble', title: '表示が崩れる' },
  { tag: 'trouble', title: '動作が重い' },
];

// 難しい問題の決め手 (--hard のときだけ)。どれも「## 補足」の節に、ページの中ほど (50%) に置く。
// 利用者の言い方 (困りごと) とページの題名・見出しをわざとずらしてある (説明文 → キャプション、夜に暗い → 動作が重い、など)
const HARD_TEXT = {
  '案内板とキャプション': ['h1', 'キャプションは、スマートフォンで見ると最初の **80 文字** だけが表示されます。それより後ろは「続きを読む」を押すと表示されます。'],
  '共有リンクの設定': ['h2', '公開範囲を「パス限定」にした展示ルームの共有リンクを開くと、見る人は **4 桁の閲覧コード** を聞かれます。閲覧コードは公開設定の画面に表示されています。'],
  '写真のアップロード': ['h3', 'アップロードした写真は、長い辺が **4096 ピクセル** を超えると、自動で縮小されて少しぼやけることがあります。'],
  '動作が重い': ['h4', '照明を「自動」にした展示ルームは、見る人の端末の時刻が **18 時** を過ぎると、夜の明るさに切り替わって暗くなります。'],
  '表示名とプロフィール': ['h5', '画面の言語は、プロフィールの「表示言語」で、日本語・英語・**韓国語** から選べます。'],
  '壁と額縁': ['h6', '展示物の並び順を変えても、見る人の画面には **10 分ほど** 遅れて反映されます。'],
  '埋め込みと QR コード': ['h7', '印刷した QR コードが **3 cm 角** より小さいと、スマートフォンで読み取れないことがあります。'],
};
if (HARD) for (const p of PAGES) if (HARD_TEXT[p.title]) p.hard = { at: 0.5, text: ['## 補足', '', HARD_TEXT[p.title][1]], q: HARD_TEXT[p.title][0] };

// 埋め草の言葉。決め手の言葉 (月光・黒檀・自動再生・訪問者・複製・壁紙の画像・真っ白) は使わない
// n3 (2 つのページにまたがる): p01 (はじめる) の 60% で招待コードの発行、p04 (展示ルーム) の 40% でコードで参加と有効期限。どちらも初期のカテゴリの外
const PARTS = ['額縁', '台座', 'キャプション', '案内板', '展示順', '天井', '入口の扉', '窓', '手すり', '観葉植物', '展示ケース',
  '名札', '床の模様', '影', '反射', '文字の書体', '地図', '目印', 'ラベル', '仕切り', '柱', '階段', '絨毯'];
const PROPS = ['太さ', '色', '余白', '角の丸み', '透明度', '向き', '高さ', '幅', '奥行き', '間隔', '揃え方', '縁取り', '模様', '質感',
  '並び順', '表示の条件', '大きさの単位', '傾き', '明るさの補正', '重なり順'];
const VALUES = ['細い', '標準', '太い', 'なし', '小', '中', '大', '左寄せ', '中央', '右寄せ', '上', '下', '自動', '手動',
  '白', '生成り', '灰', '紺', '若草', '砂色', '0〜100', '1〜12', '0.5 刻み', '2 段階', '5 段階'];
const NOTES = ['変更は保存したあと、見る人の画面に反映されます。', '複数の部品を選んでいるときは、まとめて変わります。',
  'テンプレートから作った展示ルームでは、初期値が異なることがあります。', 'スマートフォンで見たときは、少し小さく表示されます。',
  '元に戻すには、編集画面の「元に戻す」を使います。', '一部の値は、ほかの設定と組み合わせたときだけ選べます。',
  'L 字の展示ルームでは、曲がり角の面には置けません。', '書き出した画像には反映されません。'];

let seed = 20261202;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const bytes = (s) => Buffer.byteLength(s, 'utf8');

// 埋め草の節を 1 つ作る (約 1 KB)
function section(no) {
  const part = pick(PARTS);
  const lines = [`## ${no}. ${part}の設定`, '', `${part}について、${pick(PROPS)}と${pick(PROPS)}を変えられます。${pick(NOTES)}`, '',
    '| 項目 | 選べる値 | 初期値 | 補足 |', '| --- | --- | --- | --- |'];
  for (let i = 0; i < 6; i++) lines.push(`| ${part}の${pick(PROPS)} | ${pick(VALUES)}・${pick(VALUES)}・${pick(VALUES)} | ${pick(VALUES)} | ${pick(NOTES)} |`);
  lines.push('', `- ${pick(NOTES)}`, '');
  return lines.join('\n');
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.copyFileSync(path.join(SRC, 'tags.json'), path.join(OUT, 'tags.json'));
const baseOrder = ['index', 'getting-started', 'works-list', 'editor', 'publish', 'troubleshooting', 'terminology'];
for (const slug of baseOrder) fs.copyFileSync(path.join(SRC, `${slug}.md`), path.join(OUT, `${slug}.md`));

// 足すページの題名: 部品 × 用件の組み合わせ (決め手の言葉は使わない)。p01〜p23 の後ろに足すので、p01〜p23 の中身は変わらない
const TAGS = ['start', 'rooms', 'media', 'look', 'publish', 'trouble'];
const KINDS = ['の置き方', 'の色を変える', 'の大きさを変える', 'を非表示にする', 'を並べ替える'];
for (let i = 0; i < EXTRA; i++) PAGES.push({ tag: TAGS[i % TAGS.length], title: `${PARTS[i % PARTS.length]}${KINDS[Math.floor(i / PARTS.length) % KINDS.length]}` });
const order = [...baseOrder];
const placed = [];
PAGES.forEach((p, i) => {
  const slug = `p${String(i + 1).padStart(2, '0')}`;
  const head = ['---', `title: ${p.title}`, `description: ${p.title}について、設定項目と注意点をまとめたページ`, `tags: ${p.tag}`, '---',
    `# ${p.title}`, '', `「${p.title}」について、編集画面の「設定」パネルで変えられる項目と、注意点をまとめています。`, ''].join('\n');
  // 指定の大きさまで節を足す。決め手は、その位置に来た節の切れ目に入れる
  const inserts = [p.q && { at: AT && (AT.q === p.q || (AT.q === 'all' && p.q)) ? AT.at : p.at, text: CROSS && p.cross ? [...p.text, ...p.cross] : p.text, q: p.q }, p.extra && { ...p.extra, q: `${p.q}-extra` }, p.hard].filter(Boolean).sort((a, b) => a.at - b.at);
  const body = [];
  let size = bytes(head);
  let no = 1;
  while (size < SIZE) {
    const next = inserts[0];
    if (next && size >= next.at * SIZE) {
      const t = ['', ...next.text, ''].join('\n') + '\n';
      placed.push({ q: next.q, page: slug, at: next.at, actual: size / SIZE });
      body.push(t); size += bytes(t); inserts.shift();
      continue;
    }
    const s = section(no++);
    body.push(s); size += bytes(s) + 1;
  }
  for (const next of inserts) { body.push(['', ...next.text, ''].join('\n')); placed.push({ q: next.q, page: slug, at: next.at, actual: 1 }); }
  fs.writeFileSync(path.join(OUT, `${slug}.md`), head + body.join('\n'));
  order.push(slug);
});
// 足したページがあるときは、目次で決め手のページ (p01〜p23) より前に並べる
if (EXTRA) { const fixed = order.filter((x) => !/^p\d+$/.test(x) || Number(x.slice(1)) <= 23); const added = order.filter((x) => !fixed.includes(x)); order.length = 0; order.push(...baseOrder, ...added, ...fixed.filter((x) => !baseOrder.includes(x))); }
fs.writeFileSync(path.join(OUT, 'order.json'), JSON.stringify(order));
console.log(`${path.basename(OUT)}/ を作りました: ${order.length} ページ (架空のページは 1 つ約 ${SIZE} バイト)`);
for (const p of placed) console.log(`  決め手 ${p.q} → ${p.page} (ページの ${(p.actual * 100).toFixed(0)}% の位置)`);
