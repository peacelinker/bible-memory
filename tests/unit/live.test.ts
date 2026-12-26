import { it, expect } from "vitest";
import { liveErrors } from "../../src/engine/grade";
it("입력 전 뒷부분, 공백, 조합형 한글은 실시간 오답에서 제외한다", () => {
  expect(liveErrors("가 나다라", " 가 나  ")).toEqual([]);
  expect(liveErrors("가 나다라", "가 X다")).toMatchObject([
    { type: "replace", actualIndex: 2 },
  ]);
  expect(liveErrors("가 나다라", "가X나다")).toMatchObject([
    { type: "insert", actualIndex: 1 },
  ]);
  expect(liveErrors("가 나다라", "가다라")).toMatchObject([
    { type: "delete", actualIndex: 1 },
  ]);
});
