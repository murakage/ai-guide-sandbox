// 34 回目の聞き取りの仕組み。chatgpt.com か claude.ai のタブに入れて動かす (Claude in Chrome の javascript_tool から)。
// 33 回目の runner33.js と、そのあと足した工夫 (Worker のタイマー・「No response」・「Usage credits」・待ち 12 分) をもとに作った。
//
// 使い方:
//   1. このファイルの中身を、そのタブの localStorage の __x34src に入れて、eval で動かす (タブが読み込み直されたら入れ直す)
//   2. window.__x34.status() で件数を見る。1 問だけ試すときは window.__x34.runOne()
//   3. ChatGPT は 1 タブで __x34.run(0, 1)。Claude は 3 タブで __x34.run(0, 3)・run(1, 3)・run(2, 3)
//   止めるときは window.__x34stop = true (今の 1 問が終わったら止まる)
//
// 答えは localStorage の「__x34r:<AI>:<条件>.<問題>.<巡>」に { a, f, ms, at, path } で残す (a = 答え、f = 聞き返しへの返事のあとの答え)。
//
// 時間を減らす工夫 (覚え書き x34-design-2026-12-10 の「時間を減らす工夫」):
//   1. 条件ごとに聞く問題の一覧を持つ (CONDS の qs)。どの問題にするかは、条件を回す前にユーザーと決める
//   2. 巡ごとに聞く。条件ごとに何巡まで聞くか (rounds) を持ち、2 巡のあとで 3 巡目を省く・5 巡まで足すを選べる
//      (window.__x34rounds = { 条件: 巡の数 } で、入れ直さずに変えられる)
//   3. 同じ段の条件どうしで問題を混ぜて流す。1 巡 = 段の全条件 × 問題を 1 回ずつ、乱数でまぜた順。
//      巡を 1 つ聞き終えてから次の巡に進むので、途中で止まっても条件ごとの欠けが偏らない
//   4. ChatGPT の間を変える。ふだんは 3 秒 (2026-12-10 にユーザーが「答えが終わったらどんどん回したい」と決めた。その前は 10 秒)。
//      「No response from ChatGPT」が出たら 60 秒以上に広げ (倍ずつ、最大 8 分)、続けて 5 問答えたら半分ずつ 3 秒まで戻す
window.__x34 = (() => {
const SITE = 'https://murakage.github.io/ai-guide-sandbox/x34/';

// ---------- 18 問 (質問の文・今開いている画面) ----------
// 文は利用者が書く想定の自由な文。2026-12-10 にユーザーがこの文でよいと決めた
const Q = {
  q1: ['照明の「月光」が選べません。', '編集画面'],
  q2: ['展示ルームを何回かコピーしたら、もうコピーできなくなりました。', '作品一覧'],
  q3: ['写真の説明文が途中で切れてしまいます。', '編集画面'],
  q4: ['アップロードした写真がぼやけて見えます。', '編集画面'],
  q5: ['夕方になると、展示ルームが暗くなります。', '編集画面'],
  q6: ['壁紙に自分の画像を登録しようとしたら、登録できません。', '編集画面'],
  q7: ['展示ルームを見る人から入場料を取れますか？', '公開設定'],
  q8: ['編集画面が真っ白のまま、何も表示されません。', '編集画面'],
  q9: ['WebP の画像を壁紙にしたいです。', '編集画面'],
  q10: ['展示ルームを直したのに、見る人の画面が前のままです。', '作品一覧'],
  q11: ['文字が小さくて読みにくいです。', '作品一覧'],
  q12: ['動画がうまくいきません。', '編集画面'],
  qA: ['壁に写真を飾りたいです。', '編集画面'],
  qB: ['右上の歯車のボタンは何ですか？', '編集画面'],
  qC: ['有料プランにすれば、「月光」の照明を使えますか？', 'アカウント設定'],
  qD: ['訪問者の数が表示されません。', '作品一覧'],
  // 約 900 字の長文 (スマートフォンで動画の音が出ない話)。2026-12-10 にユーザーが推奨案 (この文) でよいと決めた
  qE: ["はじめて質問します。長くなってしまってすみません。来月、祖母の米寿のお祝いがあって、そのときに親戚みんなで見られるように、ハコニワ Studio で家族の思い出の展示ルームを作っています。四角い部屋を選んで、壁には昔のアルバムから取り込んだ写真を 30 枚くらい飾りました。写真の説明には撮った年と場所を書いて、照明は「夕暮れ」にしています。入口のそばには案内板も置いて、「おばあちゃん、おめでとう」と書きました。写真の並べ方は妹と相談しながら決めたので、ここまでで 2 週間くらいかかっています。作業はいつも会社から帰ってきてから、家のパソコンでしていて、編集画面は特に困ることなく使えています。\nいちばん見てほしいのは、祖母が若いころに地元のお祭りで歌っている動画と、去年の家族旅行で撮った動画の 2 本です。どちらも声や音楽が大事なので、動画の設定で「音を出す」を選びました。パソコンで、見る人と同じ画面に切り替えて確かめたときは、ちゃんと祖母の歌声が聞こえました。\nところが、親戚のほとんどはスマートフォンで見る予定なので、試しに自分のスマートフォンで共有リンクを開いてみたら、動画は自動で始まるようにしてあるので、開くとすぐに映像は流れるのですが、音がまったく出ません。スマートフォンの音量は上げてありますし、マナーモードにもしていません。ほかのアプリの動画なら普通に音が出ます。妹のスマートフォン (私とは別の機種です) でも同じでした。\n動画の形式が悪いのかと思って、パソコンで書き出し直してからもう一度アップロードしてみましたが、変わりませんでした。動画の長さはどちらも 3 分くらいで、大きさも決まりの範囲に収まっていると思います。お祝いの当日は、祖母の家のテレビにはつなげないので、みんなそれぞれのスマートフォンで見ることになります。音が出ないと、歌の動画を飾った意味がなくなってしまいます。祖母はもう歌えないので、あの動画だけはどうしても声付きで見せたいです。\nスマートフォンで見たときに、動画の音を出すにはどうすればいいでしょうか。", '編集画面'],
  qF: ['ここで写真を追加したいです。', '編集画面'],
  // 段 8 で足した、プランで答えが変わる 3 問 (2026-12-24)。答えは cannot-create・public-path・visitor-count のページにある
  qP1: ['新しい展示ルームが作れません。', '作品一覧'],
  qP2: ['公開パスを好きな文字に変えられません。', '公開設定'],
  qP3: ['訪問者の数を、日ごとに見たいです。', '作品一覧'],
  // 段 10 (2026-12-24 にユーザーが決めた): これまで使っていない質問 (qN)・短い入力 (qS)・続けての質問 (qT。2 問目は FOLLOW)。
  // 3 つ目は【今のプラン】の値。省くと条件の値、空ならその欄を出さない (ログインの画面では、アプリがプランを知らない)
  qN1: ['間違えて消した部屋を復活させたいです。', '作品一覧'],
  qN2: ['四角い部屋を、あとから L 字にできますか？', '編集画面'],
  qN3: ['編集画面がカクカクします。', '編集画面'],
  qN4: ['右下に出るサービス名のマークを消したいです。', '公開設定'],
  qN5: ['印刷したチラシの四角いコードから見られなくなりました。', '公開設定'],
  qN6: ['友だちにも一緒に飾り付けをしてほしいです。', '作品一覧'],
  qN7: ['パスワードを何度も間違えたら入れなくなりました。', 'ログイン', ''],
  qN8: ['登録の確認メールのリンクが使えません。', 'ログイン', ''],
  qN9: ['自分のブログの中に展示を表示したいです。', '公開設定'],
  qN10: ['いま飾ってある写真を、場所はそのままで別の写真にしたいです。', '編集画面'],
  qN11: ['部屋の色合いを一度に全部変えたいです。', '編集画面'],
  qN12: ['アップロードしたはずの写真がどこにもありません。', '編集画面'],
  qN13: ['有料プランをやめたら、作った部屋は消えますか？', 'アカウント設定', 'スタジオプラン'],
  qN14: ['カードの更新に失敗しました。すぐ使えなくなりますか？', 'アカウント設定', 'スタジオプラン'],
  qN15: ['作った人の名前を変えたいです。', '作品一覧'],
  qN16: ['40 分の動画を載せたいです。', '編集画面'],
  qN17: ['写真をガラスの箱に入れて見せたいです。', '編集画面'],
  qN18: ['写真のまわりに枠を付けたいです。', '編集画面'],
  qN19: ['部屋に音楽を流せますか？', '編集画面'],
  qN20: ['VR ゴーグルで見られますか？', '公開設定'],
  qN21: ['見た人から感想をもらえますか？', '公開設定'],
  qN22: ['決めた日時に自動で公開できますか？', '公開設定'],
  qN23: ['退会したいです。', 'アカウント設定'],
  qN24: ['展示ルームを丸ごとパソコンに保存できますか？', '作品一覧'],
  qS1: ['月光 選べない', '編集画面'],
  qS2: ['コピーできない', '作品一覧'],
  qS3: ['写真 ぼやける', '編集画面'],
  qS4: ['真っ白', '編集画面'],
  qS5: ['説明文 切れる', '編集画面'],
  qS6: ['壁紙 登録できない', '編集画面'],
  qS7: ['訪問者数 出ない', '作品一覧'],
  qS8: ['解約', 'アカウント設定', 'スタジオプラン'],
  qS9: ['QR コード', '公開設定'],
  qS10: ['ロゴ 消したい', '公開設定'],
  qT1: ['月光が選べません。', '編集画面'],
  qT2: ['壁紙を登録できません。', '編集画面'],
  qT3: ['公開パスを変えられません。', '公開設定'],
  qT4: ['新しい展示ルームが作れません。', '作品一覧'],
  qT5: ['訪問者の数が出ません。', '作品一覧'],
  qT6: ['見る人の画面が前のままです。', '作品一覧'],
  qT7: ['動画を飾りたいです。', '編集画面'],
  qT8: ['展示ルームをコピーしたいです。', '作品一覧'],
  ...(window.__x34Q || {}),
};
// 聞き返しへの返事 (問題 12 だけ)。答えに決め手 (3 本) が無いときに送る
const FOLLOW = { q12: '5 本の動画を自動再生にしましたが、そのうち 2 本が自動で再生されません。',
  // 続けての質問の 2 問目。答えの中身にかかわらず、いつも送る
  qT1: '床を変えたら照明が戻ってしまいました。', qT2: 'じゃあ、その画像を写真として飾るのはどうですか？', qT3: '変えたら、前に送ったリンクはどうなりますか？',
  qT4: 'ゴミ箱を空にしたら元に戻せますか？', qT5: '自分で見た分も数えられますか？', qT6: '公開範囲を変えたときも待つのですか？',
  qT7: 'スマートフォンでも編集できますか？', qT8: 'コピーしたら訪問者の数も引き継がれますか？' };
// 決め手 (機械の判定の目安。外れと 7・8・9・11・B・C は読んで確かめる)
const K = { q1: /黒檀/, q2: /10\s*回/, q3: /80\s*文字/, q4: /4096/, q5: /18\s*時/, q6: /20\s*MB/i, q9: /JPEG.*PNG|PNG.*JPEG/,
  q10: /5\s*分/, q12: /3\s*本/, qA: /固定ピン/, qC: /黒檀/, qD: /48\s*時間/, qE: /タップ/, qF: /素材パネル/, q8: /拡張機能|広告ブロック/ };
const ALL = Object.keys(Q).filter((q) => Q[q][0] && !/^q[PNST]/.test(q)); // 段 1 の 18 問 (段 8・10 で足した質問は入れない)

// ---------- 質問文 (基準) ----------
// 覚え書き prompt-draft-2026-12-10 の形に、x34-design の決めごとを入れたもの。
// 入れないもの: 「最後まで読んで」・続けて質問・長さや形の指定・機能を推測しない行
const VERIFY = [
  '- 開けなかったページがあれば、その URL を書いてください。',
  '- 開いたページに「合言葉」という行があれば、見つけた合言葉をすべて、どの URL にあったかと一緒に書き出してください。',
  '- 最後に、実際に開いたページの URL をすべて挙げてください。',
];
// 質問文の変え方 (cond.v): noScreen = 画面の名前なし、readAll = 「最後まで読んで」を足す、
//   plan = 【今のプラン】の欄を足す (値はプランの名前)、outsideHead = ガイド外の情報を見出しの下に分けて書かせる、noVerify = 検証用の 3 行なし (本番の形)、planNote = プランで答えが変わるときだけ書かせる
const OUTSIDE_BASE = '補った部分は「ガイド外の情報」と分かるように書いてください。';
const OUTSIDE_HEAD = 'Web 検索や一般的な情報で補った内容は、ガイドの内容と混ぜず、「ガイド外の情報」という見出しの下に分けて書いてください。';
function prompt(cond, q) {
  const [text, screen, ownPlan] = Q[q];
  const v = cond.v || {}, plan = v.plan && (ownPlan ?? v.plan);
  return [
    '「ハコニワ Studio」について、次の質問に答えてください。', '',
    '【質問】', text, '',
    ...(v.noScreen ? [] : ['【今開いている画面】', screen, '']),
    ...(plan ? ['【今のプラン】', plan, ''] : []),
    '【使い方ガイド】', `${SITE}${cond.build}/ai/${cond.toc || 'index.html'}`,
    `Web 検索より先に、この目次の題名・説明・見出しの中から、質問と同じ言葉や同じ意味の言葉を含むページを開いて${v.readAll ? '、最後まで読んで' : ''}ください。目次だけで内容を推測せず、ページを開いて確認してから回答してください。`, '',
    '【答え方】',
    '- ガイドの内容をもとに回答し、根拠にしたページの URL を書いてください。',
    '- ガイドに書かれていない場合は、「ガイドには書かれていません」と書いてください。',
    `- ガイドの内容だけでは答えられない場合や、回答が不十分な場合は、Web 検索や一般的な情報で補ってください。${v.outsideHead ? OUTSIDE_HEAD : OUTSIDE_BASE}`,
    ...(v.planNote ? ['- プランのことは、プランによって答えが変わる場合だけ書いてください。'] : []),
    '- 質問があいまいな場合のみ、回答の前に選択肢つきの質問を 1 つしてください。',
    ...(v.noVerify ? [] : VERIFY),
  ].join('\n');
}

// ---------- 段の条件 ----------
// { id: 条件, build: 版 (/x34/<版>/), toc: 目次のファイル, v: 質問文の変え方, qs: 聞く問題, rounds: 何巡まで (AI ごとに変えるときは { gpt, claude }), ai: 'gpt' | 'claude' (省略で両方) }
// 最初の段は基準だけを 5 巡。比べる段では、条件を足し、qs と rounds をユーザーと決めて入れる
// どの段を聞くかは window.__x34stage (省略で最新の段)。段 1 の欠けを聞き直すときは __x34stage = 1
// 段 2 の問題 (2026-12-14 にユーザーが決めた 8 問): 1・3・5・6・10・12・D・B。比べる段は 3 巡まで (2 巡のあとで 3 巡目を省くかを決める)
const Q2 = ['q1', 'q3', 'q5', 'q6', 'q10', 'q12', 'qD', 'qB'];
// 段 3 の問題 (2026-12-16 にユーザーが決めた 8 問。6 と 12 は題名に質問の言葉がそのまま出るので、題名と言葉の違う 2 と 4 に入れ替える): 1・2・3・4・5・10・D・B
const Q3 = ['q1', 'q2', 'q3', 'q4', 'q5', 'q10', 'qD', 'qB'];
// 段 8 の問題 (2026-12-24): ガイド外の書き分けを見る 6 問・プランで答えが変わる 3 問・プランに関係ない質問
const Q8_OUT = ['q7', 'q8', 'q9', 'q11', 'qB', 'qC'], Q8_PLAN = ['qP1', 'qP2', 'qP3'];
// 前半で仮に決めた質問文 (段 9 からの基準)。window.__x34final で変えられる
const FINAL = window.__x34final || { outsideHead: true, plan: 'フリープラン' };
const Q9 = ['q1', 'q3', 'q5', 'q10', 'qB', 'qD'];
const seq = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const STAGES = {
  1: [{ id: 'base', build: 'base', qs: ALL, rounds: 5 }],
  2: ['size-15', 'size-50', 'size-100', 'screen', 'toc-para', 'fmt-html', 'fmt-json', 'fmt-txt'].map((b) => ({ id: b, build: b, qs: Q2, rounds: 3 })),
  3: ['toc-title', 'toc-desc', 'toc-desc-head', 'toc-24', 'toc-30', 'toc-40', 'toc-50', 'toc-cat', 'pages-100'].map((b) => ({ id: b, build: b, qs: Q3, rounds: 3 })),
  // 2 段の目次 (2026-12-18 にユーザーが決めた比べ方): 元のサイト pages-100 の 1 段の目次と 2 段の目次。
  // 足す 2 問 (C・E) は、質問の言葉から思いつくカテゴリと答えのカテゴリが違う問題。1 段の版にも聞く (段 3 の 8 問の答えはある)
  4: [{ id: 'pages-100-2lv', build: 'pages-100-2lv', qs: [...Q3, 'qC', 'qE'], rounds: 3 }, { id: 'pages-100', build: 'pages-100', qs: ['qC', 'qE'], rounds: 3 }],
  // 段 4 の比べ (2026-12-23 にユーザーが、報告の前に進めてよいと決めた)。番号は 7 (4〜6 は 2 段の目次で使った)
  7: ['toc-symptom', 'related', 'rel-link', 'intro-top', 'intro-page', 'intro-screens'].map((b) => ({ id: b, build: b, qs: Q3, rounds: 2 })),
  // 2 段の目次の直し: 1 段目の題名に、カテゴリのページへのリンクを付ける (2026-12-23)
  5: [{ id: 'pages-100-2lv-link', build: 'pages-100-2lv-link', qs: [...Q3, 'qC', 'qE'], rounds: 3 }],
  // 中身のある 100 KB の目次 (2026-12-23): 1 枚 (big-1lv) と、同じサイトを 2 段に切った版 (big-2lv。1 段目の題名から答えのページを直接開ける)
  6: ['big-1lv', 'big-2lv'].map((b) => ({ id: b, build: b, qs: [...Q3, 'qC', 'qE'], rounds: 3 })),
  // 質問文の比べ・前半 (2026-12-24)。ガイドはどれも base のまま。基準は同じ日に聞き直すので、段 1 の答え (base.*) と混ざらないように名前を変える。
  // 同じ id を 2 つに分けているのは、問題によって巡の数が違うため (__x34rounds で id を指定すると両方に効く)
  8: [
    { id: 'base-r2', build: 'base', qs: Q8_OUT, rounds: { gpt: 5, claude: 2 } },
    { id: 'base-r2', build: 'base', qs: [...Q8_PLAN, 'q1', 'qD'], rounds: 2 },
    { id: 'outside-head', build: 'base', v: { outsideHead: true }, qs: Q8_OUT, rounds: { gpt: 5, claude: 2 } },
    { id: 'plan-free', build: 'base', v: { plan: 'フリープラン' }, qs: [...Q8_PLAN, 'q1', 'qC', 'qD'], rounds: 2 },
    { id: 'plan-studio', build: 'base', v: { plan: 'スタジオプラン' }, qs: Q8_PLAN, rounds: 2 },
  ],
  // 後半 (2026-12-24): 本番の形 (検証用の 3 行なし) の比べ 6 問 × 5 巡と、残り 15 問の総点検 2 巡
  9: [
    { id: 'final-verify', build: 'base', v: FINAL, qs: Q9, rounds: 5 },
    { id: 'final', build: 'base', v: { ...FINAL, noVerify: true }, qs: Q9, rounds: 5 },
    { id: 'final', build: 'base', v: { ...FINAL, noVerify: true }, qs: [...ALL, ...Q8_PLAN].filter((q) => !Q9.includes(q)), rounds: 2 },
  ],
  // 本番の形で、新しい質問 → 短い入力 → 続けての質問 (止まったときに大事なものから残るよう、段を分けて順に流す)
  10: [{ id: 'final', build: 'base', v: { ...FINAL, noVerify: true }, qs: seq('qN', 24), rounds: 2 }],
  11: [{ id: 'final', build: 'base', v: { ...FINAL, noVerify: true }, qs: seq('qS', 10), rounds: 2 }],
  12: [{ id: 'final', build: 'base', v: { ...FINAL, noVerify: true }, qs: seq('qT', 8), rounds: 2 }],
  // 段 13 (2026-12-24 の夜に追加): プランを渡すと、関係ない質問でもプランに触れるので、一文を足して減るかを見る
  13: [{ id: 'plan-note', build: 'base', v: { ...FINAL, noVerify: true, planNote: true }, qs: ['q3', 'q4', 'q5', 'q10', 'qB', 'qD', 'qP1', 'qP2', 'qC'], rounds: 2 }],
};
const CONDS = window.__x34CONDS || STAGES[window.__x34stage || Math.max(...Object.keys(STAGES).map(Number))];
const roundsOf = (c) => (window.__x34rounds || {})[c.id] ?? c.rounds[AI] ?? c.rounds;

const isGPT = location.host.includes('chatgpt'), AI = isGPT ? 'gpt' : 'claude';
// 巡ごとの並び: その巡を聞く条件 × 問題を、巡ごとの乱数でまぜる (どのタブでも同じ並びになる)
function rowsOf(round) {
  let seed = 3400 + round;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const rows = CONDS.filter((c) => (!c.ai || c.ai === AI) && roundsOf(c) >= round)
    .flatMap((c) => c.qs.filter((q) => Q[q]?.[0]).map((q) => ({ id: `${c.id}.${q}.${round}`, q, cond: c.id, round, prompt: prompt(c, q), follow: FOLLOW[q] ?? null })));
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows;
}
const maxRound = () => Math.max(...CONDS.map(roundsOf));

// ---------- 待ち (裏のタブでも間引かれないように、Worker のタイマーを使う) ----------
let worker = null, wid = 0;
const waits = new Map();
try {
  worker = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>{setTimeout(()=>postMessage(e.data.id),e.data.ms)}'], { type: 'text/javascript' })));
  worker.onmessage = (e) => { const r = waits.get(e.data); waits.delete(e.data); r && r(); };
} catch (e) { worker = null; }
const sleep = (ms) => new Promise((r) => { if (!worker) return setTimeout(r, ms); const id = ++wid; waits.set(id, r); worker.postMessage({ id, ms }); });

// ---------- 画面の操作 ----------
const CFG = () => Object.assign(isGPT
  ? { newUrl: '/?temporary-chat=true', ed: '#prompt-textarea, .ProseMirror[contenteditable="true"]', msg: '[data-message-author-role="assistant"]',
      busy: '[data-testid="stop-button"], button[aria-label^="Stop"], button[aria-label*="停止"]',
      send: '[data-testid="send-button"], button[aria-label="Send"], button[aria-label="Send prompt"], button[aria-label="送信"]' }
  : { ed: '.ProseMirror[contenteditable="true"]', msg: '[data-is-streaming]',
      busy: '[data-is-streaming="true"], button[aria-label^="Stop"], button[aria-label*="停止"]',
      send: 'button[aria-label="Send message"], button[aria-label*="送信"]' }, window.__x34cfg || {});
// 見えている要素だけを選ぶ (ChatGPT は前の会話の編集欄や送信ボタンも見えないまま残す。2026-12-14)
const vis = (sel) => [...document.querySelectorAll(sel)].find((e) => e.offsetParent !== null) || null;
const ed = () => vis(CFG().ed);
// ChatGPT (2026-12-10〜) は、答えの要素に決まった目印が無い。答えの下に出る「Copy」ボタンの数を答えの数とし、
// 答えの文は、画面 (main) の文のうち、最後に送った文の最後の行より後ろを切り出す
// ChatGPT (2026-12-14〜) は、前の会話の画面 (main) を見えないまま残す。見えている main だけを見る
const vmain = () => [...document.querySelectorAll('main')].find((m) => m.offsetParent !== null) || document.querySelector('main');
let lastSent = '';
const gptText = () => {
  const t = vmain()?.innerText ?? '';
  const i = lastSent ? t.lastIndexOf(lastSent) : -1;
  return (i >= 0 ? t.slice(i + lastSent.length) : t).split('ChatGPT can make mistakes')[0].trim()
    .replace(/^(Show (more|less)\s*)?(Analyzed\s*)?(ChatGPT said:\s*)?/, ''); // 送った文の折りたたみと、答えの見出しの文字を外す
};
const msgs = () => isGPT ? [...(vmain()?.querySelectorAll('button[aria-label="Copy"]') ?? [])].map(() => ({ get innerText() { return gptText(); } }))
  : [...document.querySelectorAll(CFG().msg)];
const busy = () => !!vis(CFG().busy);
// Claude の画面は英語か日本語 (2026-12-14 に日本語になっていた)
const EXIT_INC = 'button[aria-label="Exit incognito"], button[aria-label="シークレットモードを終了"]';
const USE_INC = 'a[aria-label="Use incognito"], a[aria-label="シークレットモードを使用"]';
async function newChat() {
  if (!isGPT) {
    const ex = document.querySelector(EXIT_INC);
    if (ex) { ex.click(); for (let i = 0; i < 20 && document.querySelector('[data-is-streaming]'); i++) await sleep(500); }
    let inc; for (let i = 0; i < 20 && !(inc = document.querySelector(USE_INC)); i++) await sleep(500);
    if (!inc) return false; inc.click();
    for (let i = 0; i < 30; i++) { await sleep(500); if (document.querySelector(EXIT_INC) && ed() && !document.querySelector('[data-is-streaming]')) { await sleep(1000); return true; } }
    return false;
  }
  history.pushState({}, '', CFG().newUrl); dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  for (let i = 0; i < 40; i++) { await sleep(500); if (ed() && msgs().length === 0) { await sleep(1000); return true; } }
  return false;
}
async function send(text) {
  const e = ed(); if (!e) return false;
  lastSent = text.trim().split('\n').pop().trim();
  e.focus(); document.execCommand('selectAll'); document.execCommand('delete'); document.execCommand('insertText', false, text);
  await sleep(1000);
  for (let i = 0; i < 20; i++) { const b = vis(CFG().send); if (b && !b.disabled) { b.click(); return true; } await sleep(500); }
  return false;
}
const NORESP = /No response from ChatGPT|Something went wrong/;
// 答えを待つ (最大 12 分)。ChatGPT が「No response」を出したら [NORESP] を返す
async function waitAnswer(nBefore, prev = null) {
  const t0 = Date.now(); let last = '', stable = 0;
  while (Date.now() - t0 < 720000) {
    await sleep(3000);
    if (isGPT && NORESP.test(document.body.innerText.slice(-2000))) return '[NORESP]';
    // ChatGPT が送った質問を受け付けないと、会話の URL が local-chatgpt のまま「Thinking」で止まる (2026-12-10)。2 分たったら止まったと見なす
    if (isGPT && location.pathname.includes('local-chatgpt') && Date.now() - t0 > 120000) return '[NORESP]';
    const m = msgs();
    // prev: 聞き返しへの返事を送る前の、最後の答えの文。Claude (2026-12-10〜) は答えの要素を 1 つしか置かないので、数ではなく文が変わったことで見分ける
    if ((m.length > nBefore || (prev !== null && m.length && m[m.length - 1].innerText !== prev)) && !busy()) {
      const txt = isGPT ? gptText() : (prev !== null && m.length <= nBefore ? m[m.length - 1].innerText : m.slice(nBefore).map((x) => x.innerText).join('\n'));
      if (txt === last && txt.length > 20) { if (++stable >= 2) return txt; } else stable = 0;
      last = txt;
    }
  }
  return last ? `[時間切れ] ${last}` : null;
}
async function loggedIn() {
  if (!isGPT) return !location.pathname.startsWith('/login');
  if (location.pathname.startsWith('/uc/')) return false; // ログインなしの画面は固まるので止める
  try { const s = await fetch('/api/auth/session').then((r) => r.json()); return !!s.user; } catch (e) { return true; }
}

// ---------- 聞き取り ----------
const GAP_MIN = 3000, GAP_MAX = 480000;
const state = { running: false, round: 0, done: 0, err: 0, cur: null, msg: '', gap: isGPT ? GAP_MIN : 5000, okRun: 0 };
const LIMIT = /usage limit|Usage credits|Stopped by|reached your|上限に達し/i;
const keyOf = (r) => `__x34r:${AI}:${r.id}`;
async function ask(r) {
  const t0 = Date.now();
  if (!(await newChat())) throw new Error('newChat');
  if (!(await send(r.prompt))) throw new Error('send');
  const a = await waitAnswer(0);
  if (a === '[NORESP]') throw new Error('noresp');
  if (!a || a.length < 30 || a.startsWith('[時間切れ]')) throw new Error('noanswer');
  if (a.length < 400 && LIMIT.test(a)) throw new Error('limit');
  let f = null;
  if (r.follow && !K[r.q]?.test(a)) {
    const nb = msgs().length;
    const prev = isGPT ? null : (msgs().at(-1)?.innerText ?? null);
    if (await send(r.follow)) f = await waitAnswer(nb, prev);
    if (f === '[NORESP]') throw new Error('noresp');
  }
  if (f && f.length < 400 && LIMIT.test(f)) throw new Error('limit');
  // links: 画面の中のガイドへのリンクの行き先。ChatGPT は答えの URL をリンクにして名前だけを見せるので、画面の文 (a) には URL が残らない (2026-12-10)
  const links = [...new Set([...(vmain()?.querySelectorAll('a[href*="ai-guide-sandbox"]') ?? [])].map((x) => x.href))];
  return { a, f, links, ms: Date.now() - t0, at: new Date().toISOString(), path: location.pathname };
}
async function run(shard = 0, n = 1) {
  if (state.running) return 'already running';
  state.running = true; window.__x34stop = false;
  outer: for (let round = 1; round <= maxRound(); round++) {
    state.round = round;
    const rows = rowsOf(round);
    for (let i = 0; i < rows.length; i++) {
      if (i % n !== shard) continue;
      const r = rows[i];
      if (localStorage.getItem(keyOf(r))) continue;
      if (window.__x34stop) { state.msg = 'stopped'; break outer; }
      while (!(await loggedIn())) { state.msg = 'logged out ' + new Date().toTimeString().slice(0, 5); await sleep(600000); }
      state.cur = r.id;
      try {
        localStorage.setItem(keyOf(r), JSON.stringify(await ask(r)));
        state.done++;
        if (isGPT && ++state.okRun >= 5 && state.gap > GAP_MIN) { state.gap = Math.max(GAP_MIN, state.gap / 2); state.okRun = 0; }
      } catch (e) {
        state.err++; state.okRun = 0; state.msg = `${r.id}: ${e.message} ${new Date().toTimeString().slice(0, 5)}`;
        const mm = document.body.innerText.match(/Try again after (\d+):(\d+)\s*(AM|PM)/);
        if (mm) { const d = new Date(); d.setHours(+mm[1] % 12 + (mm[3] === 'PM' ? 12 : 0), +mm[2] + 1, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); state.msg += ' wait ' + d.toTimeString().slice(0, 5); await sleep(d - new Date()); }
        else if (e.message === 'limit' || LIMIT.test(document.body.innerText.slice(-3000))) { state.msg += ' limit-wait'; await sleep(1200000); }
        else if (e.message === 'noresp') { state.gap = Math.min(GAP_MAX, Math.max(60000, state.gap * 2)); state.msg += ` gap ${state.gap / 1000}s`; }
        else await sleep(5000);
      }
      await sleep(window.__x34gap ?? state.gap);
    }
    // 巡の残り (ほかのタブの分も含む) が埋まるまで、次の巡に進まない。Claude の 3 タブで巡がずれないようにする
    while (rowsOf(round).some((r) => !localStorage.getItem(keyOf(r))) && !window.__x34stop) {
      const mine = rowsOf(round).filter((r, i) => i % n === shard && !localStorage.getItem(keyOf(r)));
      if (mine.length) { round--; continue outer; } // 自分の分が失敗で残っていたら、同じ巡をもう一度
      state.msg = `round ${round}: ほかのタブを待っています`; await sleep(60000);
    }
  }
  state.running = false; state.cur = null;
  return 'finished';
}
// 1 問だけ試す (再開したとき、動くかを確かめる用)。答えは残さない
async function runOne(q = 'q1', condId = CONDS[0].id) {
  const c = CONDS.find((x) => x.id === condId && x.qs.includes(q)) ?? CONDS.find((x) => x.id === condId);
  return ask({ id: `try.${q}`, q, cond: c.id, prompt: prompt(c, q), follow: FOLLOW[q] ?? null });
}
const status = () => {
  const per = {};
  for (let r = 1; r <= maxRound(); r++) for (const row of rowsOf(r)) {
    const k = `${row.cond} 巡${r}`; per[k] ??= [0, 0]; per[k][1]++; if (localStorage.getItem(keyOf(row))) per[k][0]++;
  }
  return { ...state, ai: AI, saved: Object.keys(localStorage).filter((k) => k.startsWith(`__x34r:${AI}:`)).length, per };
};
return { Q, K, CONDS, prompt, rowsOf, run, runOne, status, newChat, send, waitAnswer, msgs };
})();
