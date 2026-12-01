// docs/README.md から Web 版の職務経歴書（dist/index.html）を生成する。
// Cloudflare Pages ではビルドコマンド `yarn build:site`、出力ディレクトリ `dist` を指定する。
//
// - 案件の期間・技術から「案件の流れ」と「技術ごとの実務期間」を自動で描く
// - Markdown 中の <!-- figure: 名前 --> を site/figures/名前.html の図に置き換える
// - 冒頭の数字のうち、自動で出せないものは site/highlights.json に書く
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "docs/README.md"), "utf8");
const outDir = join(root, "dist");

marked.setOptions({ headerIds: false, mangle: false });

const figure = (name) => {
  const file = join(root, "site/figures", `${name}.html`);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
};
const withFigures = (html) => html.replace(/<!-- figure: ([\w-]+) -->/g, (_, n) => figure(n));
const md = (text) => withFigures(marked.parse(text));
const inline = (text) => marked.parseInline(text);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// ---------- 期間 ----------
const now = new Date();
const nowYm = { y: now.getFullYear(), m: now.getMonth() + 1 };
const parseYm = (s) => {
  const m = s?.match(/(\d{4})\/(\d{2})/);
  return m ? { y: +m[1], m: +m[2] } : nowYm; // "現在" は今月
};
const idx = ({ y, m }) => y * 12 + (m - 1);
const parsePeriod = (text) => {
  const [a, b] = text.split("〜");
  return { start: idx(parseYm(a)), end: idx(parseYm(b)) };
};
const fmtMonths = (n) => {
  const y = Math.floor(n / 12);
  const m = n % 12;
  return `${y ? `${y} 年` : ""}${m ? `${m} ヶ月` : y ? "" : "0 ヶ月"}`;
};

// ---------- Markdown の分解 ----------
const sections = [];
for (const chunk of src.split(/^## /m).slice(1)) {
  const nl = chunk.indexOf("\n");
  sections.push({
    title: chunk.slice(0, nl).trim(),
    body: chunk.slice(nl + 1).replace(/^---\s*$/gm, "").trim(),
  });
}
const get = (title) => sections.find((s) => s.title === title)?.body ?? "";

const splitBy = (body, level) => {
  const parts = body.split(new RegExp(`^${"#".repeat(level)} `, "m"));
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
const tableRows = (body) =>
  body
    .split("\n")
    .filter((l) => l.trim().startsWith("|"))
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()))
    .filter((cells) => !cells.every((c) => /^:?-+:?$/.test(c)));

// 基本情報
const info = Object.fromEntries(tableRows(get("基本情報")).slice(1).map(([k, v]) => [k, v]));
const [nameJa, nameEn] = (info["氏名"] ?? "").split(/[（）]/);
const links = [];
for (const key of ["GitHub", "Zenn"]) {
  for (const m of (info[key] ?? "").matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
    links.push(`<a href="${m[2]}" target="_blank" rel="noopener">${key} ${m[1]}</a>`);
  }
}

// ---------- 職務経歴（案件データ） ----------
const companyKey = (name) => name.replace(/^株式会社\s*|株式会社$/g, "").trim();
const projects = [];
const companies = splitBy(get("職務経歴詳細"), 3).items.map(({ title, body }) => {
  const { name, period } = periodOf(title);
  const key = companyKey(name);
  const { lead, items } = splitBy(body, 4);
  const list = items.map(({ title: pt, body: pb }) => {
    const p = periodOf(pt);
    const meta = [];
    const rest = pb
      .split("\n")
      .filter((line) => {
        const m = line.match(/^- \*\*(役割|担当|技術)\*\*：(.*)$/);
        if (!m) return true;
        meta.push([m[1], m[2]]);
        return false;
      })
      .join("\n");
    const tech = (meta.find(([k]) => k === "技術")?.[1] ?? "").split(" / ").filter(Boolean);
    const project = { company: key, name: p.name, period: p.period, ...parsePeriod(p.period), tech, meta, rest };
    projects.push(project);
    return project;
  });
  // 表形式の案件（Vitalize など）
  const rows = tableRows(lead);
  if (rows.length > 1) {
    const head = rows[0];
    for (const r of rows.slice(1)) {
      const row = Object.fromEntries(head.map((h, i) => [h, r[i]]));
      projects.push({
        company: key,
        name: row["案件"],
        period: row["期間"],
        ...parsePeriod(row["期間"]),
        tech: (row["使用技術"] ?? "").split(/,\s*/).filter(Boolean),
        role: row["役割"],
      });
    }
  }
  return { name, key, period, lead, list, isEngineering: items.length > 0 || rows.length > 1 };
});

const engineering = projects.filter((p) => p.tech.length);
const companyColors = {};
const palette = ["c1", "c2", "c3", "c4"];
companies.filter((c) => c.isEngineering).forEach((c, i) => (companyColors[c.key] = palette[i % palette.length]));

