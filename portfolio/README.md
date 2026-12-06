# ポートフォリオサイト

職務経歴書（リポジトリ直下）とは別に、自己紹介・制作物・記事をまとめた 1 ページのサイトです。ビルド不要の静的 HTML（`index.html` と `style.css`）です。

## Cloudflare Pages での設定（初回のみ）

職務経歴書とは別のプロジェクトとして作ります。

1. Cloudflare ダッシュボードの Workers & Pages → Create → Pages → Connect to Git で、このリポジトリ（resume）を選ぶ
2. Project name: `portfolio` など、Production branch: `master`
3. Framework preset: None、Build command: 空欄、Build output directory: `/`
4. Root directory（Advanced）: `portfolio`

以後は `master` に push するたびに自動で公開されます。職務経歴書側のプロジェクトにも影響しません。

## 更新するとき

- 制作物・記事を足すときは `index.html` の該当セクションに `<article class="card">` / `<li>` を 1 つ足す
- 経歴・スキル・強みは職務経歴書（`docs/README.md`）に書いてある事実だけを使う
