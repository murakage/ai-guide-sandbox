# ai-guide-sandbox

「開発側が用意したアプリの情報を、AI 経由で正確に、簡単に利用者へ届ける」仕組みを、本物のアプリに入れる前に、架空のアプリで試すための場所。

計画の **A (Web サイト + AI 向けの形)** と **B (AI に聞くボタン)** を再現している。C (リモート MCP) はあとで足す。

## フォルダ

| 場所 | 中身 |
| --- | --- |
| `content/` | **情報源**。架空のアプリ「ハコニワ Studio」のガイド (Markdown)。ここだけを書き換える |
| `content/tags.json` | カテゴリの一覧 (名前と説明)。各ページの前置きに `tags: media, look` のように書くと、そのページのカテゴリになる。AI 向けのトップ (ai/index.html) と人向けのトップの案内に、題名・説明と一緒に並び、AI がページを選ぶ手がかりになる。利用者にはカテゴリを選ばせない (カテゴリなしでも成績は同じだった) |
| `build.mjs` | `content/` から公開用の `public/` を作る 。原稿 1 つから、人向けのサイト (ルート: トップに全ページの案内、各ページに「AI に聞く」) と AI 向けのサイト (`ai/`: トップ = HTML の目次。ページをカテゴリごとにまとめ、各ページの題名・説明と、その下に見出しの一覧を入れ子で載せる。AI へのお願いなど目次以外のものは載せない。目次も各ページの .md も 1 つ 50 KB まで (超えると build.mjs が知らせる)。各ページの .md には「出典」の行を付けず、根拠の URL は .md 自身) を作る。ほかに pages.json (llms.txt は 2026-12-07 から標準では作らない)。「AI に聞く」の質問文に書く URL は「この画面の AI 向けのページ」と「AI 向けのトップ」の 2 つだけ (ChatGPT はテキストの llms.txt の中の URL は開けないが、HTML のリンクならたどれる)。検証用の版だけ `--bundles` でカテゴリごとのまとめ・llms.txt・全文も作る |
| `assets/ask-ai.js` | 「AI に聞く」の共通部品 (ガイドサイトとアプリの両方が使う) |
| `assets/site.css` | 見た目 |
| `app/` | ダミーのアプリ。ヘッダーの「?」から「AI に聞く」を使う |
| `serve.mjs` | `public/` をローカルで配る (http://localhost:8090) |
| `questions.md` | 質問集。AI がガイドを読んで答えたかを測る |
| `playground/` | 以前の MCP / WebMCP の体験で作ったファイル |

## ローカルで見る

```powershell
node build.mjs
node serve.mjs
```

- ガイド: http://localhost:8090/
- ダミーアプリ: http://localhost:8090/app/

ローカルでは、ボタンの動きと AI に渡す文までしか確かめられない。**ChatGPT や Claude は localhost を読めない** ので、AI の答えを試すには公開が必要。

## 公開する (GitHub Pages)

```powershell
node build.mjs --base https://<ユーザー>.github.io/<リポジトリ>/
```

`public/` の中身を GitHub Pages に置く。中身はすべて架空のアプリのもので、本物のガイドは入れない。

## 試し方

1. 公開したダミーアプリを開き、画面を移動して「?」→「AI に聞く」に `questions.md` の困りごとを入れる
2. ChatGPT / Claude で開き、答えを `questions.md` の「正しい答えの決め手」と比べる
3. ガイドのページの右上「AI に聞く」からも同じように試す
