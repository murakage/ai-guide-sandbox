// 24 問の根拠と取り違えの元が、公開済みの 100 ページの版 (public/x34/pages-100) に本当にあるかと、根拠がほかのページにも無いかを確かめる
import fs from 'node:fs';
import { QUESTIONS } from './questions.mjs';
const dir = new URL('../public/x34/pages-100/ai/', import.meta.url);
const pages = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => [f.slice(0, -3), fs.readFileSync(new URL(f, dir), 'utf8')]));
const run = fs.readFileSync(new URL('../x34/runner34.js', import.meta.url), 'utf8');
let bad = 0;
for (const x of QUESTIONS) {
  const w = [];
  if (!pages[x.page]?.includes(x.proof)) w.push('根拠が無い');
  if (!pages[x.trap[0]]?.includes(x.trap[1])) w.push('取り違えの元が無い');
  if (run.includes(x.q)) w.push('前に使った質問');
  if (w.length) bad++;
  const also = Object.keys(pages).filter((p) => p !== x.page && pages[p].includes(x.proof));
  const title = pages[x.page].match(/^# (.+)$/m)[1], heads = [...pages[x.page].matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  const at = pages[x.page].slice(0, pages[x.page].indexOf(x.proof)).match(/^## (.+)$/gm)?.at(-1)?.slice(3) ?? '(導入)';
  console.log(`${w.length ? 'NG ' + w.join('・') : 'ok'} ${x.id} ${title} > ${at}${also.length ? ` | 同じ文: ${also.join(', ')}` : ''}`);
}
console.log(Object.keys(pages).length, 'ページ', bad ? `${bad} 問に問題` : 'すべて確かめた');
