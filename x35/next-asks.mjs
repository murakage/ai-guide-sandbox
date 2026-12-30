// 35 回目: 「できない」のあとに足した 1 文が、ほかの質問でも効くかを確かめる 11 問 (12/30)。答えを見る前に固定
// 足した文 (next-pages.json) は 12/27 に固定済み。質問は、その文のある場所を突くように、文より後に作った。h5・h8・x9 と同じ聞き方は避けた
// from = 「できない」と書いてあるページ、page = できる方法のページ、must = 正解に要る中身
export const QUESTIONS = [
  { id: 'g1', from: 'signboard', page: 'photo-link', screen: '編集画面', q: '案内板から自分のサイトに飛ばしたい', must: '案内板にはリンクを使えない。写真にリンクを付ける' },
  { id: 'g2', from: 'room-intro', page: 'photo-link', screen: '公開設定', q: '紹介文に貼った URL が押せない。販売ページに来てほしい', must: '紹介文にはリンクを使えない。写真にリンクを付ける' },
  { id: 'g3', from: 'floor', page: 'rugs', screen: '編集画面', q: '部屋の半分だけ床を変えたい', must: '床は一部だけ変えられない。敷物を敷く' },
  { id: 'g4', from: 'hang-photos', page: 'cases', screen: '編集画面', q: '壁が埋まった。真ん中の空いた所にも写真を飾りたい', must: '展示ケースか台座を置いて、写真を立てて飾る' },
  { id: 'g5', from: 'slideshow', page: 'place-videos', screen: '編集画面', q: '写真が入れ替わる額に動画も混ぜたい', must: '切り替えに動画は入れられない。動画は壁に飾る' },
  { id: 'g6', from: 'duplicate-room', page: 'co-editing', screen: '作品一覧', q: 'コピーした部屋に仲間が入れない', must: '共同編集に招いた人は写されない。「共同編集」から招き直す' },
  { id: 'g7', from: 'pillars', page: 'room-shapes', screen: '編集画面', q: '柱がじゃま。なくしたい', must: '柱は消せない。小さい部屋には柱が無いので、部屋の広さを小さくする (広さは設定パネルの「部屋」で変えられる)' },
  { id: 'g8', from: 'organize-materials', page: 'download-materials', screen: '編集画面', q: '素材を消したいけど、元の写真がもう手元にない', must: '削除した素材は戻せない。先に「取り出す」でパソコンに保存する' },
  { id: 'g9', from: 'multi-select', page: 'visibility', screen: '作品一覧', q: '全部の部屋を一気に非公開にしたい', must: 'まとめては変えられない。展示ルームごとに公開設定の「公開範囲」で「非公開」にする' },
  { id: 'g10', from: 'room-memo', page: 'signboard', screen: '作品一覧', q: '部屋に付けたメモを、見に来た人にも読ませたい', must: 'メモは見る人に出ない。案内板 (またはキャプション・紹介文) に書く' },
  { id: 'g11', from: 'plans', page: 'upload-photos', screen: 'アカウント設定', q: '無料に戻したら写真を足せなくなった', must: '素材が 5 GB を超えている。使っていない素材を素材パネルから削除して容量を空ける' },
];
