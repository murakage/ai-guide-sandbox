// 「AI に聞く」の共通部品。ガイドサイトの各ページと、ダミーアプリの「?」ダイアログの両方が使う。
// AI は動かさない。質問文を作って、選んだ AI のページを「質問文が入った状態」で開くだけ (メーラーの mailto: と同じ考え方)。
//
// 送るのは「こちらで決めた固定の文 + ガイドの URL + 利用者が自分で書いた文」だけ。
// 作品名・ID・メールアドレスなどは入れない。

export const AIS = [
  // hints=search: ChatGPT に Web を見に行かせる (渡した URL を読ませるため)
  { id: 'chatgpt', name: 'ChatGPT', url: (q) => `https://chatgpt.com/?hints=search&q=${encodeURIComponent(q)}` },
  { id: 'claude', name: 'Claude', url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
];

// 根拠には、読んだ AI 向けのページ (ai/<ページ>.md) の URL をそのまま添えてもらう。
// 2026-12-04 までは各ページの先頭の「出典」にある人向けの URL を添えてもらっていたが、AI しか見ないページなので「出典」の行は外した
const RULES = 'ガイドに書いていないことは推測せず、「ガイドには書かれていない」と伝えてください。回答には根拠にしたページの URL を添え、最後に、実際に開いたガイドの URL をすべて挙げてください。';

// ガイドのいちばん上の場所。アプリは /app/ の下にあるので 1 つ上がガイド。
export function guideRoot() {
  return new URL(location.pathname.includes('/app/') ? '../' : './', location.href);
}
export const guideUrl = (file) => new URL(file, guideRoot()).href;
const AI_TOP = 'ai/index.html'; // AI 向けのトップ (HTML の目次)

// ---------- 標準: この画面のページ + AI 向けのトップ (2026-12-02〜) ----------
// ガイドは原稿 1 つから、人向けのサイト (ルート) と AI 向けのサイト (ai/) を作る。AI には AI 向けのほうを渡す。
// 質問文には URL を 2 つだけ書く: この画面のページ (ai/<ページ>.md) と、AI 向けのトップ (ai/index.html = HTML の目次)。
// ChatGPT はテキスト (llms.txt) の中の URL は開けない (取得エラー) が、HTML の目次の <a> のリンクならたどれた (15 回目の検証)。
// 目次の HTML には各ページの題名・説明・カテゴリが並ぶので、AI は困りごとに近いページを選んで開ける。
// 全ページの URL を質問文に並べる形 (12 回目) は、ChatGPT が上から全部開いてしまい読む量が増えるのでやめた。

// ページの一覧。build.mjs が作る pages.json を読む: { proof, pages: [{ slug, title, description, tags, bytes }] }
// 合言葉の入った検証用の版なら、配列の proof が true になる
let pagesCache;
export function loadPages() {
  pagesCache ??= fetch(guideUrl('pages.json'))
    .then((r) => (r.ok ? r.json() : { pages: [] }))
    .then((j) => Object.assign(j.pages, { proof: !!j.proof }))
    .catch(() => []);
  return pagesCache;
}

// 検証用の版だけ: ガイドに埋めた合言葉を書き出してもらい、AI が本当に開いて、どこまで読んだかを確かめる。
// 合言葉を探すために余計に開かないよう、見つけた分だけでよいと書く
const proofLines = (list) => (list.proof
  ? ['確認用: 開いたガイドの中に「合言葉」という行があれば、答えの最後に、見つけた合言葉をすべて、どの URL にあったかと一緒に書き出してください。合言葉を探すためだけにガイドを開く必要はありません。']
  : []);

// 目次からたどるときの決まり。ChatGPT は開かずに「確認した」「書かれていない」と答えたことがある (6 回目) ので明記する
const TOC_LEAD = [
  'この画面のガイドに答えが無いときは、目次の中から題名が困りごとに近いページのリンクを開いて、最後まで読んでください。「ガイドには書かれていない」と答える前に、近いページを実際に開いてください。開いていないページを「確認した」と書かないでください。',
  '続けて質問されたときも、前の答えや記憶に頼らず、毎回このガイドで調べ直してください。',
];

// 会話形式: あいまいな困りごとは、答える前に 1 問だけ聞き返してもらう (2026-12-03〜)。
// 19 回目: あいまいな困りごと 6 つで、この行ありは 5 問正解・1 問半分、なしは 4 問正解・2 問不正解。
// はっきりした困りごとでは聞き返さずにすぐ答えた (往復は増えない)
const ASK_BACK = '困りごとがあいまいで答えが決まらないときは、答える前に、選択肢つきの質問を 1 つだけしてください。';

// ② アプリから: 困りごとと今いる画面を添えて、答えてもらう。
// 2026-12-10〜: 34 回目の「基準」と同じ質問文 (x34/runner34.js の prompt から、検証用の行を除いたもの)。
// 渡す URL は目次だけ。この画面のページの URL は渡さない (近い情報で止まる・質問文が長くなる)。
// ガイドで足りないときは Web や一般の情報で補ってよいが、「ガイド外の情報」という見出しの下に分けて書いてもらう (2026-12-25 に決定。基準からの違いはこの一文だけ)。
// 今のプランは渡さない (渡さなくても正解し、渡すと関係の無い質問でもプランの話が増えたため。2026-12-25 に決定)。
// 利用者にカテゴリは選ばせない (2026-12-03〜)。どのページを開くかは AI が目次から選ぶ。
// pageFile は使わないが、呼び出し側 (app/index.html) との互換のために受け取る
export function appPrompt({ screen, trouble, allPages = [] }) {
  return [
    '「ハコニワ Studio」について、次の質問に答えてください。', '',
    '【質問】', trouble || '(ここに困っていることを書いてください)', '',
    '【今開いている画面】', screen, '',
    '【使い方ガイド】', guideUrl(AI_TOP),
    'Web 検索より先に、この目次の題名・説明・見出しの中から、質問と同じ言葉や同じ意味の言葉を含むページを開いてください。目次だけで内容を推測せず、ページを開いて確認してから回答してください。', '',
    '【答え方】',
    '- ガイドの内容をもとに回答し、根拠にしたページの URL を書いてください。',
    '- ガイドに書かれていない場合は、「ガイドには書かれていません」と書いてください。',
    '- ガイドの内容だけでは答えられない場合や、回答が不十分な場合は、Web 検索や一般的な情報で補ってください。Web 検索や一般的な情報で補った内容は、ガイドの内容と混ぜず、「ガイド外の情報」という見出しの下に分けて書いてください。',
    '- 質問があいまいな場合のみ、回答の前に選択肢つきの質問を 1 つしてください。',
    ...proofLines(allPages),
  ].join('\n');
}

// ① ガイドのページから: そのページと目次を読ませて、質問を待ってもらう
export function pagePrompt(mdUrl, { allPages = [] } = {}) {
  return [
    `${mdUrl} を読んで、「ハコニワ Studio」の使い方について質問に答えられるようにしてください。`,
    `ガイドの目次: ${guideUrl(AI_TOP)}`,
    '質問に答えるときは、このページに答えが無ければ、目次の中から題名が困りごとに近いページのリンクを開いて、最後まで読んでください。開いていないページを「確認した」と書かないでください。続けて質問されたときも、毎回このガイドで調べ直してください。',
    ASK_BACK,
    RULES,
    ...proofLines(allPages),
  ].join('\n');
}

// 質問文をコピーしてから AI を開く (URL で質問を受け取れなかったときも、貼り付ければ済むように)
export async function openInAi(aiId, text) {
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch {}
  const ai = AIS.find((a) => a.id === aiId);
  if (ai) window.open(ai.url(text), '_blank', 'noopener');
  toast(ai
    ? `${ai.name} を開きました。${copied ? '質問文はコピー済みなので、入っていなければ貼り付けてください。' : ''}`
    : copied ? '質問文をコピーしました。お使いの AI に貼り付けてください。' : 'コピーできませんでした。');
}

export function toast(msg) {
  const el = document.createElement('div');
  el.className = 'ask-toast';
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}

// ガイドのページの右上に置くメニュー
export function mountPageMenu(host) {
  const mdUrl = new URL(host.dataset.askPage, location.href).href;
  host.innerHTML = `
    <button class="ask-btn" aria-haspopup="menu" aria-expanded="false">✨ AI に聞く ▾</button>
    <div class="ask-list" role="menu" hidden>
      ${AIS.map((a) => `<button role="menuitem" data-ai="${a.id}"><b>${a.name} で聞く</b><small>このページを読ませて質問する</small></button>`).join('')}
      <button role="menuitem" data-ai="copy"><b>質問文をコピー</b><small>ほかの AI に貼り付けて使う</small></button>
      <button role="menuitem" disabled><b>MCP で登録</b><small>準備中 (段階 C で追加)</small></button>
    </div>`;
  const btn = host.querySelector('.ask-btn');
  const list = host.querySelector('.ask-list');
  const setOpen = (open) => { list.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(list.hidden); });
  document.addEventListener('click', () => setOpen(false));
  // ページの一覧は先に読んでおく (押してから待つと、ブラウザが新しいタブを開かせないことがある)
  let allPages = [];
  loadPages().then((p) => { allPages = p; });
  list.addEventListener('click', (e) => {
    const item = e.target.closest('[data-ai]');
    if (!item) return;
    setOpen(false);
    openInAi(item.dataset.ai, pagePrompt(mdUrl, { allPages }));
  });
}

