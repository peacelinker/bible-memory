import { expect, it } from "vitest";
import { chunks, initials, cloze, cues, similar } from "../../src/engine";
it("never loses spaces, punctuation or Unicode when chunking", () => {
  const text = "  파란 유리병을   구경하고, 작은 자전거를 탔다.\n 🚲 ";
  const parts = chunks(text, 8);
  expect(parts.join("")).toBe(text);
  expect(parts.length).toBeGreaterThan(2);
  expect(chunks("")).toEqual([]);
  expect(chunks("김".repeat(20), 5).length).toBe(4);
});
it("deterministically masks Korean words and extracts initials", () => {
  expect(initials("김밥  찻집! X")).toBe("ㄱㅂ  ㅊㅈ! X");
  expect(cloze("김밥  찻집!", 1)).toBe("□□  □□!");
  expect(cloze("김밥  찻집!", 0)).toBe("김밥  찻집!");
  expect(cloze("김밥  찻집!", 0.5, 1).match(/□/gu)).toHaveLength(2);
  expect(cues("고양이는 풍선을 좋아한다.").particles).toEqual(["는", "을"]);
  expect(cues("고양이는 풍선을 좋아한다.").endings).toContain("한다");
});
it("ranks by n-grams, longest common span, edit and actual confusions", () => {
  const data = ["작은 파란 공", "작은 분홍 공", "큰 분홍 지우개"].map(
    (text, i) => ({ id: "1:" + (i + 1), text }),
  );
  const hits = similar(data[0], data);
  expect(hits).toHaveLength(2);
  expect(hits[0].id).toBe("1:2");
  expect(hits[0].common).toContain("작은");
  expect(hits[0].prefix).toContain("작은");
  expect(hits[0].suffix).toContain("공");
  expect(hits[0].diffs).toHaveLength(2);
  expect(similar(data[0], data, { "1:3": 1 }, 1)[0].id).toBe("1:3");
});
