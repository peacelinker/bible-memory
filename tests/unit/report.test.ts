import { it, expect, vi, afterEach } from "vitest";
import {
  record,
  empty,
  parseState,
  recordPart,
  type State,
} from "../../src/lib/state";
import { buildReport } from "../../src/engine/report";
import type { Span } from "../../src/engine/expressions";
import type { Filters } from "../../src/engine/report-types";
const text = "가나 다라 마바 사아 자차 카타 파하 거너 더러 머버 서어";
const book = [
  { id: "1:1", text },
  { id: "1:2", text },
];
const lookup = (): Span[] =>
  Array.from({ length: 11 }, (_, i) => ({
    start: 3 * i + 1,
    end: 3 * i + 2,
    kind: i === 10 ? "어미" : "조사",
  }));
const base = Date.parse("2026-01-01T23:58:00+09:00");
const day = 86400000;
function take(s: State, t: number, answer: string, id = "1:1", hint = false) {
  vi.spyOn(Date, "now").mockReturnValue(base + t);
  return record(s, id, "연습", text, answer, "oral", hint, 1, {
    source: "test",
  });
}
afterEach(() => vi.restoreAllMocks());
const report = (s: State, f: Partial<Filters> = {}, spans = lookup) =>
  buildReport(
    s,
    book,
    { days: 30, chapter: 0, mode: "test", ...f },
    base + day * 10,
    spans,
  );
it("한 제출에서 같은 표현은 한 기회, 두 절의 조사 8/100과 어미 4/10을 구분", () => {
  let s = empty();
  for (let i = 0; i < 10; i++) {
    const input =
      (i < 8 ? text.replace("나", "X") : text).slice(0, -1) +
      (i < 4 ? "Y" : "어");
    s = take(s, i * day, input, i % 2 ? "1:1" : "1:2");
  }
  const data = report(s);
  expect(data.rates.find((r) => r.kind === "조사")).toMatchObject({
    errors: 8,
    opportunities: 100,
    rate: 8,
    weak: true,
  });
  expect(data.rates.find((r) => r.kind === "어미")).toMatchObject({
    errors: 4,
    opportunities: 10,
    rate: 40,
    weak: true,
  });
  expect(report(s, { chapter: 1, days: 7 }).attempts).toBe(6);
  expect(report(s, { chapter: 2 }).attempts).toBe(0);
  expect(report(s, { mode: "practice" }).attempts).toBe(0);
  expect(report(s, { days: 0 }).months).toHaveLength(1);
});
it("서울 날짜별 반복, 혼동 방향, 교정 후 재발과 지연 확인", () => {
  let s = take(empty(), 0, text.replace("나", "X"));
  s = take(s, 2000, text.replace("나", "Y"));
  expect(report(s).repeated).toBe(0);
  expect(report(s).confusions).toHaveLength(2);
  s = take(s, day, text);
  s = take(s, day + 1, text, "1:1", true);
  expect(report(s).items[0].status).toBe("재확인 전");
  s = take(s, day * 2, text.replace("나", "X"));
  expect(report(s)).toMatchObject({ repeated: 1, recurrent: 1 });
  expect(report(s).recommendations[0].status).toBe("재발");
  s = take(take(s, day * 3, text), day * 4, text);
  expect(report(s).items[0].status).toBe("지연 확인");
  expect(report(s).recommendations).toHaveLength(0);
});
it("누락 문구 하나는 조사별 분자와 분모에서 제외", () => {
  const d = report(take(empty(), 0, text.slice(6)));
  expect(d.items).toHaveLength(1);
  expect(d.items[0]).toMatchObject({
    kind: "구간 누락",
    start: 0,
    end: 5,
    technique: "bridge",
  });
  expect(d.rates.find((r) => r.kind === "조사")).toMatchObject({
    errors: 0,
    opportunities: 8,
  });
  expect(d.rates.find((r) => r.kind === "어미")?.weak).toBe(false);
});
it("이전 누적 오답을 과거 시도로 만들지 않고 부분 시도는 숙련도에서 분리", () => {
  vi.spyOn(Date, "now").mockReturnValue(base);
  const s = empty();
  s.errors.push({
    verseId: "1:1",
    expectedIndex: 1,
    expected: "나",
    actual: "",
    type: "delete",
    count: 9,
    at: base - 100,
    resolved: false,
  });
  const old = parseState(s);
  const p = recordPart(old, "1:1", text, 0, 2, "가X", {
    source: "drill",
    hint: true,
  });
  expect(p.progress).toEqual({});
  expect(p.attempts).toHaveLength(0);
  expect(report(p).legacy[0].count).toBe(9);
  expect(report(p).attempts).toBe(0);
  expect(report(p, { mode: "practice" }).attempts).toBe(1);
  const t = take(p, day, text.slice(0, 1) + text.slice(2));
  expect(report(t).legacy[0].count).toBe(9);
  expect(report(t).items[0].count).toBe(1);
  expect(t.errors[0].count).toBe(10);
  expect(JSON.stringify(t.settings)).not.toContain(text);
  expect(parseState(JSON.parse(JSON.stringify(t)))).toEqual(t);
  const a = t.settings.analysis!;
  expect(() =>
    parseState({
      ...t,
      settings: {
        ...t.settings,
        analysis: { ...a, events: [...a.events, ...a.events] },
      },
    }),
  ).toThrow();
  expect(report(take(t, day * 2, text)).legacy).toHaveLength(0);
});
it("실시간, 음성, 자기평가와 버전 불일치는 독립 시험에서 제외", () => {
  const s = take(empty(), 0, text);
  const a = s.settings.analysis!;
  const event = a.events[0];
  for (const edit of [
    { live: true },
    { voice: true },
    { source: "self" as const },
    { version: 99 },
    { body: "a".repeat(64) },
  ]) {
    expect(
      report({
        ...s,
        settings: {
          ...s.settings,
          analysis: { ...a, events: [{ ...event, ...edit }] },
        },
      }).attempts,
    ).toBe(0);
  }
  expect(report(empty()).rates.every((r) => r.rate === null)).toBe(true);
});

