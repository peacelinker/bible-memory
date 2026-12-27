import { profile } from "./profile";
import type { Lesson } from "./coach";
import type { State } from "../lib/state";
import { seoulDate } from "./index";
export function routeFor(
  state: State,
  id: string,
  mistakes: number[],
  lesson: Lesson,
  now = Date.now(),
) {
  const p = profile(id),
    progress = state.progress[id];
  const { plan, attempts } = state;
  const history = attempts.filter((x) => x.verseId === id && !x.hint);
  const recent = history.slice(-5);
  const due = Object.values(state.progress).filter((x) => x.due <= now).length;
  const deadline = [...(plan.milestones ?? []), plan.end]
    .filter((x): x is string => !!x && x >= seoulDate(now))
    .sort()[0];
  const days = deadline
    ? (Date.parse(deadline) - Date.parse(seoulDate(now))) / 86400000
    : Infinity;
  const mean = recent.length
    ? recent.reduce((s, a) => s + a.seconds, 0) / recent.length
    : 0;
  const tight =
    !!plan.minutes && mean > 0 && mean * Math.max(1, due) > plan.minutes * 60;
  const short = lesson.parts.length === 1;
  const weak = lesson.parts.findLastIndex((x) => x.weak);
  const ready =
    progress?.level >= 4 ||
    (recent.length >= 2 && recent.slice(-2).every((x) => x.pass));
  const kinds = mistakes.map(
    (i) => p.focus.find(([a, b]) => a <= i && i < b)?.[2] ?? "나의 오답",
  );
  const frequent = kinds.sort(
    (a, b) =>
      kinds.filter((x) => x === b).length - kinds.filter((x) => x === a).length,
  )[0];
  const action =
    frequent ??
    (weak >= 0
      ? weak === lesson.parts.length - 1 && !short
        ? "역방향"
        : "취약"
      : short || ready
        ? "전체"
        : tight || days <= 1
          ? "핵심 집중"
          : "읽기");
  const label: Record<string, string> = {
    읽기: "단계별 완성 · 먼저 읽기",
    역방향: "취약점 집중 · 끝에서 연결",
    취약: "취약점 집중 · 구간 다시 읽기",
    전체: ready ? "지연 복습 · 전체 시험" : "짧은 성구 · 전체 시험",
    "핵심 집중": "핵심 집중 · 빈칸 연습",
  };
  return {
    action,
    description: label[action] ?? "오답 교정 · " + action + " 빈칸",
    due,
    days,
    tight,
  };
}
