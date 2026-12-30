import { withTrial, type Assistance } from "../engine/trial";
import {
  analysisSchema,
  linkedAnalysis,
} from "../../supabase/functions/gateway/validation";
import { lessons } from "../../supabase/functions/gateway/coach";
import { z } from "zod";
import {
  grade,
  IDS,
  updateProgress,
  type Mode,
  type Plan,
  type Progress,
} from "../engine";
export const courses = {
  regular: "연간 정규 과정",
  custom: "맞춤 암송 과정",
  advance: "선행 학습 과정",
  free: "자유 암송 과정",
  intensive: "집중 암송 과정",
  review: "복습 전용 과정",
};
const id = z.string().refine((x) => IDS.includes(x)),
  n = z.int().nonnegative(),
  date = z.iso
    .date()
    .max(10)
    .refine((x) => x >= "1900-01-01" && x <= "2200-12-31");
export const planSchema = z
  .strictObject({
    type: z.enum([
      "regular",
      "custom",
      "advance",
      "free",
      "intensive",
      "review",
    ]),
    start: date.optional(),
    end: date.optional(),
    from: id.optional(),
    to: id.optional(),
    weekdays: z.array(n.max(6)).max(7).optional(),
    rest: z.array(date).optional(),
    exams: z.array(date).optional(),
    minutes: n.min(1).max(600).optional(),
    milestones: z.array(date).length(4).optional(),
  })
  .refine(
    (p) =>
      (!p.start || !p.end || p.start <= p.end) &&
      IDS.indexOf(p.from || "1:1") <= IDS.indexOf(p.to || "22:21") &&
      (!p.milestones || p.milestones.every((v, i, a) => !i || v > a[i - 1])),
  );
const schema = z
  .strictObject({
    plan: planSchema,
    progress: z.record(
      id,
      z.strictObject({
        level: n.max(6),
        streak: n,
        errors: n,
        interval: z.int().min(-1).max(7),
        due: n,
        last: n,
        anchor: n,
        lastSuccess: n,
      }),
    ),
    attempts: z
      .array(
        z.strictObject({
          id: z.uuid(),
          verseId: id,
          mode: z.string().max(40),
          accuracy: z.number().min(0).max(100),
          distance: n,
          pass: z.boolean(),
          hint: z.boolean(),
          at: n,
          seconds: n.max(3600),
          review: z.boolean(),
        }),
      )
      .refine((a) => new Set(a.map((x) => x.id)).size === a.length),
    errors: z.array(
      z.strictObject({
        verseId: id,
        type: z.enum(["insert", "delete", "replace"]),
        expected: z.string().max(4),
        actual: z.string().max(4),
        expectedIndex: n,
        count: n.min(1),
        at: n,
        resolved: z.boolean(),
      }),
    ),
    notes: z.record(id, z.string().max(3000)),
    settings: z.strictObject({
      coach: lessons.optional(),
      analysis: analysisSchema.optional(),
      dark: z.boolean(),
      size: n.min(15).max(30),
    }),
  })
  .refine(linkedAnalysis);
export type State = Omit<z.infer<typeof schema>, "progress" | "plan"> & {
  progress: Record<string, Progress>;
  plan: Plan;
};
export const parseState = (data: unknown): State => schema.parse(data);
export const empty = (): State => ({
  plan: { type: "regular" },
  progress: {},
  attempts: [],
  errors: [],
  notes: {},
  settings: { dark: false, size: 19 },
});
export function record(
  s: State,
  verseId: string,
  mode: string,
  truth: string,
  answer: string,
  style: Mode,
  hint: boolean,
  seconds: number,
  meta: Assistance & { source: "test" | "guided" } = {
    source: hint ? "guided" : "test",
  },
) {
  const { accuracy, distance, pass, errors } = grade(truth, answer, style);
  const at = Date.now(),
    prev = s.progress[verseId],
    all = s.errors.map((e) => ({
      ...e,
      resolved: e.resolved || (e.verseId === verseId && pass && !hint),
    }));
  for (const { type, expected, actual, expectedIndex } of errors) {
    const e = all.find(
      (x) =>
        x.verseId === verseId &&
        x.type === type &&
        x.expectedIndex === expectedIndex &&
        x.expected === expected &&
        x.actual === actual,
    );
    if (e) {
      e.count++;
      e.at = at;
      e.resolved = false;
    } else
      all.push({
        type,
        expected,
        actual,
        expectedIndex,
        verseId,
        count: 1,
        at,
        resolved: false,
      });
  }
  const attempt = {
    id: crypto.randomUUID(),
    verseId,
    mode,
    accuracy,
    distance,
    pass,
    hint,
    at,
    seconds: Math.min(3600, Math.max(0, Math.round(seconds))),
    review: !!prev,
  };
  return {
    ...s,
    settings: withTrial(
      s,
      { ...meta, verseId, mode, at, id: attempt.id, from: 0, hint },
      truth,
      answer,
      errors,
      style,
    ),
    attempts: [...s.attempts, attempt],
    errors: all,
    progress: {
      ...s.progress,
      [verseId]: updateProgress(
        prev,
        pass ? (hint ? "hint" : "pass") : "fail",
        at,
      ),
    },
  };
}
export function recordPart(
  s: State,
  verseId: string,
  text: string,
  from: number,
  to: number,
  answer: string,
  options: Assistance & { source: "chunk" | "drill" | "self"; hint: boolean },
): State {
  if (from < 0 || to <= from || to > text.length) return s;
  const part = text.slice(from, to);
  const mode =
    options.source === "self"
      ? "자기평가"
      : options.source === "drill"
        ? "약점 부분"
        : "청킹 부분";
  return {
    ...s,
    settings: withTrial(
      s,
      {
        ...options,
        id: crypto.randomUUID(),
        verseId,
        mode,
        at: Date.now(),
        from,
      },
      part,
      answer,
      options.source === "self" ? [] : grade(part, answer, "oral").errors,
      "oral",
    ),
  };
}
export const csv = (row: unknown[]) =>
  row
    .map(
      (v) =>
        '"' +
        String(v)
          .replace(/^[\s]*[=+@-]/, "'$&")
          .replaceAll('"', '""') +
        '"',
    )
    .join(",");
export function download(name: string, content: unknown) {
  const isCsv = Array.isArray(content);
  const url = URL.createObjectURL(
    new Blob(
      [
        isCsv
          ? "\ufeff" + content.map(csv).join("\r\n")
          : JSON.stringify(content),
      ],
      { type: isCsv ? "text/csv;charset=utf-8" : "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "천국고시-" + name + (isCsv ? ".csv" : ".json");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const label = (id: string) => id.replace(":", "장 ") + "절";
export const pct = (v: number, total: number) =>
  total ? ((100 * v) / total).toFixed(1) + "%" : "—";
