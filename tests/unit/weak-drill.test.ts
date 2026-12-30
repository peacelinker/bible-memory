import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import WeakDrill from "../../src/components/WeakDrill";
import { empty } from "../../src/lib/state";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { segments } from "../../src/engine/segments";
import { drillRanges } from "../../src/engine/weak-drill";
import type { Verse } from "../../src/engine";

describe("오답 위치에서 시작하는 집중 훈련", () => {
  const text = "그림을 보고 낱말을 골라 끝까지 읽기";
  const parts = segments(text, "", [7, 14]);
  const focus = { start: 7, end: 10 };
  it("같은 조사라도 지정한 위치만 가린다", () => {
    const [focus] = drillRanges(text, parts, { start: 9, end: 10 }, "blank");
    expect(focus).toMatchObject({ start: 9, end: 10 });
    expect(text.slice(focus.start, focus.end)).toBe("을");
  });
  it("원문에 없는 추가 입력은 그 자리에 인접한 어절을 연습한다", () => {
    for (const [point, word] of [
      [0, "그림을"],
      [3, "그림을"],
      [8, "낱말을"],
      [text.length, "읽기"],
    ] as const) {
      const [focus] = drillRanges(
        text,
        parts,
        { start: point, end: point },
        "blank",
      );
      expect(text.slice(focus.start, focus.end)).toBe(word);
    }
  });
  it("복수 표지를 잘못 더한 위치가 다음 어절 첫 글자로 남아도 앞 명사를 가린다", () => {
    const sentence = "가방 하나를 챙겼다";
    const target = { start: 3, end: 3, kind: "복수 표지 추가" };
    const [focus] = drillRanges(sentence, segments(sentence), target, "blank");
    expect(sentence.slice(focus.start, focus.end)).toBe("가방");
  });
  it("연결부는 앞 구간의 마지막 어절과 뒤 구간의 첫 어절을 원래 순서로 연결한다", () => {
    const ranges = drillRanges(text, parts, focus, "bridge");
    expect(ranges.map((p) => text.slice(p.start, p.end))).toEqual([
      "보고 낱말을",
      "낱말을 골라 ",
    ]);
  });
  it("역방향은 문구를 뒤집지 않고 뒤에서 한 구간씩 늘린다", () => {
    const ranges = drillRanges(text, parts, focus, "reverse");
    expect(ranges.map((p) => text.slice(p.start, p.end))).toEqual([
      "끝까지 읽기",
      "낱말을 골라 끝까지 읽기",
    ]);
  });
  it("하나뿐인 구간은 연결을 건너뛰고 범위를 벗어난 위치는 추측하지 않는다", () => {
    const short = segments("그림을 보고");
    expect(
      drillRanges("그림을 보고", short, { start: 2, end: 3 }, "bridge"),
    ).toHaveLength(1);
    expect(drillRanges(text, parts, { start: 4, end: 3 }, "blank")).toEqual([]);
    expect(
      drillRanges(text, parts, { start: 0, end: text.length + 1 }, "blank"),
    ).toEqual([]);
  });
  it("404절의 시작·끝·경계에서 비어 있는 연습 또는 잘못된 인덱스가 없다", () => {
    const book: Verse[] = JSON.parse(
      readFileSync("data/verified/revelation.krv.json", "utf8"),
    );
    expect(book).toHaveLength(404);
    for (const { id, text } of book) {
      const chunks = segments(text, id);
      for (const pos of [0, chunks[0].end, text.length]) {
        for (const mode of ["blank", "bridge", "reverse"] as const) {
          const ranges = drillRanges(
            text,
            chunks,
            { start: pos, end: pos },
            mode,
          );
          if (
            !ranges.length ||
            ranges.some(
              (p) =>
                p.start < 0 ||
                p.end > text.length ||
                !text.slice(p.start, p.end).trim(),
            )
          )
            throw Error(id + " " + mode);
        }
      }
    }
  });
});

it("집중 훈련을 열 때 답을 노출하지 않고 잘못된 위치는 채점을 막는다", () => {
  const html = (end: number) =>
    renderToStaticMarkup(
      createElement(WeakDrill, {
        verse: { id: "example", text: "그림을 보고 낱말을 골라" },
        target: {
          start: 7,
          end,
          kind: "기타",
          reason: "취약 표현",
          technique: "blank",
        },
        onBack: () => {},
        save: () => {},
        state: empty(),
      }),
    );
  const start = html(10);
  expect(start).not.toContain("낱말");
  expect(start).toContain("그림을 보고 <mark>□□□</mark> 골라");
  expect(start).toContain("부분 암송 답안");
  const stale = html(900);
  expect(stale).toContain('role="alert"');
  expect(stale).not.toContain("<textarea");
  expect(stale).not.toContain("낱말");
});
