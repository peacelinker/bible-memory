import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { focusParts } from "../../src/engine/focus";
import type { Verse } from "../../src/engine";

it("두 집중 모드의 모든 빈칸을 공개하면 404절 원문이 그대로 복원된다", () => {
  const verses: Verse[] = JSON.parse(
    readFileSync("data/verified/revelation.krv.json", "utf8"),
  );
  expect(verses).toHaveLength(404);
  for (const verse of verses) {
    for (const mode of [2, 3] as const) {
      const parts = focusParts(verse.text, mode);
      expect(
        parts.some((p) => p.blank && p.text.length),
        verse.id,
      ).toBe(true);
      expect(parts.map((p) => p.text).join(""), verse.id).toBe(verse.text);
    }
  }
});
it("어절마다 일치하는 부분만 가리고 문장 부호와 명사는 보존한다", () => {
  const mask = (text: string, mode: 2 | 3) =>
    focusParts(text, mode)
      .map((p) => (p.blank ? "_" : p.text))
      .join("");
  expect(mask("언니에게  공을, 나에게서!", 2)).toBe("언니_  공_, 나_!");
  expect(mask("거문고 소리를 듣고, 들어가", 3)).toBe(
    "거문고 소리를 듣_, 들어가",
  );
  expect(mask("듣는 아이가 들어가", 2)).toBe("듣는 아이_ 들어가");
});
