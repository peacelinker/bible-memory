import type { State } from "../lib/state";
import { oralText, type Diff, type Mode } from "./grade";
import verification from "../../data/verification-report.json";
export const CLASS_VERSION = 1;

type Analysis = NonNullable<State["settings"]["analysis"]>;
export type Trial = Analysis["events"][number];
export type Assistance = { live?: boolean; voice?: boolean };

// Preserve the grader's original alignment. Flag positions where another optimal
// edit path could give a different assessment instead of assigning blame there.
function uncertainOffsets(
  text: string,
  input: string,
  from: number,
  style: Mode,
) {
  const positions: number[] = [],
    a: string[] = [];
  Array.from(text.normalize("NFC")).forEach((c, i) => {
    if (style === "strict" || oralText(c)) {
      positions.push(i + from);
      a.push(c);
    }
  });
  positions.push(from + text.length);
  const b = Array.from(
    style === "strict" ? input.normalize("NFC") : oralText(input),
  );
  const m = a.length,
    n = b.length;
  if (m * n > 300000) return positions;
  const d = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    d[i][0] = i;
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
  }
  const seen = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  seen[m][n] = 1;
  const options = positions.map(() => new Set<string>()),
    entry = positions.map(() => new Set<number>()),
    exit = positions.map(() => new Set<number>()),
    insertion = new Set<number>();
  entry[0].add(0);
  exit[m].add(n);
  for (let i = m; i >= 0; i--)
    for (let j = n; j >= 0; j--)
      if (seen[i][j]) {
        const v = d[i][j];
        if (i && d[i - 1][j] + 1 === v) {
          seen[i - 1][j] = 1;
          options[i - 1].add("delete");
          entry[i].add(j);
          exit[i - 1].add(j);
        }
        if (i && j && d[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]) === v) {
          seen[i - 1][j - 1] = 1;
          options[i - 1].add(b[j - 1]);
          entry[i].add(j);
          exit[i - 1].add(j - 1);
        }
        if (j && d[i][j - 1] + 1 === v) {
          seen[i][j - 1] = 1;
          insertion.add(i);
        }
      }
  // Different possible entry or exit columns on an optimal path make a
  // repeated insertion hard to locate even when all aligned letters agree.
  return positions.filter(
    (_, i) =>
      options[i].size > 1 ||
      (insertion.has(i) && (entry[i].size > 1 || exit[i].size > 1)),
  );
}
export function withTrial(
  s: State,
  meta: Pick<
    Trial,
    "id" | "at" | "verseId" | "mode" | "source" | "from" | "hint"
  > &
    Assistance,
  text: string,
  answer: string,
  errors: Diff[],
  style: Mode,
): State["settings"] {
  if (!text.length || errors.length > 4096) return s.settings;
  const { from } = meta;
  // Leave at least one character out if the entire answer was wrong.
  let budget = Math.min(
    8,
    Array.from(style === "oral" ? oralText(answer) : answer).length - 1,
  );
  const changes: Trial["changes"] = errors.map((e) => [
    from + e.expectedIndex,
    e.type === "insert" ? "i" : e.type === "replace" ? "r" : "d",
    e.actual && budget-- > 0 ? e.actual : "",
  ]);
  const event: Trial = {
    ...meta,
    live: !!meta.live,
    voice: !!meta.voice,
    body: verification.sha256,
    version: CLASS_VERSION,
    to: from + text.length,
    changes,
    uncertain: changes.length
      ? uncertainOffsets(text, answer, from, style)
      : [],
  };
  const prior =
    s.settings.analysis?.prior ??
    s.errors.flatMap((e, i): Analysis["prior"] =>
      e.resolved ? [] : [[i, e.count, e.at]],
    );
  return {
    ...s.settings,
    analysis: {
      prior,
      events: [...(s.settings.analysis?.events ?? []), event],
    },
  };
}