const techAttr = (tech) => esc(tech.join("|"));

// ---------- ハイライト ----------
const careerStart = Math.min(...engineering.map((p) => p.start));
const engineerMonths = idx(nowYm) - careerStart + 1;
const extra = existsSync(join(root, "site/highlights.json"))
  ? JSON.parse(readFileSync(join(root, "site/highlights.json"), "utf8"))
  : [];
const highlights = [
  {
    value: String(Math.floor(engineerMonths / 12)),
    unit: "年",
    label: `エンジニア歴（${Math.floor(careerStart / 12)}/${String((careerStart % 12) + 1).padStart(2, "0")} 〜）`,
  },
  { value: String(engineering.length), unit: "件", label: "参画した開発案件" },
  ...extra,
];
const highlightsHtml = highlights
  .map(
    (h) =>
      `<div class="stat"><p class="stat-value">${esc(h.value)}<span>${esc(h.unit ?? "")}</span></p><p class="stat-label">${esc(h.label)}</p></div>`,
  )
  .join("");

// ---------- 技術ごとの実務期間（重なりは 1 回として数える） ----------
const techMonths = {};
for (const p of engineering) {
  for (const t of p.tech) {
    techMonths[t] ??= new Set();
    for (let i = p.start; i <= p.end; i++) techMonths[t].add(i);
  }
}
const techRank = Object.entries(techMonths)
  .map(([t, set]) => [t, set.size, engineering.filter((p) => p.tech.includes(t)).length])
  .sort((a, b) => b[1] - a[1] || b[2] - a[2])
  .slice(0, 14);
const maxMonths = techRank[0]?.[1] ?? 1;
const techChart = `<div class="techbars">${techRank
  .map(
    ([t, n, c]) => `<button type="button" class="techbar" data-tech="${esc(t)}" aria-label="${esc(t)} の案件で絞り込む">
  <span class="techbar-name">${esc(t)}</span>
  <span class="techbar-track"><span class="techbar-fill" style="--w:${((n / maxMonths) * 100).toFixed(1)}%"></span></span>
  <span class="techbar-value">${fmtMonths(n)}<small>${c} 案件</small></span>
</button>`,
  )
  .join("")}</div>
<p class="chart-note">各案件の期間から算出（並行していた期間は重複させずに数えています）。技術名を押すとその技術を使った案件に絞り込めます。</p>`;

// ---------- 案件の流れ（ガントチャート） ----------
const axisStart = Math.floor(careerStart / 12) * 12;
const axisEnd = (nowYm.y + 1) * 12;
const span = axisEnd - axisStart;
const pct = (i) => (((i - axisStart) / span) * 100).toFixed(2);
const years = [];
for (let y = axisStart / 12; y <= axisEnd / 12; y++) years.push(y);
const gantt = `<div class="gantt" style="--now:${pct(idx(nowYm) + 1)}%">
  <div class="gantt-axis">${years
    .map((y) => `<span style="left:${pct(y * 12)}%">${y}</span>`)
    .join("")}</div>
  ${[...engineering]
    .sort((a, b) => a.start - b.start)
    .map(
      (p) => `<div class="gantt-row" data-tech="${techAttr(p.tech)}">
    <span class="gantt-label">${esc(p.name)}<small>${esc(p.company)}・${esc(p.period)}</small></span>
    <span class="gantt-track"><span class="gantt-bar ${companyColors[p.company] ?? ""}" style="left:${pct(p.start)}%;width:${(((p.end - p.start + 1) / span) * 100).toFixed(2)}%"></span></span>
  </div>`,
    )
    .join("")}
  <div class="gantt-legend">${Object.entries(companyColors)
    .map(([k, c]) => `<span><i class="${c}"></i>${esc(k)}</span>`)
    .join("")}<span><i class="now-mark"></i>現在</span></div>
</div>`;

// ---------- 強み ----------
const strengths = splitBy(get("強み"), 3)
  .items.map(({ title, body }) => {
    const [, no, text] = title.match(/^(\d+)\.\s*(.*)$/) ?? [null, "", title];
    return `<article class="strength reveal"><span class="strength-no">${no}</span><h3>${inline(text)}</h3>${md(body)}</article>`;
  })
  .join("\n");

