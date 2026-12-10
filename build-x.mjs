// 32 回目 (取り直し) の検証用の版を、まとめて public/x/<版>/ に作る。依存なし。
//   node build-x.mjs <公開の URL の頭> [合言葉の一覧を書くフォルダ]
//   例: node build-x.mjs https://murakage.github.io/ai-guide-sandbox/
// 先に原稿を作っておく (gen-pages.mjs と gen-merge.mjs。pages.yml と同じ手順)。
// どの版も同じ合言葉の種 (x32) を使い、標準 (p30) から 1 か所だけ変える。
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const [base = 'http://localhost:8090/', mapDir] = process.argv.slice(2);
const SALT = 'x32';
// [版の名前, 原稿のフォルダ, 足すオプション]
const BUILDS = [
  ['p30', 'content-p30', ['--llms']],                         // 基準 (標準の目次 index.html)。目次の書き換え (index-noh・index-flat・index-line) と llms.txt もここ
  ['p30b', 'content-p30', ['--bundles']],                     // 実験 1: カテゴリの束と全文 (llms-full.txt)
  ['p30d', 'content-p30', ['--desc', 'desc/p30-answers.json']], // 実験 5: 説明に答えを書いた目次
  ['p30s', 'content-p30', ['--toc-sum', '--toc-sum-max', '12']], // 実験 4: リンクは同じで目次だけ大きい
  ['p30s40', 'content-p30', ['--toc-sum', '--toc-sum-max', '5']],  // 33 回目: 同じ膨らませ方で目次 40 KB (上限 50 KB に余裕があるか)
  ['p30s49', 'content-p30', ['--toc-sum', '--toc-sum-max', '8']],  // 33 回目: 同じく 49 KB
  ['p30h', 'content-p30h', ['--llms']],                        // 33 回目: 難しい問題 (h1〜h7) を足した基準。目次の書き換え (index-noh など) もここ
  ['p50h', 'content-p50h', ['--toc-h-max', '26']],             // 33 回目: 同じく 1 ページ 50 KB
  ['p30he', 'content-p30h-e30', ['--llms', '--toc-h-max', '22']], // 33 回目: 60 ページ (本番の見込み)。カテゴリでまとめた目次 (index.html, 46 KB) と 1 列 (index-flat.html) を比べる
  // 実験 3 は、目次の見出しを 1 ページ 26 個 (p30 と同じ数) にそろえ、ページの大きさだけを変える
  ['p10', 'content-p10', ['--toc-h-max', '26']],                // 実験 3: 1 ページの大きさ
  ['p50', 'content-p50', ['--toc-h-max', '26']],
  ['p70', 'content-p70', ['--toc-h-max', '26']],
  ['p100', 'content-p100', ['--toc-h-max', '26']],
  ['p200', 'content-p200', ['--toc-h-max', '26']],
  ['p10e', 'content-p10-e97', []],                            // 実験 4: リンクが多く目次が大きい
  ['p10es', 'content-p10-e97', ['--toc-h-max', '0']],          // 実験 4: リンクが多く目次が小さい (見出しを減らして p30 の大きさにそろえる)
  ['p50e', 'content-p50-e97', []],                            // 実験 4: 目次が 100 KB を超える
  ['p5', 'content-p5', []],                                   // 実験 7: 1 用件 1 ページ
  ['s5', 'content-s5', []],                                   // 実験 7: 1 画面 1 ページ
  ['p50a10', 'content-p50-allat10', ['--toc-h-max', '26']],                  // 実験 7: 答えをページの 10% に
  ['p50a90', 'content-p50-allat90', ['--toc-h-max', '26']],                  //         90% に
];
const root = base.replace(/\/?$/, '/');
for (const [name, content, opts] of BUILDS) {
  const args = ['build.mjs', '--content', content, '--out', `public/x/${name}`, '--base', `${root}x/${name}/`, '--proof-salt', SALT, ...opts];
  if (mapDir) args.push('--proof-map', path.resolve(mapDir, `${name}.json`));
  execFileSync(process.execPath, args, { stdio: ['ignore', 'ignore', 'inherit'] });
}
console.log(`public/x/ に ${BUILDS.length} 版を作りました`);
