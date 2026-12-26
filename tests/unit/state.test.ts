import { it, expect } from "vitest";
import { empty, parseState, record, csv } from "../../src/lib/state";
it("백업 오염 및 중복 거부", () => {
  const a = record(empty(), "1:1", "무단서", "가", "나", "strict", false, 10);
  expect(parseState(a)).toEqual(a);
  for (const bad of [
    { ...a, token: "bad" },
    { ...a, attempts: a.attempts.concat(a.attempts) },
    { ...a, plan: { type: "free", from: "1:21" } },
  ])
    expect(() => parseState(bad)).toThrow();
  expect(csv(["=1", "나"])).toContain("'=1");
});
it("반복 오답과 무단서 교정", () => {
  let s = empty();
  for (let i = 0; i < 4; i++)
    s = record(s, "1:1", "무단서", "가", "나", "oral", false, 5);
  expect(s.errors[0].count).toBe(4);
  expect(
    record(s, "1:1", "빈칸", "가", "가", "oral", true, 5).errors[0].resolved,
  ).toBe(false);
  expect(
    record(s, "1:1", "무단서", "가", "가", "oral", false, 5).errors[0].resolved,
  ).toBe(true);
});
