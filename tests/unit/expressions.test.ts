import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { expressions, CLASS_VERSION } from "../../src/engine/expressions";
type Passage = {
  id: string;
  checksum: string;
  verificationStatus: string;
  text: string;
};
const book: Passage[] = JSON.parse(
  readFileSync("data/verified/revelation.krv.json", "utf8"),
);
const find = (id: string) => book.find((v) => v.id === id)!;
describe("보고서 표현 위치", () => {
  it("첫 절에서 조사와 명칭 및 복수 표지와 인접 조사를 각각 분리한다", () => {
    const first = expressions(find("1:1"));
    expect(first).toEqual(
      expect.arrayContaining([
        { kind: "명칭", start: 0, end: 2 },
        { kind: "조사", start: 7, end: 8 },
        { kind: "복수 표지", start: 43, end: 44 },
        { kind: "조사", start: 44, end: 46 },
        { kind: "복수 표지 추가", start: 57, end: 57 },
        { kind: "어미", start: 50, end: 52 },
      ]),
    );
  });
  it("명사와 동사의 일부를 복수 표지로 세지 않는다", () => {
    for (const [id, offset] of [
      ["2:18", 52],
      ["1:10", 42],
      ["13:14", 79],
    ] as const) {
      const v = find(id);
      expect(v.text[offset]).toBe("들");
      expect(
        expressions(v).some(
          (s) => s.kind === "복수 표지" && s.start === offset,
        ),
      ).toBe(false);
    }
  });
  it("동형 표현도 용례가 다르면 같은 수 표현으로 포함하지 않는다", () => {
    const at = (id: string, i: number) =>
      expressions(find(id)).find((s) => s.start === i)?.kind;
    expect(at("12:1", 20)).toBe("수 표현");
    expect(at("19:2", 29)).not.toBe("수 표현");
    expect(at("3:7", 64)).not.toBe("수량");
  });
  it("본문 판정 및 체크섬이 맞지 않거나 존재하지 않는 경우 추측하지 않는다", () => {
    const v = book[0];
    expect(expressions({ ...v, checksum: "0".repeat(64) })).toEqual([]);
    expect(expressions({ ...v, verificationStatus: "UNVERIFIED" })).toEqual([]);
    expect(expressions({ id: "1:1", text: "아이들의 하루" })).toEqual([]);
    expect(expressions({ ...v, id: "99:1" })).toEqual([]);
  });
  it("모든 위치는 승인 원문 안에서 겹치지 않으며 결합하면 원문이 된다", () => {
    expect(book).toHaveLength(404);
    expect(CLASS_VERSION).toBeGreaterThan(0);
    const chapters = new Set<string>();
    const kinds = new Set<string>();
    for (const v of book) {
      expect(createHash("sha256").update(v.text).digest("hex")).toBe(
        v.checksum,
      );
      let pos = 0,
        rebuilt = "";
      const spans = expressions(v);
      expect(spans.length).toBeGreaterThan(0);
      for (const s of spans) {
        chapters.add(v.id.split(":")[0]);
        kinds.add(s.kind);
        expect(s.start).toBeGreaterThanOrEqual(pos);
        expect(s.end).toBeLessThanOrEqual(v.text.length);
        if (s.kind === "복수 표지 추가") expect(s.end).toBe(s.start);
        else expect(s.end).toBeGreaterThan(s.start);
        if (s.kind === "복수 표지")
          expect(v.text.slice(s.start, s.end)).toBe("들");
        rebuilt += v.text.slice(pos, s.start) + v.text.slice(s.start, s.end);
        pos = s.end;
      }
      expect(rebuilt + v.text.slice(pos)).toBe(v.text);
    }
    expect(chapters.size).toBe(22);
    expect([...kinds]).toEqual(
      expect.arrayContaining([
        "조사",
        "어미",
        "복수 표지",
        "수 표현",
        "접속 표현",
        "수량",
        "명칭",
        "복수 표지 추가",
      ]),
    );
  });
});
