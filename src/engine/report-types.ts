import type { Verse } from "./grade";
import type { Kind } from "./expressions";

export type Filters = {
  days: 7 | 30 | 90 | 0; // 0 all
  chapter: number; // 0 all
  mode: "test" | "practice" | "all"; // default test only unaided typed full
};
export type Item = {
  key: string;
  verse: Verse;
  start: number;
  end: number; // exclusive, zero length = insertion
  kind: Kind;
  technique: "blank" | "bridge" | "reverse";
  reason: string;
  expected: string;
  actual: string; // latest known short fragment, "" for omission or not retained, check operation
  operation: "누락" | "추가" | "바꿔 씀";
  count: number;
  days: number;
  last: number; // ms
  status: "연습 필요" | "재발" | "재확인 전" | "지연 확인" | "이전 누적 기록";
  repeat: boolean;
  recurrent: boolean; // recurrent ever recurred in selected window
  history: {
    at: number;
    pass: boolean;
    hint: boolean;
    mode: string;
    source: string;
    actual: string;
    operation: string;
  }[];
};
export type Rate = {
  kind: Kind;
  errors: number;
  opportunities: number;
  days: number; // distinct error days
  evaluatedDays: number;
  verses: number; // verses with errors
  rate: number | null; // 0..100, null = unavailable
  sufficient: boolean;
  weak: boolean;
  change: number | null; // pp difference
};
export type Report = {
  since: number | null; // actual earliest precise attempt in history ms
  today: string; // seoul date
  attempts: number; // selected
  repeated: number;
  recurrent: number;
  weak: number; // counts
  due: number; // due today or overdue, distinct verse
  items: Item[]; // all issues from filtered attempts
  legacy: Item[]; // legacy prior unresolved only, chapter filter only
  recommendations: Item[]; // max3
  rates: Rate[];
  operations: { name: string; count: number }[];
  confusions: {
    expected: string;
    actual: string;
    operation: string;
    count: number;
    keys: string[];
  }[];
  months: {
    month: string;
    errors: number;
    opportunities: number;
    rate: number | null;
  }[];
  excluded: number; // unmatched positions or versions
  sources: { name: string; count: number }[]; // activities by method (all in date/chapter)
};