// ---------- 検証用: ページの URL を全部並べる形 (12〜15 回目の A) ----------
// 標準では使わない。上の段: この画面のページ → 選んだカテゴリのページ (題名・説明・URL) → 目次。下の段: 残りのページ (題名と URL)
const REST_LEAD = [
  '上のガイドに答えが無いときは、「ガイドには書かれていない」と答える前に、次のほかのページから、題名が困りごとに近いものを実際に開いて、最後まで読んでください。開いていないページを「確認した」と書かないでください。',
  '続けて質問されたときも、前の答えや記憶に頼らず、毎回このガイドで調べ直してください。',
];
// 「ガイド全体の目次」の llms.txt は、2026-12-07 から検証用の版 (--bundles) にしか無い (標準と /p*/ では開けない)
export function appPromptPages({ screen, trouble, pageFile, allPages = [], chosenIds = [] }) {
  const here = pageFile.replace(/\.md$/, '');
  const chosen = allPages.filter((p) => p.slug !== here && p.tags.some((t) => chosenIds.includes(t)));
  const rest = allPages.filter((p) => p.slug !== here && !chosen.includes(p));
  return [
    `「ハコニワ Studio」を使っています。今は「${screen}」です。`,
    `困っていること: ${trouble || '(ここに困っていることを書いてください)'}`,
    '',
    'Web 検索より先に、次の使い方ガイドを上から順に読んで答えてください。',
    `- この画面のガイド: ${guideUrl(`ai/${pageFile}`)}`,
    ...chosen.map((p) => `- ${p.title}〔${p.description}〕: ${guideUrl(`ai/${p.slug}.md`)}`),
    ...(chosen.length ? [] : ['- 下の「ほかのページ」から、困りごとに合うものを選んで開いてください。']),
    `- ガイド全体の目次: ${guideUrl('llms.txt')}`,
    '',
    ...REST_LEAD,
    ...rest.map((p) => `- ${p.title}: ${guideUrl(`ai/${p.slug}.md`)}`),
    RULES,
    ...proofLines(allPages),
  ].join('\n');
}

