import type { Verse } from "./grade";
export const COUNTS = [
  20, 29, 22, 11, 14, 17, 17, 13, 21, 11, 19, 17, 18, 20, 8, 21, 18, 24, 21, 15,
  27, 21,
];
export const IDS = COUNTS.flatMap((count, i) =>
  Array.from({ length: count }, (_, v) => i + 1 + ":" + (v + 1)),
);
export const quarters = [
  [1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11],
  [12, 13, 14, 15, 16, 17],
  [18, 19, 20, 21, 22],
];
const day = 86_400_000;
const intervals = [600000, ...[1, 3, 7, 14, 30, 60, 90].map((x) => x * day)];
export type Progress = {
  level: number;
  streak: number;
  errors: number;
  interval: number;
  due: number;
  last: number;
  anchor: number;
  lastSuccess: number;
};
export type Practice = "read" | "hint" | "pass" | "fail";
export function updateProgress(
  prev: Progress | undefined,
  event: Practice,
  now = Date.now(),
): Progress {
  const p = prev ?? {
    level: 0,
    streak: 0,
    errors: 0,
    interval: -1,
    due: now,
    last: now,
    anchor: 0,
    lastSuccess: 0,
  };
  if (now < p.last) return p;
  if (event === "read") return { ...p, last: now, level: Math.max(1, p.level) };
  if (event === "hint")
    return {
      ...p,
      last: now,
      level: Math.max(2, p.level),
      streak: 0,
      lastSuccess: 0,
      interval: -1,
      due: now,
      anchor: 0,
    };
  if (event === "fail")
    return {
      ...p,
      last: now,
      errors: p.errors + 1,
      level: Math.max(1, p.level - 1),
      streak: 0,
      lastSuccess: 0,
      interval: -1,
      due: now,
      anchor: 0,
    };
  if (p.streak > 0 && now < p.due) {
    if (p.streak < 2) return p;
    // An early test may demonstrate elapsed retention without shortening the review ladder.
    const level = retentionLevel(now - p.anchor);
    return level > p.level ? { ...p, level, last: now, lastSuccess: now } : p;
  }
  const interval = Math.min(intervals.length - 1, p.interval + 1);
  const streak = p.streak + 1;
  const anchor = streak === 2 ? now : p.anchor;
  const earned = streak < 2 ? 2 : retentionLevel(now - anchor);
  return {
    ...p,
    anchor,
    streak,
    last: now,
    lastSuccess: now,
    level: Math.max(p.level, earned),
    interval,
    due: now + intervals[interval],
  };
}
function retentionLevel(elapsed: number) {
  return elapsed >= 90 * day
    ? 6
    : elapsed >= 30 * day
      ? 5
      : elapsed >= 7 * day
        ? 4
        : 3;
}
export type Plan = {
  type: "regular" | "custom" | "advance" | "free" | "intensive" | "review";
  start?: string;
  end?: string;
  from?: string;
  to?: string;
  weekdays?: readonly number[];
  rest?: readonly string[];
  exams?: readonly string[];
  minutes?: number;
  milestones?: readonly string[];
};
export type DayKind = "rest" | "study" | "exam" | "remedial";
const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function seoulDate(now = Date.now()) {
  return dateFormat.format(now);
}
const iso = (stamp: number) => new Date(stamp).toISOString().slice(0, 10);
const chapter = (id: string) => Number(id.split(":")[0]);
const ends = ["2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31"];

