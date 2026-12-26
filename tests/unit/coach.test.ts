import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  segments,
  targetRange,
  diagnostics,
  fresh,
  updateLesson,
  lessonKey,
} from "../../src/engine/coach";
import { empty, parseState } from "../../src/lib/state";
import { grade } from "../../src/engine";
import report from "../../data/verification-report.json";
const bytes = readFileSync("data/verified/revelation.krv.json");
const book = JSON.parse(bytes.toString());
it("404절 해시, 공백, 번호, 어절과 연결 순서 보존", () => {
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(report.sha256);
  expect(book).toHaveLength(404);
  const counts = new Set();
  for (const { text, id, verificationStatus } of book) {
    expect(verificationStatus).toBe("VERIFIED");
    const p = segments(text, id);
    counts.add(p.length);
    expect(p.map((x) => x.text).join("")).toBe(text);
    p.forEach((x, i) => {
      expect(x.start).toBe(i ? p[i - 1].end : 0);
      expect(x.text).toBe(text.slice(x.start, x.end));
      if (i) expect(text[x.start - 1]).toMatch(/\s/);
      expect(targetRange(p, 3, i).text).toBe(text.slice(0, x.end));
      expect(targetRange(p, 4, i).text).toBe(text.slice(x.start));
      expect(targetRange(p, 2, i).text).toBe(x.text);
      if (i + 1 < p.length)
        expect(targetRange(p, 5, i).text).toBe(
          x.text.match(/\S+\s*$/)![0] + p[i + 1].text.match(/^\S+/)![0],
        );
    });
  }
  expect(counts.size).toBeGreaterThan(4);
  expect(segments("짧은 문장").length).toBe(1);
  expect(segments("나".repeat(40)).length).toBe(1);
});
it("경계의 모호한 오류와 정확한 글자 치환 구별", () => {
  const p = segments("가나 다라", "", [3]);
  expect(diagnostics(p, "가나X다라").uncertain).toBe(1);
  expect(diagnostics(p, "가나 다마").accuracy).toEqual([100, 50]);
  expect(diagnostics(segments("가가 가가", "", [3]), "가가가").uncertain).toBe(
    1,
  );
  expect(grade(targetRange(p, 3, 1).text, "가 나다라").pass).toBe(true);
  expect(grade(targetRange(p, 2, 0).text, "가다").pass).toBe(false);
});
it("부분 연습 상태를 계정별로 분리하고 전체 숙련도는 보존", () => {
  const a = empty(),
    key = lessonKey("1:1"),
    lesson = fresh(3);
  lesson.parts[0].self = 2;
  const b = parseState(updateLesson(a, key, lesson));
  expect(b.settings.coach?.[key].parts[0].self).toBe(2);
  expect(a.settings.coach).toBeUndefined();
  expect(b.attempts).toEqual([]);
  expect(b.progress).toEqual({});
  expect(() =>
    parseState({
      ...b,
      settings: { ...b.settings, coach: { [key]: { ...lesson, index: 9 } } },
    }),
  ).toThrow();
});
