import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import {
  file,
  hash,
  read,
  validate,
  counts,
  report,
  type Verse,
} from "./scripture.ts";
import {
  profile,
  levels,
  validateProfile,
  blanks,
  restore,
  modes,
  strategies,
  words,
  kinds,
} from "../src/engine/profile.ts";
import { segments } from "../src/engine/segments.ts";
import { initials } from "../src/engine/practice.ts";
import rows from "../data/learning/profiles.json" with { type: "json" };

const book: Verse[] = read(file);
const sha = hash(readFileSync(file));
const failures = validate(book);
if (
  read("data/manifest.json").sha256 !== sha ||
  !isDeepStrictEqual(
    report(book, sha),
    read("data/verification-report.json"),
  ) ||
  read("data/conflicts.json").length
)
  failures.push("본문 보고서 불일치");
if (rows.length !== 404 || new Set(rows.map((x) => x.id)).size !== 404)
  failures.push("프로필 수 또는 중복 오류");
const layout = readFileSync("scripts/structure.txt", "utf8")
  .trim()
  .split(/\r?\n/);
const details = [];
for (const [index, v] of book.entries()) {
  try {
    const p = profile(v.id);
    if (rows[index]?.id !== v.id) throw Error("순서 오류");
    validateProfile(v, p, book);
    const code = layout[v.chapter - 1].split(" ")[v.verse - 1];
    let at = 0;
    const tokens = words(v.text);
    if (
      code[0] !== p.type ||
      !isDeepStrictEqual(
        [...code.slice(1)].map((n) => tokens[(at += parseInt(n, 36))][0]),
        p.standard,
      )
    )
      throw Error("설계 불일치");
    const cue = initials(v.text);
    if (
      cue.length !== v.text.length ||
      Array.from(v.text).some(
        (s, i) =>
          cue[i] !==
          (/[가-힣]/.test(s)
            ? Array.from("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ")[
                Math.floor((s.charCodeAt(0) - 44032) / 588)
              ]
            : s),
      )
    )
      throw Error("초성 오류");
    const flags = new Set<string>();
    const ranges = Object.fromEntries(
      levels.map((level) => {
        const parts = segments(v.text, v.id, p[level]);
        if (parts.map((s) => s.text).join("") !== v.text)
          throw Error(level + " 복원 실패");
        return [
          level,
          parts.map(({ start, end, text }, i) => {
            const length = text.trim().length;
            if (length < 5 || (length > 26 && level !== "wide"))
              flags.add(
                { standard: "표준", fine: "세밀", wide: "확장" }[level] +
                  " 길이 " +
                  (i + 1),
              );
            if (
              end < v.text.length &&
              /(의|하는|있는|같은|가진|되는|된|모든|큰|많은|여러|다른|입은|앉은|나오는|받은|던|않은|어린|위한|오는|하신|같이|말한|붙는|주신|오실|속한|놓인|(?:^| )(?:한|두|세|그|이|네|내))\s+$/.test(
                text,
              )
            )
              flags.add(
                { standard: "표준", fine: "세밀", wide: "확장" }[level] +
                  " 수식 관계 " +
                  (i + 1),
              );
            for (const mode of modes) {
              const spans = blanks(v.text, p, mode, start, end, [start], level);
              if (
                spans.some(([a, b]) => a < start || b > end) ||
                restore(v.text, spans) !== v.text
              )
                throw Error(level + " 구간 빈칸 " + mode);
            }
            const role = p.roles[p.standard.filter((x) => x <= start).length];
            return [
              start,
              end,
              level === "wide"
                ? "인접 단위 결합"
                : level === "fine" &&
                    !p.standard.includes(end) &&
                    end < v.text.length
                  ? "내부 구문 경계"
                  : role,
            ];
          }),
        ];
      }),
    );
    const focus = p.focus;
    const links = book
      .slice(Math.max(0, index - 1), index + 2)
      .map((x) => x.id)
      .filter((x) => x !== v.id);
    details.push({
      id: v.id,
      type: p.type,
      chars: v.text.length,
      difficulty: Math.min(
        5,
        1 + Math.floor(v.text.length / 30) + Number(p.standard.length >= 5),
      ),
      ranges,
      focus,
      points: segments(v.text, v.id).map(({ start, end, text }, j) => {
        const ws = words(text);
        const cues = focus.filter(
          ([a, b, k]) =>
            a >= start &&
            b <= end &&
            ["복수", "접속", "수량", "명칭"].includes(k),
        );
        return {
          role: p.roles[j],
          first: [start, start + ws[0][1]],
          last: [start + ws.at(-1)![0], start + ws.at(-1)![1]],
          cues,
        };
      }),
      levels: levels.map((level) => p[level].length + 1),
      route: [
        p.standard.length ? "구간 읽기" : "한 호흡 읽기",
        ...new Set(focus.map((x) => x[2])),
        "초성",
        ...(p.standard.length ? ["순방향", "역방향", "연결부"] : []),
        ...(p.other ? ["교차 시험"] : []),
        "전체 시험",
      ],
      skipped: [
        ...(!p.other ? ["공통 구간 기준 미달 · 단독 연습"] : []),
        ...(!p.standard.length ? ["한 구간 · 바로 전체 시험"] : []),
      ],
      links,
      other: p.other,
      match: p.match,
      strategy: strategies[p.type],
      flags: [...flags],
      rejoined: true,
      cloze: true,
      initials: true,
      review: "검수 대기",
      approved: false,
    });
  } catch (e) {
    failures.push(v.id + " " + String(e));
  }
}
const result = {
  sha256: sha,
  total: 404,
  analyzed: details.length,
  generated: rows.length,
  passed: details.length,
  reviewed: 0,
  pending: 404,
  approved: 0,
  failures,
  errors: failures.reduce<Record<string, number>>((acc, s) => {
    const reason = s.replace(/^\d+:\d+ /, "");
    acc[reason] = (acc[reason] ?? 0) + 1;
    return acc;
  }, {}),
  priority: details.filter((x) => x.flags.length).length,
  similar: details.filter((x) => x.other).length,
  expressions: Object.fromEntries(
    kinds.map((k) => [
      k,
      rows.reduce((s, x) => s + x.focus.filter((f) => f[2] === k).length, 0),
    ]),
  ),
};
console.log(JSON.stringify(result));
if (failures.length) throw Error("청킹 검증 실패");
const digest = hash(readFileSync("data/learning/profiles.json"));
if (
  process.argv.includes("--release") &&
  process.env.APPROVED_CHUNKING_SHA256 !== digest
)
  throw Error("청킹 검수 승인값 미설정 또는 불일치");
