import type { Kind, Span } from "./expressions";
import type { Trial } from "./trial";
import type { Item } from "./report-types";

export type Issue = Span & Pick<Item, "actual" | "operation">;
type Edit = Trial["changes"][number];
const op = { d: "누락", r: "바꿔 씀", i: "추가" } as const;
export function intersects(a: Span, b: Span) {
  if (a.start === a.end)
    return b.start === b.end
      ? a.start === b.start
      : a.start > b.start && a.start < b.end;
  if (b.start === b.end) return intersects(b, a);
  return a.end > b.start && a.start < b.end;
}
function group(text: string, changes: Edit[]) {
  const groups: Edit[][] = [];
  for (const edit of changes) {
    const prev = groups.at(-1)?.at(-1);
    if (
      prev &&
      edit[1] === prev[1] &&
      (edit[1] === "i"
        ? prev[0] === edit[0]
        : edit[1] === "d"
          ? !text.slice(prev[0] + 1, edit[0]).trim()
          : prev[0] + 1 === edit[0])
    )
      groups[groups.length - 1].push(edit);
    else groups.push([edit]);
  }
  return groups;
}
function difference(edits: Edit[], kind: Kind): Issue {
  const start = edits[0][0],
    last = edits[edits.length - 1],
    end = last[0] + Number(last[1] !== "i");
  const operation = edits.every((e) => e[1] === edits[0][1])
    ? op[edits[0][1]]
    : "바꿔 씀";
  const actual = edits.some((e) => e[1] !== "d" && !e[2])
    ? ""
    : edits.map((e) => e[2]).join("");
  return { start, end, operation, actual, kind };
}
export function assess(text: string, e: Trial, spans: Span[]) {
  const issues: Issue[] = [],
    assessed: Span[] = [],
    blocked: Span[] = [];
  const uncertain = new Set(e.uncertain);
  const isUncertain = (s: Span) =>
    e.uncertain.some((p) =>
      s.start === s.end ? p === s.start : p >= s.start && p < s.end,
    );
  const taken = new Set<Edit>();
  // A whole missing word or a run crossing a word boundary is one omission.
  // Its enclosed particles, endings and number markers weren't assessed.
  for (const g of group(text, e.changes)) {
    if (g[0][1] !== "d") continue;
    const item = difference(g, "구간 누락");
    const { start, end } = item;
    if (
      !/\s/.test(text.slice(start, end)) &&
      ((start > 0 && !/\s/.test(text[start - 1])) ||
        (end < text.length && !/\s/.test(text[end])))
    )
      continue;
    if (isUncertain(item)) item.kind = "판단 보류";
    blocked.push(item);
    issues.push(item);
    g.forEach((d) => taken.add(d));
  }
  for (const s of spans) {
    const slot = s.start === s.end;
    if (
      s.start < e.from ||
      s.end > e.to ||
      (slot && (s.start === e.from || s.end === e.to))
    )
      continue;
    if (
      isUncertain(s) ||
      blocked.some((b) => intersects(s, b) || (slot && s.start === b.end))
    )
      continue;
    const hits = e.changes.filter(([p, t]) =>
      slot
        ? t === "i" && p === s.start
        : t === "i"
          ? p > s.start && p < s.end
          : p >= s.start && p < s.end,
    );
    if (
      slot &&
      ((hits.length && !(hits.length === 1 && hits[0][2] === "들")) ||
        e.changes.some(([p, t]) => t !== "i" && p === s.start - 1))
    )
      continue;
    // Only an omitted marker counts towards marker omission rate.
    if (s.kind === "복수 표지" && hits.some((d) => d[1] !== "d")) continue;
    assessed.push(s);
    if (hits.length) {
      issues.push(difference(hits, s.kind));
      hits.forEach((h) => taken.add(h));
    }
  }
  for (const g of group(
    text,
    e.changes.filter((d) => !taken.has(d)),
  )) {
    const unknown = g.some(
      ([p, , actual]) =>
        uncertain.has(p) || actual === "들" || text[p] === "들",
    );
    issues.push(difference(g, unknown ? "판단 보류" : "기타"));
  }
  return { issues, assessed, blocked };
}
