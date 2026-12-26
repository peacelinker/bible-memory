import { expect, it } from "vitest";
import { grade, gradeChapter } from "../../src/engine";

it("normalizes canonical forms, retaining formatting feedback and original code point positions", () => {
  const input = "가, 나".normalize("NFD");
  expect(grade(input, "가나")).toMatchObject({
    pass: true,
    accuracy: 100,
    distance: 0,
  });
  expect(grade(input, "가나", "strict")).toMatchObject({
    pass: false,
    accuracy: 50,
    distance: 2,
  });
  expect(grade(input, "가나").strictErrors.map((e) => e.expected)).toEqual([
    ",",
    " ",
  ]);
  expect(grade("가, 😄나", "가😄다").errors).toEqual([
    {
      type: "replace",
      expectedIndex: 4,
      actualIndex: 2,
      expected: "나",
      actual: "다",
    },
  ]);
});
it("distinguishes exactness from accuracy and reports insertions and deletions", () => {
  expect(grade("abcd", "acd")).toMatchObject({
    accuracy: 75,
    pass: false,
    errors: [{ type: "delete", expected: "b", actual: "" }],
  });
  expect(grade("x", "xxxx")).toMatchObject({
    accuracy: 0,
    distance: 3,
    pass: false,
  });
  expect(grade("x", "xy").errors[0].type).toBe("insert");
  expect(grade("ab", "ba").distance).toBe(2);
  expect(grade("abc", "a*c").pass).toBe(false);
  expect(grade("", "").pass).toBe(false);
});
const verses = ["빨강 우산", "초록 모자", "노란 가방"].map((text, i) => ({
  text,
  id: "1:" + (i + 1),
}));
it("detects missing, duplicate, moved verses and internal edits in unnumbered continuous text", () => {
  expect(gradeChapter(verses, "빨강우산노란가방").missing).toEqual(["1:2"]);
  expect(
    gradeChapter(verses, "빨강우산초록모자초록모자노란가방").duplicates,
  ).toEqual(["1:2"]);
  expect(gradeChapter(verses, "초록모자빨강우산노란가방").outOfOrder).toEqual([
    "1:1",
    "1:2",
  ]);
  const result = gradeChapter(verses, "빨강우산초록상자노란가방");
  expect(result.missing).toEqual([]);
  expect(result.rows[1].result.distance).toBe(1);
  expect(result.rows[2].result.pass).toBe(true);
});
it("flags uncertain boundaries and keeps strict line separators consistent", () => {
  expect(gradeChapter(verses, "알수없는입력").ambiguous).toBe(true);
  expect(
    gradeChapter(verses, verses.map((v) => v.text).join("\n"), "strict").pass,
  ).toBe(true);
  expect(gradeChapter(verses, "빨강우산초록모자노란가방").pass).toBe(true);
});
it("reports inserted words at uncertain boundaries instead of silently dropping them", () => {
  const exam = gradeChapter(verses, "빨강우산모호초록모자노란가방");
  expect(exam.pass).toBe(false);
  expect(exam.ambiguous).toBe(true);
});
it("can remove a whole verse even when repeated letters straddle its neighbors", () => {
  const data = ["하하하", "하하하", "나나나"].map((text, i) => ({
    text,
    id: "1:" + (i + 1),
  }));
  expect(gradeChapter(data, "하하하나나나").ambiguous).toBe(true);
  expect(gradeChapter(data, "하하하하하하나나나").ambiguous).toBe(false);
});
it("handles long normalized passages and extensive pasted repetitions within bounded memory", () => {
  const verses = Array.from({ length: 24 }, (_, i) => ({
    id: "1:" + (i + 1),
    text: i + "번째 과자, " + "고구마 ".repeat(20) + "점심.",
  }));
  const actual = verses
    .map((v) => v.text)
    .join("\n")
    .replace("점심", "아침")
    .normalize("NFD");
  const result = gradeChapter(verses, actual);
  expect(result.ambiguous).toBe(false);
  expect(result.distance).toBe(2);
  expect(result.rows.filter((row) => !row.result.pass)).toHaveLength(1);
  expect(grade("나".repeat(500), "라".repeat(5000))).toMatchObject({
    distance: 5000,
    pass: false,
  });
});
