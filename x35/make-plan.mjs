// 見てもらうための紙 (x35/見本.md) を、questions.mjs と見本の文から作る
import fs from 'node:fs';
import { QUESTIONS } from './questions.mjs';
const T = { word: '題名や見出しに無い言葉で聞く', near: '似た数字や制限がほかの場所にある', belief: '思い込みを正す必要がある' };
const page = (s) => fs.readFileSync(new URL(`../content-x34/pages/${s}.md`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'utf8');
const title = (s) => { try { return page(s).match(/^title: (.+)$/m)[1].trim(); } catch { return { 'audio-guide': '音声の案内を付ける' }[s]; } };
let o = `# 35 回目: 目次とページの最適な形 (質問 24 問と版の見本)

公開も聞き取りもまだ。ここで直したい所を決めてから、版を作る。

## 1. 難しい質問の候補 24 問

これまでの検証で使っていない質問だけ。今の形で 3 回ずつ聞き、間違いや誤解を招く答えの出る 12 問を選ぶ。
`;
for (const t of Object.keys(T)) {
  o += `\n### ${T[t]}\n\n| | 質問 (開いている画面) | 正解 | 答えのページ | 取り違えの元 |\n|---|---|---|---|---|\n`;
  for (const x of QUESTIONS.filter((q) => q.type === t)) o += `| ${x.id.slice(1)} | ${x.q} (${x.screen}) | ${x.a} | ${title(x.page)} | ${title(x.trap[0])}: ${x.trap[1]} |\n`;
}
o += fs.readFileSync(new URL('./samples.md', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./見本.md', import.meta.url), o);
