// docs/README.md から Web 版の職務経歴書（dist/index.html）を生成する。
// Cloudflare Pages ではビルドコマンド `yarn build:site`、出力ディレクトリ `dist` を指定する。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "docs/README.md"), "utf8");
const outDir = join(root, "dist");

marked.setOptions({ headerIds: false, mangle: false });

const md = (text) => marked.parse(text);
const inline = (text) => marked.parseInline(text);

// "## 見出し" 単位に分割する
const sections = [];
for (const chunk of src.split(/^## /m).slice(1)) {
  const nl = chunk.indexOf("\n");
  sections.push({
    title: chunk.slice(0, nl).trim(),
    body: chunk.slice(nl + 1).replace(/^---\s*$/gm, "").trim(),
  });
}
const get = (title) => sections.find((s) => s.title === title)?.body ?? "";

// 基本情報テーブル → key/value
const info = {};
for (const line of get("基本情報").split("\n")) {
  const cells = line.split("|").map((c) => c.trim());
  if (cells.length < 4 || cells[1] === "項目" || /^-+$/.test(cells[1])) continue;
  info[cells[1]] = cells[2];
}
const [nameJa, nameEn] = (info["氏名"] ?? "").split(/[（）]/);

const links = [];
for (const key of ["GitHub", "Zenn"]) {
  for (const m of (info[key] ?? "").matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
    links.push(`<a href="${m[2]}" target="_blank" rel="noopener">${key} ${m[1]}</a>`);
  }
}

// "### " 単位に分割する
const splitBy = (body, level) => {
  const re = new RegExp(`^${"#".repeat(level)} `, "m");
  const parts = body.split(re);
  return {
    lead: parts[0].trim(),
    items: parts.slice(1).map((p) => {
      const nl = p.indexOf("\n");
      return { title: p.slice(0, nl).trim(), body: p.slice(nl + 1).trim() };
    }),
  };
};

const periodOf = (title) => {
  const m = title.match(/^(.*)（([^（）]*〜[^（）]*)）$/);
  return m ? { name: m[1], period: m[2] } : { name: title, period: "" };
};

// 強み
const strengths = splitBy(get("強み"), 3)
  .items.map(({ title, body }) => {
    const [, no, text] = title.match(/^(\d+)\.\s*(.*)$/) ?? [null, "", title];
    return `<article class="strength"><span class="strength-no">${no}</span><h3>${inline(text)}</h3>${md(body)}</article>`;
  })
  .join("\n");

// 職務経歴詳細
const renderProject = ({ title, body }) => {
  const { name, period } = periodOf(title);
  // "- **役割**：..." のメタ行を抜き出す
  const meta = [];
  const rest = body
    .split("\n")
    .filter((line) => {
      const m = line.match(/^- \*\*(役割|担当|技術)\*\*：(.*)$/);
      if (!m) return true;
      meta.push([m[1], m[2]]);
      return false;
    })
    .join("\n");
  const metaHtml = meta
    .map(([k, v]) =>
      k === "技術"
        ? `<div class="meta-row"><dt>${k}</dt><dd class="tags">${v
            .split(" / ")
            .map((t) => `<span class="tag">${t}</span>`)
            .join("")}</dd></div>`
        : `<div class="meta-row"><dt>${k}</dt><dd>${inline(v)}</dd></div>`,
    )
    .join("");
  // 概要文（メタ行より前）と成果（"**主な…**" 以降）に分ける
  const cut = rest.search(/^\*\*主な/m);
  const summary = cut === -1 ? rest : rest.slice(0, cut);
  const details = cut === -1 ? "" : rest.slice(cut);
  return `<article class="project">
  <header><h4>${inline(name)}</h4><span class="period">${period}</span></header>
  ${summary.trim() ? `<div class="project-summary">${md(summary)}</div>` : ""}
  ${metaHtml ? `<dl class="meta">${metaHtml}</dl>` : ""}
  ${details ? `<div class="project-body">${md(details)}</div>` : ""}
</article>`;
};

const careers = splitBy(get("職務経歴詳細"), 3)
  .items.map(({ title, body }) => {
    const { name, period } = periodOf(title);
    const { lead, items } = splitBy(body, 4);
    return `<section class="company">
  <header class="company-head"><h3>${inline(name)}</h3><span class="period">${period}</span></header>
  ${lead ? `<div class="company-lead">${md(lead)}</div>` : ""}
  ${items.map(renderProject).join("\n")}
</section>`;
  })
  .join("\n");

const nav = [
  ["summary", "職務要約"],
  ["strengths", "強み"],
  ["skills", "スキル"],
  ["career", "職務経歴"],
  ["next", "今後挑戦したいこと"],
];

const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>職務経歴書 | ${nameJa}</title>
<meta name="description" content="${nameJa}の職務経歴書">
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="hero">
  <div class="wrap">
    <p class="eyebrow">職務経歴書</p>
    <h1>${nameJa}<span class="name-en">${nameEn ?? ""}</span></h1>
    <p class="hero-meta">${info["居住地"] ?? ""}</p>
    <p class="hero-links">${links.join("")}<button type="button" class="print" onclick="window.print()">PDF で保存</button></p>
  </div>
</header>
<nav class="toc"><div class="wrap">${nav.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</div></nav>
<main class="wrap">
  <section id="summary" class="block summary"><h2>職務要約</h2>${md(get("職務要約"))}</section>
  <section id="strengths" class="block"><h2>強み</h2><div class="strengths">${strengths}</div></section>
  <section id="skills" class="block"><h2>スキル</h2><div class="table-scroll">${md(get("スキル"))}</div></section>
  <section class="block timeline"><h2>経歴タイムライン</h2><div class="timeline-scroll">${get("経歴タイムライン")}</div></section>
  <section id="career" class="block"><h2>職務経歴</h2>${careers}</section>
  <section id="next" class="block"><h2>今後挑戦したいこと</h2>${md(get("今後挑戦したいこと"))}</section>
</main>
<footer class="foot"><div class="wrap">最終更新：${new Date().toISOString().slice(0, 10)}</div></footer>
</body>
</html>
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "index.html"), html);
copyFileSync(join(root, "site/style.css"), join(outDir, "style.css"));
console.log("built dist/index.html");
