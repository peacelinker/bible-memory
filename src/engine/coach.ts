import { grade, oralText, type Diff } from "./grade";
import { cues } from "./practice";
import { type Segment, boundaryVersion } from "./segments";
import type { Lesson } from "../../supabase/functions/gateway/coach";
import type { State } from "../lib/state";
import report from "../../data/verification-report.json" with { type: "json" };
export { segments } from "./segments";
export type { Lesson };
export const lessonKey = (id: string, level = 0) =>
  [id, report.sha256, boundaryVersion * 10 + level].join("@");
export function fresh(n: number): Lesson {
  return {
    step: 0,
    index: 0,
    reverse: false,
    reads: 0,
    hits: 0,
    readGoal: 3,
    goal: 2,
    auto: true,
    at: 0,
    method: "read",
    parts: Array.from({ length: n }, () => ({
      self: 0,
      verified: 0,
      aided: 0,
      live: 0,
      wrong: 0,
      missed: 0,
      joins: 0,
      edge: 0,
      correct: 0,
      complete: false,
      linked: false,
      weak: false,
    })),
  };
}
export function updateLesson(s: State, key: string, l: Lesson): State {
  return {
    ...s,
    settings: {
      ...s.settings,
      coach: { ...s.settings.coach, [key]: { ...l, at: Date.now() } },
    },
  };
}
export function targetRange(parts: Segment[], step: number, index: number) {
  const from = step === 4 || step === 2 || step === 5 ? index : 0;
  const to =
    step === 5
      ? index + 1
      : step === 2 || step === 3
        ? index
        : parts.length - 1;
  const first = parts[from],
    last = parts[to];
  if (step === 5) {
    const left = first.text.match(/\S+\s*$/)![0],
      right = last.text.match(/^\S+/)![0];
    return {
      text: left + right,
      start: first.end - left.length,
      end: last.start + right.length,
      from,
      to,
    };
  }
  return {
    text: parts
      .slice(from, to + 1)
      .map((p) => p.text)
      .join(""),
    start: first.start,
    end: last.end,
    from,
    to,
  };
}
function table(a: string[], b: string[]) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 0; i < a.length; i++) {
    const r = [i + 1];
    for (let j = 0; j < b.length; j++)
      r.push(
        Math.min(
          rows[i][j] + Number(a[i] !== b[j]),
          rows[i][j + 1] + 1,
          r[j] + 1,
        ),
      );
    rows.push(r);
  }
  return rows;
}
export function locate(
  parts: Segment[],
  e: Pick<Diff, "expectedIndex" | "type">,
) {
  const i = parts.findIndex(
    (p) => p.start <= e.expectedIndex && e.expectedIndex < p.end,
  );
  if (
    i < 0 ||
    (e.type === "insert" && i > 0 && parts[i].start === e.expectedIndex)
  )
    return -1;
  return i;
}
// Reject attribution when equally short alignments could put an edit in different chunks.
export function diagnostics(parts: Segment[], answer: string) {
  const text = parts.map((p) => p.text).join("");
  const g = grade(text, answer);
  const a = Array.from(oralText(text)),
    b = Array.from(oralText(answer));
  const positions = (s: string) =>
    Array.from(s.normalize("NFC")).flatMap((c, i) => (oralText(c) ? [i] : []));
  const ax = positions(text);
  const forward = table(a, b),
    back = table([...a].reverse(), [...b].reverse());
  const errors = parts.map(() => 0),
    missing = parts.map(() => 0),
    edges = parts.map(() => 0);
  const suffix: number[] = [];
  let uncertain = 0;

  const possible = Array.from({ length: g.distance }, () => new Set<number>());
  if (g.distance)
    for (let i = 0; i <= a.length; i++)
      for (let j = 0; j <= b.length; j++) {
        const rank = forward[i][j];
        if (rank >= g.distance) continue;
        for (const [di, dj, type] of [
          [0, 1, "insert"],
          [1, 0, "delete"],
          [1, 1, "replace"],
        ] as const) {
          if (
            i + di > a.length ||
            j + dj > b.length ||
            (di && dj && a[i] === b[j])
          )
            continue;
          if (
            rank + 1 + back[a.length - i - di][b.length - j - dj] ===
            g.distance
          )
            possible[rank].add(
              locate(parts, { type, expectedIndex: ax[i] ?? text.length }),
            );
        }
      }
  for (const [rank, e] of g.errors.entries()) {
    const owners = possible[rank];
    const k = locate(parts, e);
    if (k < 0 || owners.size !== 1 || !owners.has(k)) {
      uncertain++;
      continue;
    }
    errors[k]++;
    if (e.type === "delete") missing[k]++;
    const offset = e.expectedIndex - parts[k].start;
    if (
      (k > 0 && offset < 2) ||
      (k < parts.length - 1 && parts[k].text.trimEnd().length - offset <= 2)
    )
      edges[k]++;
    const before = text.slice(0, e.expectedIndex),
      after = text.slice(e.expectedIndex);
    const word =
      (before.match(/\S+$/)?.[0] ?? "") + (after.match(/^\S+/)?.[0] ?? "");
    const tail = cues(word);
    if (
      e.type !== "insert" &&
      [...tail.endings, ...tail.particles].some(
        (x) => x.length >= (after.match(/^\S+/)?.[0].length ?? Infinity),
      )
    )
      suffix.push(e.expectedIndex + 1);
  }
  const accuracy = parts.map((p, i) =>
    Math.max(0, 100 * (1 - errors[i] / Math.max(1, oralText(p.text).length))),
  );
  return { accuracy, uncertain, errors, missing, edges, suffix };
}
