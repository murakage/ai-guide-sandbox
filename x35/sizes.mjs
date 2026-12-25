// 目次の 4 つの形と、1 つの見出しを 1 ページに分けた形の大きさを、34 回目の 100 ページの版から測る
import fs from 'node:fs';
import { DESC_100 } from '../x34-big-pages.mjs';
const root = new URL('../', import.meta.url), dir = new URL('public/x34/pages-100/ai/', root);
const DESC = { ...JSON.parse(fs.readFileSync(new URL('content-x34/descriptions.json', root), 'utf8')), ...DESC_100 };
const U = 'https://murakage.github.io/ai-guide-sandbox/x35/0000/ai/';
const pages = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
  const t = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\r/g, '').replace(/^合言葉.*\n/gm, '');
  const [head, ...secs] = t.split(/^## /m);
  return { slug: f.slice(0, -3), title: head.match(/^# (.+)$/m)[1], head, secs: secs.map((s) => ({ h: s.split('\n')[0], t: s })), n: Buffer.byteLength(t) };
});
const B = (s) => Buffer.byteLength(s), kb = (n) => (n / 1024).toFixed(1) + ' KB';
const toc = (d, h) => B(pages.map((p) => `<li><a href="${U}${p.slug}.md">${p.title}</a>${d ? `: ${DESC[p.slug]}` : ''}\n${h ? `<ul>\n${p.secs.map((s) => `<li>${s.h}</li>`).join('\n')}\n</ul>\n` : ''}</li>`).join('\n'));
const secs = pages.flatMap((p) => p.secs.map((s, i) => ({ p, s, i })));
const pct = (a, q) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
console.log('説明の無いページ', pages.filter((p) => !DESC[p.slug]).length, '/ ページ', pages.length, '/ 見出し', secs.length);
console.log('題名+見出し', kb(toc(0, 1)), '| 題名+説明', kb(toc(1, 0)), '| 題名+説明+見出し', kb(toc(1, 1)));
const a = pages.map((p) => p.n), b = secs.map(({ p, s }) => B(`# ${p.title}: ${s.t}`));
console.log('今のページ', kb(pct(a, 0)), kb(pct(a, .5)), kb(pct(a, 1)), '| 分けたページ', b.length, kb(pct(b, 0)), kb(pct(b, .5)), kb(pct(b, 1)));
console.log('分けたときの目次', kb(B(secs.map(({ p, s, i }) => `<li><a href="${U}${p.slug}-${i + 1}.md">${p.title}: ${s.h}</a></li>`).join('\n'))), '| 題名でまとめ、見出しにリンク', kb(B(pages.map((p) => `<li>${p.title}\n<ul>\n${p.secs.map((s, i) => `<li><a href="${U}${p.slug}-${i + 1}.md">${s.h}</a></li>`).join('\n')}\n</ul>\n</li>`).join('\n'))));
const c = {}; for (const { s } of secs) c[s.h] = (c[s.h] ?? 0) + 1;
console.log('同じ見出し', Object.entries(c).filter((x) => x[1] > 3).map((x) => `${x[0]} ×${x[1]}`).join(' / '));