function cost(text: string) {
  const words = text.split(/\s+/u);
  return (
    5 +
    Math.min(10, Array.from(text).length / 19) +
    new Set(words).size / 12 +
    (text.match(/[,;:!?]/gu)?.length ?? 0) * 0.35
  );
}
export function schedule(
  verses: Verse[],
  progress: Record<string, Progress>,
  plan: Plan,
  now = Date.now(),
) {
  const today = seoulDate(now);
  const regular = plan.type === "regular";
  const dates = ends.map((date, i) => plan.milestones?.[i] || date);
  const q = dates.findIndex((d) => d >= today);
  const quarter = q < 0 ? 4 : q + 1;
  const start = plan.start || (regular ? "2027-01-01" : today);
  const end =
    plan.end ||
    (regular ? dates[quarter - 1] : iso(Date.parse(today) + 89 * day));
  const lower = plan.from ? IDS.indexOf(plan.from) : 0;
  const upper = plan.to ? IDS.indexOf(plan.to) : IDS.length - 1;
  const scope = regular
    ? IDS.filter((id) => quarters[quarter - 1].includes(chapter(id)))
    : lower < 0
      ? []
      : IDS.slice(lower, upper + 1);
  const catalog = new Map(
    verses.filter((v) => v.text.trim()).map((v) => [v.id, v.text]),
  );
  const status = (date: string): DayKind => {
    if (date < start || date > end || plan.rest?.includes(date)) return "rest";
    if (plan.exams?.includes(date)) return "exam";
    const dow = new Date(date).getUTCDay();
    if (plan.weekdays?.length)
      return plan.weekdays.includes(dow) ? "study" : "rest";
    if (!regular) return "study";
    if (dow && Date.parse(end) - Date.parse(date) < 7 * day)
      return dow % 2 ? "exam" : "remedial";
    return dow === 0
      ? "rest"
      : dow === 5
        ? "exam"
        : dow === 6
          ? "remedial"
          : "study";
  };
  const kind = status(today);
  let days = 0;
  for (
    let stamp = Date.parse(today > start ? today : start);
    stamp <= Date.parse(end);
    stamp += day
  )
    if (status(iso(stamp)) === "study") days++;
  const unseen = scope.filter((id) => !progress[id]?.level);
  const remaining = unseen.length;
  const minutes = Math.max(1, plan.minutes ?? 30);
  const pool = (
    regular ? IDS.slice(0, IDS.indexOf(scope[scope.length - 1]) + 1) : scope
  ).filter((id) => catalog.has(id));
  const bonus = (id: string) => regular && quarter === 3 && chapter(id) === 11;
  const due = (id: string) => progress[id]?.due <= now;
  const backlog = pool.filter(due).length;
  const priority = (id: string) => {
    const p = progress[id];
    return p
      ? (due(id) ? 1000 + Math.min(99, (now - p.due) / day) : 0) +
          Math.min(99, p.errors * 3) +
          6 -
          p.level
      : 0;
  };
  const supplemental = pool.filter(bonus);
  const rotate =
    (Math.floor(Date.parse(today) / day) * 2) %
    Math.max(1, supplemental.length);
  const extra = new Set(
    supplemental
      .slice(rotate)
      .concat(supplemental.slice(0, rotate))
      .slice(0, 2),
  );
  const reviewPool = pool.filter((id) => {
    const p = progress[id];
    if (kind === "rest")
      return regular && today > end && !plan.rest?.includes(today) && due(id);
    if (kind === "exam") return Boolean(p?.level) || bonus(id);
    if (extra.has(id)) return true;
    if (!p) return false;
    return (
      due(id) ||
      plan.type === "review" ||
      (kind === "remedial" && (p.level < 3 || p.errors > 0))
    );
  });
  if (kind !== "exam") reviewPool.sort((a, b) => priority(b) - priority(a));
  const review =
    kind === "exam"
      ? reviewPool
      : reviewPool.slice(
          0,
          Math.max(
            1,
            Math.floor(
              minutes / (kind === "remedial" || plan.type === "review" ? 1 : 2),
            ),
          ),
        );
  const pace = Math.ceil(remaining / Math.max(1, days));
  const catchup = remaining > 0 && (pace > 3 || days <= 7);
  const maxNew = plan.type === "intensive" ? 8 : catchup ? 5 : 3;
  const target =
    kind !== "study" || plan.type === "review"
      ? 0
      : Math.min(
          remaining,
          maxNew,
          Math.max(plan.type === "intensive" ? 5 : 2, pace),
        );
  const fresh: string[] = [];
  let budget =
    minutes -
    review.reduce(
      (sum, id) =>
        sum +
        (1.2 +
          (6 - (progress[id]?.level ?? 0)) / 6 +
          Math.min(2, (progress[id]?.errors ?? 0) * 0.25)),
      0,
    );
  for (const id of unseen) {
    if (!catalog.has(id)) continue;
    const time = cost(catalog.get(id)!);
    if (
      fresh.length >= target ||
      (budget < time && (fresh.length > 0 || backlog > 0))
    )
      break;
    fresh.push(id);
    budget -= time;
  }
  return {
    kind,
    fresh,
    review,
    backlog,
    remaining,
    days,
    target,
    quarter,
    scope,
    catchup,
  };
}
