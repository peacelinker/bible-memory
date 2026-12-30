import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Item, Report } from "../../src/engine/report-types";
import ErrorReport, { summaryRows } from "../../src/components/ErrorReport";

import Review from "../../src/components/Review";
import { empty } from "../../src/lib/state";

const item: Item = {
  key: "a",
  verse: { id: "1:1", text: "가 나 다" },
  start: 2,
  end: 3,
  kind: "조사",
  technique: "blank",
  reason: "첫 연습",
  expected: "나",
  actual: "X",
  operation: "바꿔 씀",
  count: 1,
  days: 1,
  last: 1704067200000,
  status: "연습 필요",
  repeat: false,
  recurrent: false,
  history: [],
};
const data: Report = {
  since: null,
  today: "2024-01-01",
  attempts: 0,
  repeated: 0,
  recurrent: 0,
  weak: 0,
  due: 0,
  items: [],
  legacy: [],
  recommendations: [],
  rates: [
    {
      kind: "조사",
      errors: 0,
      opportunities: 0,
      days: 0,
      evaluatedDays: 0,
      verses: 0,
      rate: null,
      sufficient: false,
      weak: false,
      change: null,
    },
  ],
  operations: [],
  confusions: [],
  months: [],
  excluded: 0,
  sources: [],
};
const filters = { days: 30, chapter: 0, mode: "test" } as const;
function html(d: Report, openKey = "") {
  return renderToStaticMarkup(
    <ErrorReport
      data={d}
      filters={filters}
      openKey={openKey}
      onFilter={() => {}}
      onOpen={() => {}}
      onTrain={() => {}}
    />,
  );
}
it("평가 기회가 없으면 0%로 오해할 수 있는 오류율을 표시하지 않는다", () => {
  const s = html(data);
  expect(s).toContain("평가 기록 없음");
  expect(s).not.toContain(">0%");
  expect(s).not.toContain("바로 연습");
});
it("선택한 위치만 강조하고 추가 입력은 이웃 글자를 칠하지 않는다", () => {
  const open = (v: Item) =>
    html({ ...data, items: [v], attempts: 1 }, "item=a");
  expect(open(item)).toContain("가 <mark>나</mark> 다");
  const add = open({ ...item, end: 2, expected: "", operation: "추가" });
  expect(add).toContain('aria-label="글자 추가 위치"');
  expect(add).not.toContain("<mark>");
});
it("요약 내려받기에는 답안과 성구 원문이 없다", () => {
  const s = JSON.stringify(
    summaryRows(
      {
        ...data,
        items: [item],
        confusions: [
          {
            expected: "나",
            actual: "secret",
            operation: "바꿔 씀",
            keys: ["a"],
            count: 1,
          },
        ],
      },
      filters,
    ),
  );
  expect(s).not.toContain(item.verse.text);
  expect(s).not.toContain("secret");
  expect(s).toContain("조사");
});
it("연습을 마치고 정렬이 바뀌어도 선택했던 표현의 평가를 확인할 수 있다", () => {
  const more = Array.from({ length: 10 }, (_, i) => ({
    ...item,
    key: String(i),
  }));
  const items = [
    ...more,
    {
      ...item,
      history: [
        {
          at: item.last,
          pass: false,
          hint: false,
          mode: "테스트",
          source: "직접 입력",
          actual: "X",
          operation: "바꿔 씀",
        },
      ],
    },
  ];
  const s = html({ ...data, attempts: 11, items }, "item=a");
  expect(s.includes("직접 입력")).toBe(true);
});
it("테스트가 없고 연습만 있으면 연습 내역으로 바로 전환할 수 있다", () => {
  const s = html({ ...data, sources: [{ name: "부분 연습", count: 2 }] });
  expect(s.includes("연습 기록 보기")).toBe(true);
});

it("오답 화면은 기존 절별 오답으로 시작하고 분석 보고서는 별도로 연다", () => {
  const state = empty();
  const s = renderToStaticMarkup(
    <Review
      book={[item.verse]}
      state={state}
      errors={state.errors}
      save={() => {}}
      retry={() => {}}
    />,
  );
  expect(s).toMatch(/aria-pressed="true"[^>]*>절별 오답/);
  expect(s).toMatch(/aria-pressed="false"[^>]*>분석 보고서/);
  expect(s).toContain("아직 교정할 오답이 없습니다.");
  expect(s).not.toContain('class="error-report');
  expect(s).not.toContain('class="weak-drill');
});
