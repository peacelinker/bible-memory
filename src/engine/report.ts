import type { Verse } from "./grade";
import type { State } from "../lib/state";
import {
  CLASS_VERSION,
  expressions,
  type Kind,
  type Span,
} from "./expressions";
import { assess, intersects, type Issue } from "./assess";
import type { Filters, Item, Rate, Report } from "./report-types";
import { seoulDate } from "./plan";
import type { Trial } from "./trial";
import verification from "../../data/verification-report.json";

const DAY = 86400000;
const minimum = { opportunities: 10, days: 2, verses: 2 };
const kinds: Kind[] = [
  "조사",
  "어미",
  "복수 표지",
  "복수 표지 추가",
  "수 표현",
  "접속 표현",
  "수량",
  "명칭",
  "구간 누락",
  "기타",
  "판단 보류",
];
const independent = (e: Trial) =>
  e.source === "test" && !e.hint && !e.live && !e.voice;
function method(e: Trial) {
  if (independent(e)) return "전체 테스트";
  const labels = {
    test: "테스트",
    self: "자기평가",
    guided: "전체 연습",
    drill: "약점 부분",
    chunk: "청킹 부분",
  };
  return [
    labels[e.source],
    e.live && "실시간 체크",
    e.voice && "음성",
    e.hint && "힌트",
  ]
    .filter(Boolean)
    .join(" · ");
}
function counter() {
  return {
    n: 0,
    errors: 0,
    days: new Set<string>(),
    missed: new Set<string>(),
    verses: new Set<string>(),
  };
}
const tally = () => new Map(kinds.map((k) => [k, counter()]));
type Table = ReturnType<typeof tally>;
function rate(kind: Kind, c: ReturnType<typeof counter>): Rate {
  const sufficient =
    c.n >= minimum.opportunities && c.days.size >= minimum.days;
  return {
    kind,
    opportunities: c.n,
    errors: c.errors,
    days: c.missed.size,
    verses: c.verses.size,
    evaluatedDays: c.days.size,
    rate: c.n ? (100 * c.errors) / c.n : null,
    sufficient,
    weak:
      sufficient &&
      c.verses.size >= minimum.verses &&
      c.missed.size >= minimum.days,
    change: null,
  };
}
type Row = ReturnType<typeof assess> & { e: Trial; date: string; verse: Verse };
function count(table: Table, row: Row) {
  for (const s of row.assessed) {
    const c = table.get(s.kind)!;
    c.n++;
    c.days.add(row.date);
  }
  for (const i of row.issues) {
    const c = table.get(i.kind)!;
    c.errors++;
    c.verses.add(row.verse.id);
    c.missed.add(row.date);
  }
}
function itemFor(key: string, verse: Verse, i: Issue): Item {
  return {
    ...i,
    key,
    verse,
    expected: verse.text.slice(i.start, i.end),
    status: "연습 필요",
    technique: "blank",
    count: 0,
    last: 0,
    repeat: false,
    recurrent: false,
    days: 0,
    reason: "",
    history: [],
  };
}
function recommend(item: Item) {
  const rank =
    item.status === "재발"
      ? "교정 후 다시 틀렸어요. "
      : item.repeat
        ? item.days + "일 동안 반복했어요. "
        : "";
  const tail = item.start >= item.verse.text.length * 0.6;
  const bridge = item.kind === "구간 누락";
  item.technique =
    tail && item.repeat && item.operation === "누락"
      ? "reverse"
      : bridge
        ? "bridge"
        : "blank";
  const tip = {
    blank: "빈칸을 채워 보세요.",
    bridge: "앞뒤 구간을 이어 보세요.",
    reverse: "끝 구간부터 연결해 보세요.",
  };
  const context = item.kind === "판단 보류" ? "위치 확인 필요 · " : "";
  item.reason =
    context + rank + "오답 " + item.count + "회 · " + tip[item.technique];
}
function priorItems(
  s: State,
  verses: Map<string, Verse>,
  inScope: (id: string) => boolean,
  lookup: (v: Verse) => Span[],
) {
  const a = s.settings.analysis;
  const old: Item[] = [];
  let excluded = 0;
  const prior =
    a?.prior ??
    s.errors.map((x, i): [number, number, number] => [i, x.count, x.at]);
  const trialIds = new Set(a?.events.map((e) => e.id));
  const passed = new Set(
    s.attempts
      .filter((t) => t.pass && !t.hint && trialIds.has(t.id))
      .map((t) => t.verseId),
  );
  for (const [index, count, last] of prior) {
    const x = s.errors[index];
    if (!x || x.resolved || passed.has(x.verseId) || !inScope(x.verseId))
      continue;
    const verse = verses.get(x.verseId),
      start = x.expectedIndex,
      end = start + x.expected.length;
    if (
      !verse ||
      end > verse.text.length ||
      verse.text.slice(start, end) !== x.expected ||
      (x.type === "insert") !== !x.expected
    ) {
      excluded++;
      continue;
    }
    const operation =
      x.type === "delete" ? "누락" : x.type === "insert" ? "추가" : "바꿔 씀";
    const kind =
      lookup(verse).find(
        (p) =>
          p.start === start &&
          p.end === end &&
          (start !== end || x.actual === "들"),
      )?.kind ?? "판단 보류";
    const item = itemFor("old-" + index, verse, {
      kind,
      start,
      end,
      actual: x.actual,
      operation,
    });
    Object.assign(item, {
      count,
      last,
      status: "이전 누적 기록",
      reason:
        "누적 " + count + "회 · " + seoulDate(last) + "에 마지막으로 틀렸어요.",
    });
    old.push(item);
  }
  return {
    old: old.sort((a, b) => b.last - a.last || b.count - a.count),
    excluded,
  };
}
function track(rows: Row[]) {
  const entries = new Map<
    string,
    { item: Item; range: Span; days: Set<string>; corrected: string }
  >();
  const pairs = new Map<string, Report["confusions"][number]>();
  const operations = new Map(["누락", "추가", "바꿔 씀"].map((n) => [n, 0]));
  const byVerse = new Map<string, Set<string>>();
  for (const { e, verse, date, issues, assessed, blocked } of rows) {
    const keys = byVerse.get(verse.id) ?? new Set<string>();
    byVerse.set(verse.id, keys);
    const errors = new Map<string, Issue>();
    for (const i of issues) {
      const range =
        assessed.find(
          (s) => s.kind === i.kind && s.start <= i.start && s.end >= i.end,
        ) ?? i;
      const key = [verse.id, i.kind, range.start, range.end].join("-");
      keys.add(key);
      errors.set(key, i);
      if (!entries.has(key))
        entries.set(key, {
          item: itemFor(key, verse, i),
          range,
          days: new Set(),
          corrected: "",
        });
      operations.set(i.operation, operations.get(i.operation)! + 1);
      const expected = verse.text.slice(i.start, i.end);
      if (i.operation === "누락" || i.actual) {
        const id = JSON.stringify([expected, i.actual, i.operation]);
        const pair = pairs.get(id) ?? {
          expected,
          actual: i.actual,
          operation: i.operation,
          count: 0,
          keys: [] as string[],
        };
        pair.count++;
        if (!pair.keys.includes(key)) pair.keys.push(key);
        pairs.set(id, pair);
      }
    }
    for (const key of keys) {
      const entry = entries.get(key)!;
      const { item, range } = entry;
      const error = errors.get(key);
      if (
        !error &&
        (e.from > range.start ||
          e.to < range.end ||
          blocked.some((b) => intersects(b, range)) ||
          issues.some((i) => intersects(i, range)) ||
          e.uncertain.some((p) => p >= range.start && p <= range.end) ||
          (range.kind !== "구간 누락" &&
            range.kind !== "기타" &&
            range.kind !== "판단 보류" &&
            !assessed.some(
              (s) =>
                s.start === range.start &&
                s.end === range.end &&
                s.kind === range.kind,
            )))
      )
        continue;
      if (error) {
        const again = !!entry.corrected && independent(e);
        if (again) item.recurrent = true;
        if (independent(e)) {
          entry.corrected = "";
          item.status = again || item.status === "재발" ? "재발" : "연습 필요";
        }
        entry.days.add(date);
        item.count++;
        item.days = entry.days.size;
        item.repeat = item.days >= 2;
        Object.assign(item, error, {
          expected: verse.text.slice(error.start, error.end),
          last: e.at,
        });
      } else if (independent(e)) {
        if (!entry.corrected) entry.corrected = date;
        item.status = date > entry.corrected ? "지연 확인" : "재확인 전";
      }
      item.history.unshift({
        at: e.at,
        pass: !error,
        hint: e.hint,
        mode: e.mode,
        source: method(e),
        actual: error?.actual ?? "",
        operation: error?.operation ?? "",
      });
      if (item.history.length > 10) item.history.pop();
    }
  }
  const items = Array.from(entries.values(), (v) => v.item);
  items.forEach(recommend);
  const rank = (i: Item) => (i.status === "재발" ? 3 : i.repeat ? 2 : 1);
  items.sort(
    (a, b) => rank(b) - rank(a) || b.last - a.last || b.count - a.count,
  );
  return {
    items,
    operations: Array.from(operations, ([name, count]) => ({ name, count })),
    confusions: Array.from(pairs.values()).sort((a, b) => b.count - a.count),
  };
}
export function buildReport(
  s: State,
  book: Verse[],
  f: Filters,
  now = Date.now(),
  lookup: (v: Verse) => Span[] = expressions,
): Report {
  const verses = new Map(book.map((v) => [v.id, v]));
  const inScope = (id: string) =>
    !f.chapter || Number(id.split(":")[0]) === f.chapter;
  const today = seoulDate(now),
    sinceDate = f.days ? seoulDate(now - (f.days - 1) * DAY) : "",
    previous = f.days ? seoulDate(now - (2 * f.days - 1) * DAY) : "";
  const { old: legacy, excluded: stale } = priorItems(
    s,
    verses,
    inScope,
    lookup,
  );
  const events = s.settings.analysis?.events ?? [];
  let excluded = stale,
    since: number | null = null;
  const sources = new Map<string, number>(),
    current = tally(),
    before = tally(),
    monthly = new Map<string, Table>(),
    rows: Row[] = [];
  const cache = new Map<string, Span[]>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    const verse = verses.get(e.verseId);
    if (!inScope(e.verseId) || e.at > now) continue;
    const date = seoulDate(e.at);
    if (
      !verse ||
      e.version !== CLASS_VERSION ||
      e.body !== verification.sha256 ||
      e.to > verse.text.length ||
      (["guided", "test"].includes(e.source) &&
        (e.from !== 0 || e.to !== verse.text.length))
    ) {
      if (date >= sinceDate) excluded++;
      continue;
    }
    if (e.source !== "self") since = since ?? e.at;
    if (date < previous) continue;
    if (date >= sinceDate)
      sources.set(method(e), (sources.get(method(e)) ?? 0) + 1);
    if (
      e.source === "self" ||
      (f.mode !== "all" && independent(e) !== (f.mode === "test"))
    )
      continue;
    if (!cache.has(verse.id)) cache.set(verse.id, lookup(verse));
    const row = {
      e,
      verse,
      date,
      ...assess(verse.text, e, cache.get(verse.id)!),
    };
    if (date < sinceDate) {
      count(before, row);
      continue;
    }
    if (e.uncertain.length) excluded++;
    count(current, row);
    rows.push(row);
    if (!f.days) {
      const month = date.slice(0, 7),
        table = monthly.get(month) ?? tally();
      count(table, row);
      monthly.set(month, table);
    }
  }
  const rates = kinds
    .map((k) => {
      const r = rate(k, current.get(k)!),
        prior = rate(k, before.get(k)!);
      if (
        f.days &&
        r.sufficient &&
        prior.sufficient &&
        r.rate !== null &&
        prior.rate !== null
      )
        r.change = r.rate - prior.rate;
      return r;
    })
    .sort(
      (a, b) =>
        Number(b.weak) - Number(a.weak) || (b.rate ?? -1) - (a.rate ?? -1),
    );
  const months = Array.from(monthly, ([month, t]) => {
    let opportunities = 0,
      errors = 0;
    for (const c of t.values())
      if (c.n) {
        opportunities += c.n;
        errors += c.errors;
      }
    return {
      month,
      opportunities,
      errors,
      rate: opportunities ? (errors * 100) / opportunities : null,
    };
  });
  const summary = track(rows),
    items = summary.items;
  const targets = items.filter(
    (i) => i.status === "재발" || i.status === "연습 필요",
  );
  const recommendations: Item[] = [];
  for (const i of [...targets, ...legacy]) {
    if (i.kind === "판단 보류" && i.status !== "이전 누적 기록") continue;
    if (
      recommendations.some(
        (r) => r.verse.id === i.verse.id && r.start === i.start,
      )
    )
      continue;
    recommendations.push(i);
    if (recommendations.length === 3) break;
  }
  return {
    today,
    since,
    ...summary,
    legacy,
    excluded,
    attempts: rows.length,
    rates,
    months,
    recommendations,
    repeated: items.filter((i) => i.repeat).length,
    recurrent: items.filter((i) => i.recurrent).length,
    weak: rates.filter((r) => r.weak).length,
    due: new Set(
      [...items, ...legacy]
        .filter((i) => s.progress[i.verse.id]?.due <= now)
        .map((i) => i.verse.id),
    ).size,
    sources: Array.from(sources, ([name, count]) => ({ name, count })),
  };
}