it("복수 표지 누락, 추가, 수 미확정, 같은 표현의 여러 위치와 누락 문맥", () => {
  const raw = "아이들은 책을 책을 읽는다";
  const positions = (): Span[] => [
    { kind: "복수 표지", start: 2, end: 3 },
    { kind: "복수 표지 추가", start: 6, end: 6 },
    { kind: "조사", start: 6, end: 7 },
    { kind: "조사", start: 9, end: 10 },
    { kind: "어미", start: 12, end: 14 },
  ];
  const calc = (answer: string) =>
    buildReport(
      record(empty(), "1:1", "합성", raw, answer, "oral", false, 1),
      [{ id: "1:1", text: raw }],
      { days: 0, chapter: 0, mode: "test" },
      Date.now(),
      positions,
    );
  const missing = calc(raw.replace("들", ""));
  expect(missing.rates.find((r) => r.kind === "복수 표지")).toMatchObject({
    rate: 100,
    opportunities: 1,
  });
  const extra = calc(raw.slice(0, 6) + "들" + raw.slice(6));
  expect(extra.items[0]).toMatchObject({
    kind: "복수 표지 추가",
    start: 6,
    end: 6,
  });
  expect(extra.rates.find((r) => r.kind === "조사")).toMatchObject({
    errors: 0,
    opportunities: 2,
  });
  expect(calc(raw.slice(0, 9) + "들" + raw.slice(9)).items[0].kind).toBe(
    "판단 보류",
  );
  expect(calc(raw.replace("아이", "XY")).items[0].kind).toBe("기타");
  const two = calc(raw.replaceAll("을", "X"));
  expect(two.items.map((i) => i.start)).toEqual([6, 9]);
  expect(two.confusions[0].count).toBe(2);
  const ambiguous = calc(raw.replace("책을 ", ""));
  expect(ambiguous.excluded).toBe(1);
  expect(ambiguous.rates.find((r) => r.kind === "조사")?.opportunities).toBe(0);
  expect(
    calc(raw.replace("는다", "XY")).rates.find((r) => r.kind === "어미"),
  ).toMatchObject({ opportunities: 1, errors: 1 });
  expect(calc(raw).rates.find((r) => r.kind === "조사")?.rate).toBe(0);
});
it("분류가 바뀐 위치와 원문 불일치 기록은 보류, 연습의 가려진 한 글자도 전체 입력 보관 금지", () => {
  const s = empty();
  s.errors.push({
    verseId: "1:1",
    expectedIndex: 1,
    expected: "X",
    actual: "",
    type: "delete",
    count: 2,
    at: base,
    resolved: false,
  });
  expect(report(s)).toMatchObject({ legacy: [], excluded: 1 });
  vi.spyOn(Date, "now").mockReturnValue(base);
  const p = recordPart(s, "1:1", text, 1, 2, "Y", {
    source: "drill",
    hint: true,
  });
  expect(p.settings.analysis?.events[0].changes).toEqual([[1, "r", ""]]);
  expect(
    report(p, { mode: "practice" }).rates.find((r) => r.kind === "조사"),
  ).toMatchObject({ opportunities: 1, errors: 1 });
});
it("이전 같은 기간의 두 평가일이 있어야 비교, 한 절만 반복하면 약점 후보는 아님", () => {
  let s = take(empty(), 0, text);
  s = take(s, day * 4, text.replace("나", "X"));
  s = take(s, day * 5, text.replace("나", "X"));
  const particle = () =>
    report(s, { days: 7 }).rates.find((r) => r.kind === "조사");
  expect(particle()).toMatchObject({ weak: false, change: null, rate: 10 });
  s = take(s, day * 2, text);
  expect(particle()?.change).toBe(10);
});

it("중복 삽입의 위치가 둘 이상 가능하면 언어 분류를 보류한다", () => {
  const s = take(empty(), 0, text.replace("나", "나나"));
  expect(report(s).excluded).toBe(1);
  expect(report(s).items[0].kind).toBe("판단 보류");
});
it("후반부의 여러 날 누락은 역방향 훈련을 우선한다", () => {
  const omit = text.slice(0, -5);
  const r = report(take(take(empty(), 0, omit), day, omit));
  expect(r.recommendations[0]).toMatchObject({
    kind: "구간 누락",
    technique: "reverse",
    days: 2,
  });
});