const lines = [
  "# 요한계시록 404절 청킹 검토",
  "",
  "표준 경계는 절별 설계 초안이다. 아래 검토와 승인은 사람의 검수 기준이다. 문법 표시는 Kiwi 후보이며 위치는 UTF-16 시작 포함, 끝 제외로 읽는다.",
  "",
  "|장|전체|분석|생성|원문 재결합|품질 검토|승인|",
  "|---|---:|---:|---:|---:|---:|---:|",
  ...counts.map((n, i) => "|" + [i + 1, n, n, n, n, 0, 0].join("|") + "|"),
  "|합계|404|404|404|404|0|0|",
  "",
  "초급 / 중급 / 고급 순으로 구간 수를 표시한다. 위치, 이유, 집중 표현과 비교 범위는 [절별 JSON](../data/reports/chunking-quality-review.json)에 있다. 비교 후보가 없으면 단독 암송을 권한다. 한 구간은 연결 연습을 생략한다.",
  "",
  "|장절|유형|구간 수|표준 경계|기억 전략|비교|우선 확인|",
  "|---|---|---|---|---|---|---|",
  ...details.map(
    (d) =>
      "|" +
      [
        d.id,
        d.type,
        ["fine", "standard", "wide"].map((k) => d.ranges[k].length).join("/"),
        profile(d.id).standard.join(", "),
        d.strategy,
        d.other || "—",
        d.flags.join(", "),
      ].join("|") +
      "|",
  ),
];
const outputs = {
  "data/reports/chunking-verification.json": JSON.stringify(result, null, 2),
  "data/reports/chunking-quality-review.json":
    "[\n" + details.map((x) => JSON.stringify(x)).join(",\n") + "\n]",
  "docs/CHUNKING_404_REPORT.md": lines.join("\n"),
};
if (process.argv.includes("--write"))
  mkdirSync("data/reports", { recursive: true });
for (const [name, body] of Object.entries(outputs)) {
  if (process.argv.includes("--write")) writeFileSync(name, body + "\n");
  else if (readFileSync(name, "utf8").replaceAll("\r\n", "\n") !== body + "\n")
    throw Error(name + " 보고서 불일치");
}
