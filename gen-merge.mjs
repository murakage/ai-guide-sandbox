// 「画面ごとに 1 ページ」の検証用の原稿を作る。依存なし。
//   node gen-merge.mjs 5    … content-p5/ (gen-pages.mjs 5000 で作る 30 ページ版) から content-s5/ を作る
//
// 1 用件 1 ページ (30 ページ) の中身を、画面のガイド (getting-started・works-list・editor・publish・troubleshooting) に
// カテゴリごとにまとめて 7 ページにする。まとめたページの見出しは「## 題名」、その中の見出しは 1 段下げる (### )。
// index と terminology はそのまま。中身は同じで、区切り方だけが違う (21 回目: 1 ページを何で区切るか)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const N = process.argv[2] || '5';
const SRC = path.join(ROOT, `content-p${N}`);
const OUT = path.join(ROOT, `content-s${N}`);
// 画面のガイド → まとめるカテゴリ
const SCREENS = { 'getting-started': 'start', 'works-list': 'rooms', editor: ['media', 'look'], publish: 'publish', troubleshooting: 'trouble' };

const read = (slug) => {
  const raw = fs.readFileSync(path.join(SRC, `${slug}.md`), 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = {};
  for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return { slug, meta, front: m[0], body: raw.slice(m[0].length) };
};
const order = JSON.parse(fs.readFileSync(path.join(SRC, 'order.json'), 'utf8'));
const fakes = order.filter((s) => /^p\d+$/.test(s)).map(read);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.copyFileSync(path.join(SRC, 'tags.json'), path.join(OUT, 'tags.json'));
const outOrder = ['index', 'getting-started', 'works-list', 'editor', 'publish', 'troubleshooting', 'terminology'];
for (const slug of outOrder) {
  const p = read(slug);
  const cats = [SCREENS[slug] ?? []].flat();
  const parts = fakes.filter((f) => cats.includes(f.meta.tags));
  if (!parts.length) { fs.copyFileSync(path.join(SRC, `${slug}.md`), path.join(OUT, `${slug}.md`)); continue; }
  const added = parts.map((f) => [`## ${f.meta.title}`, '',
    f.body.replace(/^# .*\n/m, '').replace(/^## /gm, '### ').trim(), ''].join('\n'));
  // 説明に、まとめたページの題名も足す (目次から中身が分かるように)
  const desc = `${p.meta.description}。${parts.map((f) => f.meta.title).join('・')}`;
  const front = p.front.replace(/^description: .*$/m, `description: ${desc}`);
  fs.writeFileSync(path.join(OUT, `${slug}.md`), front + p.body.trimEnd() + '\n\n' + added.join('\n'));
}
fs.writeFileSync(path.join(OUT, 'order.json'), JSON.stringify(outOrder));
for (const slug of outOrder) console.log(`  ${slug}.md ${(fs.statSync(path.join(OUT, `${slug}.md`)).size / 1000).toFixed(0)} KB`);
console.log(`${path.basename(OUT)}/ を作りました: ${outOrder.length} ページ (画面ごとにまとめた版)`);
