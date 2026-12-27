import "./verify-learning.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { read, file, credit, type Verse } from "./scripture.ts";
import { profile, strategies, blanks, levels } from "../src/engine/profile.ts";
import { segments } from "../src/engine/segments.ts";
const book: Verse[] = read(file);
const issues: { flags: string[] }[] = read(
  "data/reports/chunking-quality-review.json",
);
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const content = book
  .map(({ id, text, chapter }, i) => {
    const p = profile(id),
      notes = issues[i].flags;
    let cursor = 0;
    const marked =
      p.focus
        .map(([a, b, k]) => {
          const before = text.slice(cursor, a);
          cursor = b;
          return (
            esc(before) +
            '<mark title="' +
            esc(k) +
            " · " +
            a +
            "–" +
            b +
            '">' +
            esc(text.slice(a, b)) +
            "<sub>" +
            esc(k) +
            "</sub></mark>"
          );
        })
        .join("") + esc(text.slice(cursor));
    const list = levels
      .map(
        (level, j) =>
          "<h3>" +
          ["표준", "세밀", "확장"][j] +
          '</h3><div class="parts">' +
          segments(text, id, p[level])
            .map(
              ({ start, end, text }, k) =>
                "<span>" +
                esc(text) +
                "<small>" +
                start +
                "–" +
                end +
                " " +
                esc(level === "standard" ? p.roles[k] : "") +
                "</small></span>",
            )
            .join("") +
          "</div>",
      )
      .join("");
    return (
      '<article id="v' +
      id +
      '" data-ch="' +
      chapter +
      '" data-flag="' +
      !!notes.length +
      '"><h2>' +
      id +
      "　" +
      p.type +
      " · " +
      esc(strategies[p.type]) +
      "</h2><b>" +
      esc(notes.join(" · ")) +
      "</b><p>" +
      esc(text) +
      "</p>" +
      list +
      "<h3>표현 후보</h3><p>" +
      marked +
      "</p><h3>25% 빈칸 위치</h3>" +
      blanks(text, p, "25%")
        .map(([a, b]) => a + "–" + b)
        .join(", ") +
      (p.other
        ? '　<a href="#v' + p.other + '">비교 ' + p.other + "</a>"
        : "") +
      "</article>"
    );
  })
  .join("");
mkdirSync(".local", { recursive: true });
writeFileSync(
  ".local/chunking-review.html",
  `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>천국고시 · 404절 검수</title><style>
body{margin:auto;max-width:860px;font:17px/1.85 system-ui;color:#292524;background:#fffbeb}header,article{padding:20px;background:white;border-radius:20px;margin:16px}header{position:sticky;top:0;background:#facc15;z-index:1}article{scroll-margin:165px}h2{font-size:20px}h3,small{font-size:14px;color:#805000}b{color:#a16207}mark,.parts span{background:#fef3c7;border-radius:7px;padding:3px}.parts{display:flex;flex-wrap:wrap;gap:6px}.parts span{padding:6px 10px}small{display:block}select{font:inherit}sub{font-size:10px;color:#805000}a{color:#704000}</style>
<header><strong>천국고시 · 요한계시록 검수 대기</strong>　<select aria-label="장"><option value="">전체 장</option>${Array.from({ length: 22 }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + "장</option>").join("")}</select> <label><input type="checkbox">우선 검토만</label> <output></output></header>
<p style="margin:16px">${credit} · 자동 분석 후보 · 원문 위치는 0부터 시작하며 끝 위치는 제외합니다.</p>${content}
<script>const select=document.querySelector('select'),box=document.querySelector('input')
function filter(){let n=0;for(const el of document.querySelectorAll("article")){el.hidden=!!((select.value&&el.dataset.ch!==select.value)||(box.checked&&el.dataset.flag!=="true"));if(!el.hidden)n++}document.querySelector("output").textContent=n+"절"}
document.addEventListener("change",()=>{filter();scrollTo(0,0)});document.addEventListener("click",e=>{if(e.target.tagName==="A"){select.value="";box.checked=false;filter()}});filter()</script></html>`,
);
