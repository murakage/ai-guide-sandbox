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
const FULL = JSON.parse(fs.readFileSync('x35/desc-full.json', 'utf8'));
const SYMP = JSON.parse(fs.readFileSync('x35/desc-symptom.json', 'utf8'));   // 説明に抜けている症状だけを足す文 (12/30)。質問を知らない係が書いた
const NEXT = JSON.parse(fs.readFileSync('x35/next-pages.json', 'utf8'));   // 「できない」の文のすぐ後ろに足す、できる方法と行き先
const RULE = JSON.parse(fs.readFileSync('x35/rule-pages.json', 'utf8'));   // 離れた節にしか無い決まりを、手順の節にも書く文 (12/31)。質問を知らない係が書いた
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
  't-full': (p) => `: ${esc(FULL[p.slug])}`,                      // 題名 + すべての節に触れる説明 (結果を見てから 12/27 に追加。質問を知らない係が書いた)
  't-symp': (p) => `: ${esc(DESC[p.slug] + (SYMP[p.slug] ?? ''))}`,   // 題名 + 説明 + 抜けている症状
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

// ---------- ページの 5 つの形 ----------
// 目次は、目次の比べで勝った形を使う (PAGE_TOC)。書き足しの文は、質問を見せていない係が書いたもの (x35/page-*.json)
const PAGE_TOC = process.env.X35_PAGE_TOC ?? 't-head';
const read = (f) => (fs.existsSync(`x35/${f}`) ? JSON.parse(fs.readFileSync(`x35/${f}`, 'utf8')) : null);
const LEAD = read('page-lead.json'), DIFF = read('page-diff.json'), POINTS = read('page-points.json');
const split = (slug) => {
  const t = fs.readFileSync(`${SRC}/${slug}.md`, 'utf8').replace(/\r\n/g, '\n');
  const [head, ...secs] = t.split(/^(?=## )/m);
  return { head, secs };
};
const PAGES = {
  'p-now': (s) => split(s),
  'p-lead': LEAD && ((s) => { const p = split(s); if (LEAD[s]?.length !== p.secs.length) throw new Error(`結論の文の数: ${s}`); return { head: p.head, secs: p.secs.map((x, i) => x.replace(/^(## .+\n\n)/, (m) => `${m}${LEAD[s][i]}\n\n`)) }; }),
  'p-diff': DIFF && ((s) => { const p = split(s); return { head: p.head, secs: p.secs.map((x, i) => (DIFF[s]?.[i] ? `${x.trimEnd()}\n\n${DIFF[s][i]}\n\n` : x)) }; }),
  'p-points': POINTS && ((s) => { const p = split(s); if (POINTS[s]?.length !== 3) throw new Error(`要点の数: ${s}`); return { head: p.head.replace(/^(# .+\n\n)/, (m) => `${m}要点\n\n${POINTS[s].map((x) => `- ${x}`).join('\n')}\n\n`), secs: p.secs }; }),
};
// 「できない」の文に、できる方法と行き先を足す
const addTo = (r, s, rows) => { const adds = rows.filter((x) => x.slug === s); for (const x of adds) { let n = 0; const put = (t) => t.includes(x.after) ? (n++, t.replace(x.after, (m) => `${m}${x.add}`)) : t; r.head = put(r.head); r.secs = r.secs.map(put); if (n !== 1) throw new Error(`足す場所: ${s} ${x.after} ${n}`); } return r; };
PAGES['p-next'] = (s) => addTo(split(s), s, NEXT);
const nextRule = (s) => addTo(addTo(split(s), s, NEXT), s, RULE);   // 行き先に加えて、決まりを手順の節にも書いたページ
const writePages = (name, toc, make) => {
  const dir = `${OUT}/${name}/ai`, to = `${ROOT}x35/${name}/`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/index.html`, fs.readFileSync(`${OUT}/${toc}/ai/index.html`, 'utf8').replaceAll(`${ROOT}x35/${toc}/`, to));
  let n = 0;
  for (const p of list) { const r = make(p.slug), t = (r.head + r.secs.join('')).replaceAll(FROM, to); fs.writeFileSync(`${dir}/${p.slug}.md`, t); n += Buffer.byteLength(t); }
  console.log(name.padEnd(12), '1 ページ平均', (n / 100 / 1024).toFixed(2), 'KB');
};
for (const [name, make] of Object.entries(PAGES)) if (make) writePages(name, PAGE_TOC, make);
writePages('f-desc-next', 't-desc', PAGES['p-next']);   // 最終案: 題名 + 説明の目次 × 行き先を足したページ
writePages('f-full-next', 't-full', PAGES['p-next']);   // 直した説明 × 行き先を足したページ
writePages('f-symp-next', 't-symp', PAGES['p-next']);   // 症状を足した説明 × 行き先を足したページ
writePages('f-rule-next', 't-desc', nextRule);   // 題名 + 説明の目次 × 行き先と決まりを足したページ
// 1 つの見出しを 1 ページに。目次は、題名の下の見出しからリンクする
{
  const to = `${ROOT}x35/p-split/`, dir = `${OUT}/p-split/ai`; fs.mkdirSync(dir, { recursive: true });
  let n = 0, c = 0;
  const li = list.map((p) => {
    const { head, secs } = split(p.slug), intro = head.replace(/^# .+\n+/, '').replace(/^合言葉.*\n+/gm, '');
    if (secs.length !== p.heads.length) throw new Error(`見出しの数: ${p.slug}`);
    return `<li>${p.title}${ul(secs.map((x, i) => {
      const t = `# ${p.title}: ${x.match(/^## (.+)/)[1].trim()}\n\n${i ? '' : intro}${x.replace(/^## .+\n+/, '')}`.trimEnd() + '\n';
      fs.writeFileSync(`${dir}/${p.slug}-${i + 1}.md`, t.replaceAll(FROM, to)); n += Buffer.byteLength(t); c++;
      return `<a href="${to}ai/${p.slug}-${i + 1}.md">${p.heads[i]}</a>`;
    }))}</li>`;
  });
  const html = index.slice(0, index.indexOf('<ul>')) + '<ul>\n' + li.join('\n') + '\n</ul>' + index.slice(index.lastIndexOf('</ul>') + 5);
  fs.writeFileSync(`${dir}/index.html`, html);
  console.log('p-split     ', c, 'ページ 平均', (n / c / 1024).toFixed(2), 'KB 目次', (Buffer.byteLength(html) / 1024).toFixed(1), 'KB');
}

// ---------- 最後の勝負の版 ----------
// 勝った目次と勝ったページを組み合わせる。例: X35_FINAL=t-title+p-lead (p-split は見出しがページになるので、組み合わせない)
if (process.env.X35_FINAL) for (const pair of process.env.X35_FINAL.split(',')) {
  const [toc, page] = pair.split('+');
  if (!TOC[toc] || !PAGES[page]) throw new Error(`組み合わせが作れない: ${pair}`);
  writePages(`f-${toc.slice(2)}-${page.slice(2)}`, toc, PAGES[page]);
}