// ---------- 案件カード ----------
const renderProject = (p) => {
  const metaHtml = p.meta
    .map(([k, v]) =>
      k === "技術"
        ? `<div class="meta-row"><dt>${k}</dt><dd class="tags">${p.tech
            .map((t) => `<button type="button" class="tag" data-tech="${esc(t)}">${esc(t)}</button>`)
            .join("")}</dd></div>`
        : `<div class="meta-row"><dt>${k}</dt><dd>${inline(v)}</dd></div>`,
    )
    .join("");
  const cut = p.rest.search(/^\*\*主な/m);
  const summary = cut === -1 ? p.rest : p.rest.slice(0, cut);
  const details = cut === -1 ? "" : p.rest.slice(cut);
  return `<article class="project reveal" data-tech="${techAttr(p.tech)}">
  <header><h4>${inline(p.name)}</h4><span class="period">${p.period}</span></header>
  ${summary.trim() ? `<div class="project-summary">${md(summary)}</div>` : ""}
  ${metaHtml ? `<dl class="meta">${metaHtml}</dl>` : ""}
  ${details ? `<div class="project-body">${md(details)}</div>` : ""}
</article>`;
};

const tableProjects = (c) => {
  const rows = projects.filter((p) => p.company === c.key && !p.meta);
  if (!rows.length) return c.lead ? `<div class="company-lead">${md(c.lead)}</div>` : "";
  return `<div class="mini-projects">${rows
    .map(
      (p) => `<article class="mini reveal" data-tech="${techAttr(p.tech)}">
    <header><h4>${esc(p.name)}</h4><span class="period">${esc(p.period)}</span></header>
    <p class="mini-role">${esc(p.role ?? "")}</p>
    <div class="tags">${p.tech.map((t) => `<button type="button" class="tag" data-tech="${esc(t)}">${esc(t)}</button>`).join("")}</div>
  </article>`,
    )
    .join("")}</div>`;
};

const careers = companies
  .map(
    (c) => `<section class="company">
  <header class="company-head"><h3><i class="dot ${companyColors[c.key] ?? "c0"}"></i>${inline(c.name)}</h3><span class="period">${c.period}</span></header>
  ${c.list.length ? (c.lead ? `<div class="company-lead">${md(c.lead)}</div>` : "") : tableProjects(c)}
  ${c.list.map(renderProject).join("\n")}
</section>`,
  )
  .join("\n");

const nav = [
  ["summary", "職務要約"],
  ["strengths", "強み"],
  ["overview", "経歴の全体像"],
  ["career", "職務経歴"],
  ["next", "今後挑戦したいこと"],
];

const script = `
(() => {
  const root = document.documentElement;
  const bar = document.querySelector(".filter-bar");
  const label = bar.querySelector("strong");
  const items = document.querySelectorAll("[data-tech].project, [data-tech].mini, .gantt-row");
  const setFilter = (tech) => {
    const active = tech && root.dataset.filter !== tech ? tech : "";
    root.dataset.filter = active;
    bar.hidden = !active;
    label.textContent = active;
    items.forEach((el) => {
      const list = (el.dataset.tech || "").split("|");
      el.classList.toggle("dim", !!active && !list.includes(active));
    });
    document.querySelectorAll("[data-tech].tag, .techbar").forEach((b) =>
      b.classList.toggle("on", b.dataset.tech === active));
  };
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".tag, .techbar");
    if (t) {
      setFilter(t.dataset.tech);
      if (t.classList.contains("techbar") && root.dataset.filter) {
        const first = document.querySelector(".project:not(.dim), .mini:not(.dim)");
        first && first.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    if (e.target.closest(".filter-clear")) setFilter("");
  });
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("js-reveal");
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("shown"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  }
})();
`;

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
    <div class="stats">${highlightsHtml}</div>
  </div>
</header>
<nav class="toc"><div class="wrap">${nav.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</div></nav>
<div class="filter-bar" hidden><div class="wrap"><span><strong></strong> を使った案件を表示中</span><button type="button" class="filter-clear">解除</button></div></div>
<main class="wrap">
  <section id="summary" class="block summary"><h2>職務要約</h2>${md(get("職務要約"))}</section>
  <section id="strengths" class="block"><h2>強み</h2><div class="strengths">${strengths}</div></section>
  <section id="overview" class="block">
    <h2>経歴の全体像</h2>
    <h3 class="sub">案件の流れ</h3>
    ${gantt}
    <h3 class="sub">技術ごとの実務期間</h3>
    ${techChart}
    <details class="skills-table"><summary>スキル一覧（表）</summary><div class="table-scroll">${md(get("スキル"))}</div></details>
  </section>
  <section id="career" class="block"><h2>職務経歴</h2>${careers}</section>
  <section id="next" class="block"><h2>今後挑戦したいこと</h2>${md(get("今後挑戦したいこと"))}</section>
</main>
<footer class="foot"><div class="wrap">最終更新：${now.toISOString().slice(0, 10)}</div></footer>
<script>${script}</script>
</body>
</html>
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "index.html"), html);
copyFileSync(join(root, "site/style.css"), join(outDir, "style.css"));
console.log(`built dist/index.html (${engineering.length} projects, ${techRank.length} techs)`);
