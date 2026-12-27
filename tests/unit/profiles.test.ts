import { it, expect } from "vitest";
import book from "../../data/verified/revelation.krv.json";
import { profile, validateProfile, blanks } from "../../src/engine/profile";
it("404절 프로필과 변조 거부", () => {
  for (const v of book) {
    const p = profile(v.id);
    validateProfile(v, p, book);
    expect(() => validateProfile(v, { ...p, standard: [1] }, book)).toThrow();
    expect(() =>
      validateProfile(
        v,
        { ...p, focus: [[0, v.text.length + 1, "조사"]] },
        book,
      ),
    ).toThrow();
    expect(() => validateProfile(v, { ...p, other: "99:1" }, book)).toThrow();
    expect(() =>
      validateProfile({ ...v, verificationStatus: "CONFLICT" }, p, book),
    ).toThrow();
    for (const ratio of ["25%", "50%", "75%"])
      expect(blanks(v.text, p, ratio).length).toBeGreaterThan(0);
  }
});
import { fresh, lessonKey, updateLesson } from "../../src/engine/coach";
import { empty, parseState } from "../../src/lib/state";
import { lessons } from "../../supabase/functions/gateway/coach";
it("구버전, 수준, 계정 분리와 서버 빈칸 기록 검사", () => {
  const k = lessonKey("1:1"),
    legacy = k.replace(/@20$/, "@1");
  const a = updateLesson(empty(), legacy, fresh(6));
  const saved = updateLesson(a, k, {
    ...fresh(6),
    drills: { 43: { wrong: 1, right: 0, unanswered: 0, pending: true } },
  });
  const b = parseState(
    JSON.parse(
      JSON.stringify(updateLesson(saved, lessonKey("1:1", 1), fresh(8))),
    ),
  );
  const data = lessons.parse(b.settings.coach);
  expect(data[k].drills?.[43].wrong).toBe(1);
  expect(data[legacy]).toEqual(a.settings.coach?.[legacy]);
  expect(data[lessonKey("1:1", 1)].drills).toBeUndefined();
  expect(empty().settings.coach).toBeUndefined();
  expect(b.attempts).toEqual([]);
  expect(b.progress).toEqual({});
  expect(() =>
    lessons.parse({
      [k]: {
        ...fresh(3),
        drills: { 43: { wrong: -1, right: 0, unanswered: 0, pending: true } },
      },
    }),
  ).toThrow();
});
import { routeFor } from "../../src/engine/route";
it("숙련도와 실제 오답, 구간 수에 근거한 경로", () => {
  const s = empty(),
    v = book[0],
    p = profile(v.id);
  expect(routeFor(s, v.id, [], fresh(6)).action).toBe("읽기");
  expect(
    routeFor(s, v.id, [p.focus.find((x) => x[2] === "복수")![0]], fresh(6))
      .action,
  ).toBe("복수");
  expect(routeFor(s, "13:9", [], fresh(1)).action).toBe("전체");
  const l = fresh(6);
  l.parts[5].weak = true;
  expect(routeFor(s, v.id, [], l).action).toBe("역방향");
});
import { modes, levels, restore, words } from "../../src/engine/profile";
import { segments } from "../../src/engine/segments";
it("404절 모든 구간에서 빈칸에 기준 정답만 넣어 복원하고 중복을 거부", () => {
  for (const v of book) {
    const p = profile(v.id);
    for (const level of levels) {
      for (const part of segments(v.text, v.id, p[level])) {
        for (const mode of modes) {
          const spans = blanks(
            v.text,
            p,
            mode,
            part.start,
            part.end,
            [part.start],
            level,
          );
          let cursor = part.start,
            result = "";
          for (const [a, b] of spans) {
            const answer = v.text.slice(a, b);
            if (!answer || a < cursor || b > part.end)
              throw Error(v.id + " " + mode);
            result += v.text.slice(cursor, a) + answer;
            cursor = b;
          }
          if (result + v.text.slice(cursor, part.end) !== part.text)
            throw Error(v.id + " " + mode);
        }
      }
    }
    expect(() =>
      restore(v.text, [
        [0, 1, "핵심"],
        [0, 2, "핵심"],
      ]),
    ).toThrow();
    const t = words(v.text)[0];
    expect(restore(v.text, [t])).toBe(v.text);
  }
});
