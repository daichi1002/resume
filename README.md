# { name } resume

## Sample

https://github.com/kawamataryo/resume

## Features

### 💅 Lint text

Automatic proofreading with [textlint](https://github.com/textlint/textlint).

```
$ yarn lint --fix
```
It is also automatically executed when pre-commit by [husky](https://github.com/typicode/husky).  
proofreading rules are set with `.textlintrc`.



### 📝 Convert MD to PDF

You can generate PDF with [md-to-pdf](https://www.npmjs.com/package/md-to-pdf).


```
$ yarn build:pdf
```

The output PDF can be styled as you like with CSS. Edit the `pdf-configs/style.css`.  

### 🌐 Web 版（Cloudflare Pages）

`docs/README.md` から Web 版の職務経歴書を `dist/` に生成します。デザインは `site/style.css` で調整します。ブラウザの印刷（ページ内の「PDF で保存」）で A4 の PDF にもなります。

```
$ yarn build:site
```

- 案件の流れ・技術ごとの実務期間は、`docs/README.md` の各案件の期間と「技術」から自動で描きます
- 冒頭の数字のうち自動で出せないものは `site/highlights.json` に書きます
- Markdown に `<!-- figure: 名前 -->` と書くと、Web 版では `site/figures/名前.html` の図に置き換わります（GitHub と PDF には表示されません）

Cloudflare Pages での設定（初回のみ）:

1. Cloudflare ダッシュボードの Workers & Pages → Create → Pages → Connect to Git で、このリポジトリを選ぶ
2. Production branch: `master`、Build command: `yarn build:site`、Build output directory: `dist`
3. 環境変数 `PUPPETEER_SKIP_DOWNLOAD` = `true` を追加する（PDF 用の Chromium のダウンロードを省き、ビルドを速くするため）

以後は `master` に push するたびに自動で公開されます。PR ごとにプレビュー URL も発行されます。

### 🛠 Create release

When you push with a `v**` tag, GitHub Actions will run the build, generate the PDF, create a Release, and register the PDF to Assets.

```
$ git commit -m "add job"
$ git tag v1.0
$ git push origin --tags
```

### 📆 Remind update

Automatically generate issues every three months with GitHub Actions Schedules triggers to prompt you to update your resume.

To change the duration or stop the job, edit `.github/workflows/create-issue.yml`.  
To change the issue contents, edit `.github/ISSUE_TEMPLATE.md`.
