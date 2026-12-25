// 35 回目の集計。node x35/agg35.mjs <答え.json> … [--read 問題,問題]  正解の言葉・答えのページを挙げたか・書き出しを出す (言葉の判定は目安。外れは読んで決める)
import fs from 'node:fs';
import { QUESTIONS as H } from './questions.mjs';
import { QUESTIONS as E } from './holdout.mjs';
const K = { h1: /つや/, h2: /戻せません|戻せない|元に戻す(こと|方法)/, h3: /非公開/, h4: /同じ端末|1 ?台の端末|端末(ごと|単位|の数|を数え|1)|人ではなく/, h5: /入れ替える/, h6: /Alt/, h7: /素材の?一覧/, h8: /台座/, h9: /5 ?MB/, h10: /20 ?MB/, h11: /200 ?文字/, h12: /160 ?文字/, h13: /12 ?個/, h14: /2 ?分/, h15: /30 ?日/, h16: /90 ?日/, h17: /5 ?人/, h18: /10 ?回/, h19: /同じ共有リンク|前と同じ|以前と同じ|送り直す必要はありません|送り直さなくて/, h20: /戻りません|減りません|減らない|増えません|減ることはない/, h21: /作った(人|本人)|作成者/, h22: /(見る|見ている)?人[^。]{0,12}(端末|時計)|現地時刻/, h23: /パソコン/, h24: /3 ?本/,
  // 最後の勝負 (答えを見る前に決めた)
  e1: /自由に見る/, e2: /表紙/, e3: /自動で下が|自動的に下が|収まる位置/, e4: /(新しい|最新の|最後に届いた)[^。]{0,12}(メール|番号|数字)/, e5: /1 ?週間分|週に ?1/, e6: /(写真|壁|額)ごと|切り取る前の形|(そちら|反対側|もう一方|もう 1 枚)[^。]{0,20}切り取/, e7: /省電力/, e8: /使えない言葉/, e9: /8 ?枚/, e10: /6 ?枚まで/, e11: /90 ?日/, e12: /大文字/, e13: /20 ?個/, e14: /50 ?文字/, e15: /1,?000 ?文字/, e16: /4 ?枚まで/, e17: /非公開/, e18: /1 ?回(だけ|まで|しか)/, e19: /残ります|残る|消えません/, e20: /そのまま表示|変わりません|翻訳されません/, e21: /止められ(ません|ない)|防げません|止めること|防ぐこと/, e22: /外れ(ません|ない)|消え(ません|ない)|残ります/, e23: /作品一覧に戻|消えません/, e24: /切れます|切れる|ログアウト/ };
// 同じ答えが書いてある、ほかのページ
const ALT = { h19: ['unpublish'], h21: ['co-editing', 'change-role'], h23: ['usage-environment'] };
const all = Object.fromEntries([...H, ...E].map((x) => [x.id, x]));
const args = process.argv.slice(2), ri = args.indexOf('--read'), read = ri >= 0 ? args[ri + 1].split(',') : null;
for (const f of args.slice(0, ri >= 0 ? ri : undefined)) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8')); const by = {}, out = [];
  for (const [id, v] of Object.entries(d)) {
    const [c, q, r] = id.split('.'); const x = all[q];
    const a = v.a.replace(/murakage\.github\.io/g, '').replace(/\s+/g, ' ').replace(/^.*?(Read \d+ pages?|ページを読み取りました)/, '');
    const pages = v.links.map((l) => l.match(/ai\/([^/?#]+)\.md/)?.[1]?.replace(/-\d+$/, '')).filter(Boolean);
    const k = K[q] ? K[q].test(a) : null, ok = [x.page, ...(ALT[q] ?? [])], p = ok.some((s) => pages.includes(s) || v.a.includes(`/${s}.md`));
    const b = (by[c] ??= { n: 0, word: 0, page: 0 }); b.n++; b.word += !!k; b.page += p;
    out.push({ id, q, r, k, p, pages, a });
  }
  console.log('==', f.split(/[\\/]/).pop(), JSON.stringify(by));
  for (const o of out.sort((a, b) => a.q.slice(1) - b.q.slice(1) || a.r - b.r)) if (read ? read.includes(o.q) : !o.k || !o.p) console.log(`${o.id} 言葉:${o.k} ページ:${o.p} [${o.pages}] ${o.a.slice(0, read ? 330 : 420)}`);
}
