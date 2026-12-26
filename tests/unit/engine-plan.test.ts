import { expect, it } from "vitest";
import {
  IDS,
  quarters,
  schedule,
  seoulDate,
  updateProgress,
} from "../../src/engine";
const day = 86_400_000,
  t = Date.parse("2027-01-04T00:00:00Z");
const verses = Array.from({ length: 22 }, (_, i) => i + 1).flatMap((ch) =>
  Array.from({ length: 30 }, (_, j) => ({
    id: ch + ":" + (j + 1),
    text: "모형 글자",
  })),
);
it("requires independent attempts and elapsed recall, not repeated same-day practice", () => {
  const read = updateProgress(undefined, "read", t);
  expect(read.level).toBe(1);
  const hint = updateProgress(read, "hint", t);
  expect(hint.level).toBe(2);
  const first = updateProgress(hint, "pass", t);
  expect(first.level).toBe(2);
  expect(first.due).toBe(t + 600000);
  expect(updateProgress(first, "pass", t)).toEqual(first);
  let p = updateProgress(first, "pass", t + 600000);
  expect(p.level).toBe(3);
  for (let i = 1; i < 20; i++)
    p = updateProgress(p, "pass", t + 600000 + i * 1000);
  expect(p.level).toBe(3);
  expect(p.due).toBe(t + 600000 + day);
  p = updateProgress(p, "pass", t + 600000 + 7 * day);
  expect(p.level).toBe(4);
  p = updateProgress(p, "pass", t + 600000 + 30 * day);
  expect(p.level).toBe(5);
  p = updateProgress(p, "pass", t + 600000 + 90 * day);
  expect(p.level).toBe(6);
  const fail = updateProgress(p, "fail", p.last + 1);
  expect(fail.interval).toBeLessThan(p.interval);
  expect(fail.level).toBeLessThan(p.level);
  expect(updateProgress(fail, "fail", fail.last + 1).level).toBeLessThan(
    fail.level,
  );
});
it("supports the entire interval ladder", () => {
  let p = updateProgress(undefined, "pass", t);
  for (const delay of [
    600000,
    day,
    3 * day,
    7 * day,
    14 * day,
    30 * day,
    60 * day,
    90 * day,
    90 * day,
  ]) {
    expect(p.due - p.last).toBe(delay);
    p = updateProgress(p, "pass", p.due);
  }
});
it("schedules 404 unique canonical ids across quarters, plus separate Q3 review", () => {
  expect(new Set(IDS).size).toBe(404);
  expect(quarters).toHaveLength(4);
  const plans = [1, 4, 7, 10].map((m) =>
    schedule(verses, {}, { type: "regular" }, Date.UTC(2027, m - 1, 5)),
  );
  expect(plans.map((p) => p.scope.length)).toEqual([113, 81, 102, 108]);
  expect(plans.flatMap((p) => p.scope)).toEqual(IDS);
  expect(plans[2].review.some((id) => id.startsWith("11:"))).toBe(true);
});
it("uses Korean dates and weekly routine with cumulative exams and catch-up", () => {
  expect(seoulDate(Date.parse("2027-01-01T15:00:00Z"))).toBe("2027-01-02");
  const regular = { type: "regular" } as const;
  const plan = schedule(verses, {}, regular, t);
  expect([2, 3]).toContain(plan.fresh.length);
  expect(schedule(verses, {}, regular, t + 4 * day).kind).toBe("exam");
  expect(schedule(verses, {}, regular, t + 5 * day).kind).toBe("remedial");
  expect(schedule(verses, {}, regular, t + 6 * day).kind).toBe("rest");
  expect(schedule(verses, {}, regular, Date.UTC(2027, 2, 30)).catchup).toBe(
    true,
  );
});
it("uses custom range, calendar exceptions and backlog", () => {
  const custom = {
    type: "custom",
    start: "2027-01-04",
    end: "2027-01-14",
    from: "1:2",
    to: "1:6",
    weekdays: [1, 2, 3],
    rest: ["2027-01-05"],
    exams: ["2027-01-06"],
  } as const;
  const progress = { "1:3": updateProgress(undefined, "fail", t - day) };
  const plan = schedule(verses, progress, custom, t);
  expect(plan.scope).toEqual(["1:2", "1:3", "1:4", "1:5", "1:6"]);
  expect(plan.days).toBe(4);
  expect(plan.review).toContain("1:3");
  expect(plan.backlog).toBe(1);
  expect(schedule(verses, {}, custom, t + day).kind).toBe("rest");
  expect(schedule(verses, {}, custom, t + 2 * day).kind).toBe("exam");
  expect(schedule(verses, {}, custom, t + 7 * day * 2).kind).toBe("rest");
  expect(schedule(verses, progress, { type: "review" }, t).fresh).toEqual([]);
});
it("keeps Q3 supplementary review within the daily time budget", () => {
  const plan = schedule(verses, {}, { type: "regular" }, Date.UTC(2027, 6, 5));
  expect(plan.review.length).toBeLessThanOrEqual(2);
  expect([2, 3]).toContain(plan.fresh.length);
});
it("limits strict memorization load under low time and backlog", () => {
  const plan = { type: "custom", from: "1:1", to: "1:20" } as const;
  const due = Object.fromEntries(
    IDS.slice(0, 10).map((id) => [
      id,
      updateProgress(undefined, "fail", t - 1),
    ]),
  );
  expect(schedule(verses, due, { ...plan, minutes: 10 }, t).fresh).toHaveLength(
    0,
  );
  expect(schedule(verses, {}, { ...plan, minutes: 10 }, t).fresh).toHaveLength(
    1,
  );
  expect(
    schedule(
      verses.map((v) => ({ ...v, text: "우산, ".repeat(50) })),
      {},
      plan,
      t,
    ).fresh,
  ).toHaveLength(1);
  expect(
    schedule(verses, {}, { ...plan, type: "intensive" }, t).fresh.length,
  ).toBeGreaterThan(3);
});
it("honors shifted quarterly deadlines and excludes unverified material", () => {
  expect(
    schedule(
      [],
      {},
      { type: "regular", milestones: ["2027-04-15"] },
      Date.UTC(2027, 3, 1),
    ),
  ).toMatchObject({ quarter: 1, fresh: [], review: [] });
});
it("recognizes delayed milestones independently of scheduled review dates", () => {
  let p = updateProgress(undefined, "pass", t);
  p = updateProgress(p, "pass", p.due);
  for (let i = 0; i < 2; i++) p = updateProgress(p, "pass", p.due);
  expect(p.due).toBeGreaterThan(p.anchor + 7 * day);
  expect(updateProgress(p, "pass", p.anchor + 7 * day).level).toBe(4);
});
it("reserves the last seven days of a regular quarter for exams and corrections", () => {
  expect(
    schedule(verses, {}, { type: "regular" }, Date.UTC(2027, 2, 29)).kind,
  ).toBe("exam");
  expect(
    schedule(verses, {}, { type: "regular" }, Date.UTC(2027, 2, 30)).kind,
  ).toBe("remedial");
  expect(
    schedule(verses, {}, { type: "regular" }, Date.UTC(2027, 2, 31)).fresh,
  ).toEqual([]);
  expect(
    schedule(verses, {}, { type: "regular" }, Date.UTC(2027, 2, 28)).kind,
  ).toBe("rest");
});

it("rotates Q3 bonus even when chapter 11 was mastered and is not due", () => {
  const now = Date.UTC(2027, 6, 5);
  const progress = Object.fromEntries(
    IDS.filter((id) => id.startsWith("11:")).map((id) => [
      id,
      {
        ...updateProgress(undefined, "pass", now - day),
        level: 6,
        due: now + 30 * day,
      },
    ]),
  );
  const first = schedule(verses, progress, { type: "regular" }, now).review;
  const next = schedule(
    verses,
    progress,
    { type: "regular" },
    now + day,
  ).review;
  expect(first).toHaveLength(2);
  expect(next).toHaveLength(2);
  expect(first).not.toEqual(next);
});
it("keeps due reviews going after the final quarter without new assignments", () => {
  const p = { "1:1": updateProgress(undefined, "fail", t) };
  const next = schedule(verses, p, { type: "regular" }, Date.UTC(2028, 0, 3));
  expect(next.review).toContain("1:1");
  expect(next.fresh).toEqual([]);
});
