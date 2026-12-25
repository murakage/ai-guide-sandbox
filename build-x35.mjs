// 35 回目: 目次とページの形の比べ。34 回目の pages-100 (100 ページ) をもとに、/x35/<版>/ai/ を作る (先に build-x34.mjs を動かす)
//   使い方: node build-x35.mjs [公開先の URL]
import fs from 'node:fs';
import path from 'node:path';
import { DESC_100 } from './x34-big-pages.mjs';
const ROOT = (process.argv[2] ?? 'https://murakage.github.io/ai-guide-sandbox/').replace(/\/?$/, '/');
const SRC = 'public/x34/pages-100/ai', OUT = 'public/x35';
const FROM = `${ROOT}x34/pages-100/`;
const DESC = { ...JSON.parse(fs.readFileSync('content-x34/descriptions.json', 'utf8')), ...DESC_100 };
const USER = fs.existsSync('x35/user-heads.json') ? JSON.parse(fs.readFileSync('x35/user-heads.json', 'utf8')) : null;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const index = fs.readFileSync(`${SRC}/index.html`, 'utf8');
const mds = fs.readdirSync(SRC).filter((f) => f.endsWith('.md'));
// 目次の順番と題名・見出しは、もとの目次から読む
const list = [...index.matchAll(/<li><a href="[^"]*\/([^/"]+)\.md">([^<]+)<\/a>\n<ul>\n([\s\S]*?)<\/ul>\n<\/li>/g)]
  .map((m) => ({ slug: m[1], title: m[2], heads: [...m[3].matchAll(/<li>([^<]+)<\/li>/g)].map((x) => x[1]) }));
if (list.length !== 100 || mds.length !== 100) throw new Error(`ページの数: 目次 ${list.length} / ファイル ${mds.length}`);
// いくつものページにある同じ見出し (3 ページ以上)
const freq = {}; for (const p of list) for (const h of p.heads) freq[h] = (freq[h] ?? 0) + 1;
const ul = (hs) => (hs.length ? `\n<ul>\n${hs.map((h) => `<li>${h}</li>`).join('\n')}\n</ul>\n` : '');
const TOC = {
  't-title': () => '',                                           // 題名だけ (下限を見るため、12/25 に追加)
  't-head': (p) => ul(p.heads),                                  // 題名 + 見出し (今の形)
  't-desc': (p) => `: ${esc(DESC[p.slug])}`,                      // 題名 + 説明
  't-desc-head': (p) => `: ${esc(DESC[p.slug])}${ul(p.heads)}`,   // 題名 + 説明 + 見出し
  't-uniq': (p) => ul(p.heads.filter((h) => freq[h] < 3)),        // 題名 + 見出し (くり返しの見出しを外す)
};
if (USER) TOC['t-user'] = (p) => ul(USER[p.slug].map(esc));       // 題名 + 利用者の言葉の見出し
for (const p of list) {
  if (!DESC[p.slug]) throw new Error(`説明が無い: ${p.slug}`);
  if (USER && USER[p.slug]?.length !== p.heads.length) throw new Error(`見出しの数: ${p.slug}`);
}
for (const [name, body] of Object.entries(TOC)) {
  const dir = `${OUT}/${name}/ai`, to = `${ROOT}x35/${name}/`;
  fs.mkdirSync(dir, { recursive: true });
  const head = index.slice(0, index.indexOf('<ul>')), tail = index.slice(index.lastIndexOf('</ul>') + 5);
  const html = (head + '<ul>\n' + list.map((p) => `<li><a href="${FROM}ai/${p.slug}.md">${p.title}</a>${body(p)}</li>`).join('\n') + '\n</ul>' + tail).replaceAll(FROM, to);
  if (name === 't-head' && html !== index.replaceAll(FROM, to)) throw new Error('今の形が、もとの目次と同じになっていない');
  fs.writeFileSync(`${dir}/index.html`, html);
  for (const f of mds) fs.writeFileSync(`${dir}/${f}`, fs.readFileSync(`${SRC}/${f}`, 'utf8').replaceAll(FROM, to));
  console.log(name.padEnd(12), (Buffer.byteLength(html) / 1024).toFixed(1), 'KB');
}
