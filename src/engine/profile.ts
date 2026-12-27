import rows from "../../data/learning/profiles.json" with { type: "json" };
export type Span = [number, number, string];
export type Profile = Omit<(typeof rows)[number], "focus"> & { focus: Span[] };
export const levels = ["standard", "fine", "wide"] as const;
export type Level = (typeof levels)[number];
export const kinds = [
  "조사",
  "복수",
  "어미",
  "접속",
  "수량",
  "명칭",
  "핵심",
  "대명사",
];
export const modes = [
  ...kinds,
  "연결부",
  "나의 오답",
  "첫 단어",
  "25%",
  "50%",
  "75%",
];
export const strategies: Record<string, string> = {
  A: "한 호흡으로 끝까지 말하세요",
  B: "수식하는 말 뒤에 오는 대상을 짚으세요",
  C: "사건이 일어난 순서대로 연결하세요",
  D: "누가 무엇을 하는지 짚어 보세요",
  E: "말하는 이와 그 말을 구분하세요",
  F: "수량을 대상과 함께 외우세요",
  G: "나열 순서와 사이의 조사를 기억하세요",
  H: "반복할 때 바뀌는 말을 비교하세요",
  J: "짧은 절부터 묶어 길게 연결하세요",
  K: "앞 절의 마지막과 이어 읽으세요",
};
const index = new Map(rows.map((p) => [p.id, p as Profile]));
export function profile(id: string) {
  const p = index.get(id);
  if (!p) throw Error(id + " 프로필 누락");
  return p;
}
export function words(text: string): Span[] {
  return [...text.matchAll(/\S+/gu)].map((m) => [
    m.index,
    m.index + m[0].length,
    "어절",
  ]);
}
export function blanks(
  text: string,
  p: Profile,
  mode: string,
  from = 0,
  to = text.length,
  mistakes: number[] = [],
  level: Level = "standard",
): Span[] {
  const inRange = ([a, b]: Span) => a >= from && b <= to;
  const list = words(text).filter(inRange);
  if (mode === "나의 오답")
    return list.filter(([a, b]) => mistakes.some((i) => i >= a && i < b));
  if (mode === "연결부")
    return list.filter(([a, b]) =>
      p[level].some((i) => a === i || b + 1 === i),
    );
  if (mode === "첫 단어") return list.slice(0, 1);
  if (!mode.endsWith("%"))
    return p.focus.filter((s) => s[2] === mode && inRange(s));
  const sorted = list.slice().sort(([a, b], [c, d]) => {
    const weight = (x: number, y: number) =>
      Number(mistakes.some((i) => i >= x && i < y)) * 4 +
      Number(
        p.focus.some(
          ([i, , k]) => i >= x && i < y && ["명칭", "핵심", "수량"].includes(k),
        ),
      ) *
        2 +
      ((x * 0.618) % 1);
    return weight(c, d) - weight(a, b);
  });
  let remaining =
    (list.reduce((s, [a, b]) => s + b - a, 0) * parseInt(mode)) / 100;
  const chosen: Span[] = [];
  for (const item of sorted) {
    const n = item[1] - item[0];
    if (chosen.length && n >= remaining * 2) continue;
    chosen.push(item);
    remaining -= n;
  }
  return chosen.sort((a, b) => a[0] - b[0]);
}
export function restore(text: string, spans: Span[]) {
  let i = 0,
    out = "";
  for (const [a, b] of spans) {
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a < i ||
      a >= b ||
      b > text.length ||
      /\s/u.test(text.slice(a, b))
    )
      throw Error("표현 위치 오류");
    out += text.slice(i, a) + text.slice(a, b);
    i = b;
  }
  return out + text.slice(i);
}
type Verse = {
  id: string;
  text: string;
  verificationStatus: string;
  checksum: string;
  translation: string;
  sourceVersion: string;
};
export function validateProfile(v: Verse, p: Profile, book: Verse[]) {
  const t = v.text;
  if (
    v.verificationStatus !== "VERIFIED" ||
    v.sourceVersion !== "HAN 1961" ||
    v.translation !== "KRV" ||
    p.id !== v.id ||
    p.checksum !== v.checksum ||
    /[\uD800-\uDFFF]/.test(t)
  )
    throw Error("기준 오류");
  if (
    !Object.hasOwn(strategies, p.type) ||
    p.roles.length !== p.standard.length + 1 ||
    !p.roles.every(Boolean)
  )
    throw Error("구조 오류");
  for (const level of levels) {
    let start = 0,
      full = "";
    for (const end of [...p[level], t.length]) {
      if (
        !Number.isInteger(end) ||
        end <= start ||
        end > t.length ||
        (end < t.length && (t[end - 1] !== " " || t[end] === " "))
      )
        throw Error("경계 오류");
      full += t.slice(start, end);
      start = end;
    }
    if (full !== t) throw Error("재결합 실패");
  }
  if (
    p.standard.some((x) => !p.fine.includes(x)) ||
    p.wide.some((x) => !p.standard.includes(x))
  )
    throw Error("중첩 오류");
  if (
    !p.focus.length ||
    p.focus.some((s) => !kinds.includes(s[2])) ||
    restore(t, p.focus) !== t
  )
    throw Error("강조 오류");
  for (const mode of modes)
    if (restore(t, blanks(t, p, mode)) !== t) throw Error("빈칸 오류");
  if (p.other || p.match.length) {
    const other = book.find((x) => x.id === p.other);
    const [a, b, k] = p.match;
    if (
      !other ||
      other.verificationStatus !== "VERIFIED" ||
      other.text === t ||
      p.match.length !== 3 ||
      !p.match.every((x) => Number.isInteger(x) && x >= 0) ||
      k < 3
    )
      throw Error("비교 대상 오류");
    const run = (s: string, i: number) => {
      const w = words(s);
      if (!w[i + k - 1]) throw Error("비교 범위 오류");
      return s.slice(w[i][0], w[i + k - 1][1]);
    };
    if (run(t, a) !== run(other.text, b) || run(t, a).length < 10)
      throw Error("공통어 오류");
  }
}