// ---------- 検証用: まとめ (束) の形 (4〜11 回目) ----------
// 標準では使わない。/big/・/big2/ などの検証用の版と、検証記録の再現のために残す (質問文の言葉は当時のまま)。
// 検証用の版は build.mjs --bundles で tags/ のまとめを作る
// タグ (話題) の一覧。build.mjs が作る tags/index.json を読む。
// { proof, tags: [{ id, label, hint, files: [{ path, bytes, pages }] }] }。読めなければ空 (束なしの質問文になる)
// 返すのはタグの配列。合言葉の入った検証用の版なら、配列の proof が true になる
let tagsCache;
export function loadTags() {
  tagsCache ??= fetch(guideUrl('tags/index.json'))
    .then((r) => (r.ok ? r.json() : { tags: [] }))
    .then((j) => Object.assign(j.tags, { proof: !!j.proof }))
    .catch(() => []);
  return tagsCache;
}

// ①プロンプトの比較用の言い足し (variant で選ぶ。既定は無し)。
// toc: 束の先頭の「このまとめの見出し一覧」を使って、該当する見出しの本文を読ませる (10 回目の版 /big2-toc/ 向け)
const VARIANT_LINES = {
  toc: ['大きいまとめは、一度に全部を読めないことがあります。各まとめの先頭にある「このまとめの見出し一覧」で、困りごとに近い見出しを探し、その見出しの本文を必ず読んでください。困りごとと言い方が違っても、意味が近い見出しは確かめてください。'],
};
const variantLines = (variant) => VARIANT_LINES[variant] ?? [];


