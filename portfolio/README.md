# ポートフォリオサイト

職務経歴書（リポジトリ直下）とは別に、制作物を主役にしたポートフォリオ（1 ページ）です。ビルド不要の静的 HTML（`index.html` と `style.css`）です。

## Cloudflare Pages での設定（初回のみ）

職務経歴書とは別のプロジェクトとして作ります。

1. Cloudflare ダッシュボードの Workers & Pages → Create → Pages → Connect to Git で、このリポジトリ（resume）を選ぶ
2. Project name: `portfolio` など、Production branch: `master`
3. Framework preset: None、Build command: 空欄、Build output directory: `/`
4. Root directory（Advanced）: `portfolio`

以後は `master` に push するたびに自動で公開されます。職務経歴書側のプロジェクトにも影響しません。

## 更新するとき

- 作品を足すときは `index.html` の `<section class="work">` を 1 つ複製して書き換える（偶数番目は `flip` を付けると左右が入れ替わる）。画面の画像は `img/` に WebP で置く
- 文字は最小限（作品名・一言・技術・リンク）。作品の説明は各リポジトリの README に書いてある事実だけを使う
