// 35 回目の集計。node x35/agg35.mjs <答え.json> … [--read 問題,問題]  正解の言葉・答えのページを挙げたか・書き出しを出す (言葉の判定は目安。外れは読んで決める)
import fs from 'node:fs';
import { QUESTIONS as H } from './questions.mjs';
import { QUESTIONS as E } from './holdout.mjs';
const K = { h1: /つや/, h2: /戻せません|戻せない|元に戻す(こと|方法)/, h3: /非公開/, h4: /同じ端末|1 ?台の端末|端末/, h5: /入れ替える/, h6: /Alt/, h7: /素材の?一覧/, h8: /台座/, h9: /5 ?MB/, h10: /20 ?MB/, h11: /200 ?文字/, h12: /160 ?文字/, h13: /12 ?個/, h14: /2 ?分/, h15: /30 ?日/, h16: /90 ?日/, h17: /5 ?人/, h18: /10 ?回/, h19: /同じ共有リンク|前と同じ|以前と同じ|送り直す必要はありません/, h20: /戻りません|減りません|減らない|増えません/, h21: /作った(人|本人)|作成者/, h22: /見る人の端末/, h23: /パソコン/, h24: /3 ?本/ };
const all = Object.fromEntries([...H, ...E].map((x) => [x.id, x]));
const args = process.argv.slice(2), ri = args.indexOf('--read'), read = ri >= 0 ? args[ri + 1].split(',') : null;
for (const f of args.slice(0, ri >= 0 ? ri : undefined)) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8')); const by = {}, out = [];
  for (const [id, v] of Object.entries(d)) {
    const [c, q, r] = id.split('.'); const x = all[q];
    const a = v.a.replace(/murakage\.github\.io/g, '').replace(/\s+/g, ' ').replace(/^.*?(Read \d+ pages?|ページを読み取りました)/, '');
    const pages = v.links.map((l) => l.match(/ai\/([^/?#]+)\.md/)?.[1]).filter(Boolean);
    const k = K[q] ? K[q].test(a) : null, p = pages.includes(x.page) || v.a.includes(`/${x.page}.md`);
    const b = (by[c] ??= { n: 0, word: 0, page: 0 }); b.n++; b.word += !!k; b.page += p;
    out.push({ id, q, r, k, p, pages, a });
  }
  console.log('==', f.split(/[\\/]/).pop(), JSON.stringify(by));
  for (const o of out.sort((a, b) => a.q.slice(1) - b.q.slice(1) || a.r - b.r)) if (read ? read.includes(o.q) : !o.k || !o.p) console.log(`${o.id} 言葉:${o.k} ページ:${o.p} [${o.pages}] ${o.a.slice(0, read ? 330 : 420)}`);
}