// 1 つのタグの束を「名前: URL」の行にする。分かれているときは (1/2) のように番号を付ける。
// withHint なら 1 つ目に話題の中身 (hint) を添える。AI が困りごとに合う話題を選べるように
function bundleLines(t, wrap = (name) => name, withHint = false) {
  const n = t.files.length;
  return t.files.map((f, i) =>
    `- ${wrap(t.label)}${n > 1 ? ` (${i + 1}/${n})` : ''}${withHint && i === 0 ? ` 〔${t.hint}〕` : ''}: ${guideUrl(f.path)}`);
}

// 上の段で見つからないときと、続けて聞かれたときの備え。ChatGPT は目次 (llms.txt) の中のリンクをたどれないので、
// 全部のタグの束の URL を質問文に直接書いておく。全文 (llms-full.txt) は大きすぎて途中で切れるので渡さない。
// ChatGPT は新しい会話の 1 問目で、下の束を開かずに「確認した」「書かれていない」と答えた (6 回目) ので、
// 「書かれていない」と言う前に実際に開くこと・開いていないものを確認済みと書かないことを明記する
function followUpLines(allTags, chosenIds) {
  const rest = allTags.filter((t) => !chosenIds.includes(t.id));
  if (!rest.length) return [];
  return [
    '',
    '上のガイドに答えが無いときは、「ガイドには書かれていない」と答える前に、次の話題ごとのまとめから、〔 〕の中身が困りごとに近いものを実際に開いて、最後まで読んでください。分かれているまとめは、続きも開いてください。開いていないまとめを「確認した」と書かないでください。',
    '続けて質問されたときも、前の答えや記憶に頼らず、毎回このガイドで調べ直してください。',
    ...rest.flatMap((t) => bundleLines(t, undefined, true)),
  ];
}

// ① ガイドのページから: そのページと、そのページのタグの束を読ませて、質問を待ってもらう
export function pagePromptBundles(mdUrl, { allTags = [], pageTags = [] } = {}) {
  const chosen = allTags.filter((t) => pageTags.includes(t.id));
  return [
    `${mdUrl} を読んで、「ハコニワ Studio」の使い方について質問に答えられるようにしてください。`,
    ...(chosen.length ? ['このページと同じ話題のまとめ:', ...chosen.flatMap((t) => bundleLines(t))] : []),
    `ガイド全体の目次: ${guideUrl('llms.txt')}`,
    ...followUpLines(allTags, pageTags),
    RULES,
    ...proofLines(allTags),
  ].join('\n');
}

// ② アプリから: 今いる画面・選んだ話題・困りごとを添えて、答えてもらう。
// 近いものから順に URL を渡す: この画面のページ → 選んだ話題のまとめ → 目次。そのあとに残りの話題のまとめ
// chosenIds が空なら「わからない」(話題は AI に選んでもらう)
export function appPromptBundles({ screen, trouble, pageFile, allTags = [], chosenIds = [], variant }) {
  const chosen = allTags.filter((t) => chosenIds.includes(t.id));
  return [
    `「ハコニワ Studio」を使っています。今は「${screen}」です。`,
    `困っていること: ${trouble || '(ここに困っていることを書いてください)'}`,
    '',
    'Web 検索より先に、次の使い方ガイドを上から順に読んで答えてください。',
    `- この画面のガイド: ${guideUrl(`ai/${pageFile}`)}`,
    ...chosen.flatMap((t) => bundleLines(t, (name) => `話題のまとめ「${name}」`)),
    ...(chosen.length || !allTags.length ? [] : ['- 話題は下の「話題ごとのまとめ」から、困りごとに合うものを選んで開いてください。']),
    `- ガイド全体の目次: ${guideUrl('llms.txt')}`,
    ...followUpLines(allTags, chosenIds),
    ...variantLines(variant),
    RULES,
    ...proofLines(allTags),
  ].join('\n');
}
