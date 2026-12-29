import type { PracticeChoice } from "./guideContent";
import ChunkGuide from "./ChunkGuide";
import { useState, useMemo, useRef, useLayoutEffect } from "react";
import { Lightbulb, Mic, RotateCcw } from "lucide-react";
import { Answer } from "./Answer";
import { HiddenVerse, VerseVisibility } from "./VerseVisibility";
import { Result, speak } from "./PracticeTools";
import { record, type State } from "../lib/state";
import { grade, initials, oralText, type Grade } from "../engine";
import {
  type Lesson,
  segments,
  targetRange,
  diagnostics,
  lessonKey,
  updateLesson,
  fresh,
  locate,
} from "../engine/coach";
import "./coach.css";
import { routeFor } from "../engine/route";
import { Drill, Compare, Highlight, Bridge } from "./Drill";
import {
  profile,
  levels,
  kinds,
  strategies,
  words,
  type Level,
  type Span,
} from "../engine/profile";

const names = [
  "자유롭게 연습하기",
  "전체 성구 이해하기",
  "개별 구간 암송하기",
  "순방향 연결 암송",
  "역방향 연결 암송",
  "구간 연결 집중 훈련",
  "점진적으로 가리기",
  "전체 성구 완전 암송",
  "지연 암송 및 복습",
];
const instructions = [
  "번호를 눌러 구간을 짚어 보세요. 자유 연습은 성구 전체를 채점합니다.",
  "먼저 성구 전체를 천천히 읽어 보세요. 문장의 흐름과 각 구간이 어떻게 이어지는지 확인합니다.",
  "",
  "새로운 구간을 외운 뒤 앞에서 외웠던 구간과 연결하여 처음부터 말해 보세요.",
  "성구의 마지막 부분부터 확실하게 외우고 앞부분을 하나씩 연결합니다. 이렇게 하면 성구의 끝부분이 흐려지는 문제를 보완할 수 있습니다.",
  "앞 구간의 마지막 어절과 다음 구간의 첫 어절을 이어 말해 보세요.",
  "단서를 조금씩 줄이면서 성구 전체를 연결해 보세요.",
  "지금까지 나누어 외운 모든 구간을 처음부터 끝까지 연결해 보세요. 이제는 성구를 보지 않고 암송해야 합니다.",
  "다른 성구를 연습한 뒤 복습 시간에 다시 도전하세요.",
];
const displays = [
  "전체 구간 표시",
  "현재 학습 구간만 표시",
  "선택한 구간 가리기",
  "앞부분 가리기",
  "뒷부분 가리기",
  "모든 구간의 초성만 표시",
];
type Props = {
  book: { id: string; text: string }[];
  id: string;
  text: string;
  state: State;
  save: (s: State) => void;
  next: () => void;
  advance: () => void;
};
type Score = {
  g: Grade;
  hint: boolean;
  analysis?: ReturnType<typeof diagnostics>;
};
export default function Coach(props: Props) {
  const { id, state } = props;
  const [level, setLevel] = useState<Level>(() =>
    levels.reduce((x, y) =>
      (state.settings.coach?.[lessonKey(id, levels.indexOf(y))]?.at ?? 0) >
      (state.settings.coach?.[lessonKey(id, levels.indexOf(x))]?.at ?? 0)
        ? y
        : x,
    ),
  );
  return (
    <Session
      key={level}
      {...props}
      level={level}
      switchLevel={(l) => {
        const k = lessonKey(id, levels.indexOf(l));
        props.save(
          updateLesson(
            state,
            k,
            state.settings.coach?.[k] ?? fresh(profile(id)[l].length + 1),
          ),
        );
        setLevel(l);
      }}
    />
  );
}
function Session({
  id,
  text,
  state,
  save,
  next,
  advance,
  book,
  level,
  switchLevel,
}: Props & { level: Level; switchLevel: (l: Level) => void }) {
  const p = profile(id),
    other = book.find((x) => x.id === p.other);
  const chunks = useMemo(
    () => segments(text, id, p[level]),
    [id, text, p, level],
  );
  const key = lessonKey(id, levels.indexOf(level)),
    n = chunks.length,
    previous = state.settings.coach?.[key];
  const l = previous?.parts.length === n ? previous : fresh(n);
  const { index: i, step, parts, reverse } = l;
  const [tool, setTool] = useState(""),
    [focus, mark] = useState("끄기");
  const mistakes = [
    ...new Set([
      ...Object.entries(l.drills ?? {})
        .filter(([, d]) => d.pending)
        .map(([a]) => +a),
      ...state.errors
        .filter(
          (e) =>
            !e.resolved &&
            e.verseId === id &&
            e.type !== "insert" &&
            text[e.expectedIndex] === e.expected,
        )
        .map((e) => e.expectedIndex),
    ]),
  ];
  const recommendation = routeFor(state, id, mistakes, l);
  const spans: Span[] =
    focus === "나의 오답"
      ? words(text)
          .filter(([a, b]) => mistakes.some((m) => m >= a && m < b))
          .map(([a, b]) => [a, b, focus])
      : p.focus.filter((s) => focus === "전체" || focus === s[2]);
  const practiceTool = (name: string) => {
    reset(false, false);
    setTool(name);
    hintLocked.current = true;
    panel(true);
  };
  const v = { id, text };
  const pos = book.findIndex((v) => v.id === id);
  const neighbors = book
    .slice(Math.max(0, pos - 1), pos + 2)
    .filter((x) => x.id !== id);
  const adjacent = neighbors.find((x) => x.id === tool);

  const final = step === 7 || step === 8,
    partial = step >= 2 && step <= 6,
    chain = step === 3 || step === 4;
  const target = targetRange(chunks, step, i);
  const [open, panel] = useState(step !== 0 || !!previous),
    [intro, explain] = useState(step === 0);
  const [hidden, hide] = useState(
    final ||
      chain ||
      step === 5 ||
      (step === 2 && (l.hits > 0 || (l.auto && l.reads >= l.readGoal))),
  );
  const activeTool = tool && !hidden;
  const stepRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || hidden) return;
    // Preserve wrapped rows without retaining the verse in the hidden DOM.
    const rows = list.querySelectorAll("button");
    const measure = () => {
      for (const row of rows)
        row.style.setProperty(
          "--row-height",
          row.getBoundingClientRect().height + "px",
        );
    };
    measure();
    const observer = new ResizeObserver(measure);
    rows.forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [hidden, activeTool, chunks]);
  const [live, setLive] = useState(!final && l.method !== "test"),
    [hint, expose] = useState(!hidden);
  const [mask, display] = useState(0),
    [selected, choose] = useState<number[]>([]);
  const [entries, setEntries] = useState<string[]>([]),
    [composing, compose] = useState(false);
  const fields = chunks.slice(target.from, target.to + 1).map((part, j) => {
    const truth = text.slice(
      Math.max(part.start, target.start),
      Math.min(part.end, target.end),
    );
    const value = entries[j] ?? "";
    const matched =
      live && !!value.trim() && oralText(value) === oralText(truth);
    return { number: target.from + j + 1, truth, value, matched };
  });
  const answer = fields
    .map((field) => field.value)
    .join(" ")
    .trim();
  const entered = fields.filter((field) => field.value.trim()).length;
  const matched = fields.filter((field) => field.matched).length;
  const [voiceIndex, selectVoice] = useState(0);
  function edit(j: number, value: string) {
    setEntries((prev) => {
      const next = [...prev];
      next[j] = value;
      return next;
    });
  }
  const [score, result] = useState<Score>(),
    [notice, notify] = useState("");
  const start = useRef(Date.now()),
    hintLocked = useRef(false);
  const recorded = new Set(
    state.attempts
      .filter((a) => a.verseId === id && a.mode.startsWith("청킹"))
      .map((a) => a.at),
  );
  const logs = state.errors.filter(
    (e) => e.verseId === id && !e.resolved && !recorded.has(e.at),
  );
  const history = chunks.map((_, j) =>
    logs.filter(
      (e) =>
        locate(chunks, e) === j &&
        e.type === "replace" &&
        text[e.expectedIndex] === e.expected,
    ),
  );
  const risk = parts.map((p, j) =>
    p.weak ? p.wrong + 1 : history[j].reduce((s, e) => s + e.count, 0),
  );
  const weakest = risk.indexOf(Math.max(...risk)),
    weak = risk.filter(Boolean).length;
  const done = parts.filter((p) => p.complete).length,
    linked = parts.filter((p) => p.linked).length;
  const finished = step === 8;
  const total = (field: "self" | "verified" | "aided" | "live") =>
    parts.reduce((s, p) => s + p[field], 0);
  const change = (patch: Partial<Lesson>, s = state) =>
    save(updateLesson(s, key, { ...l, ...patch }));
  function reset(masked: boolean, feedback: boolean) {
    setTool("");
    mark("끄기");
    setEntries([]);
    selectVoice(0);
    compose(false);
    result(undefined);
    notify("");
    start.current = Date.now();
    hintLocked.current = false;
    hide(masked);
    expose(!masked);
    setLive(feedback);
    display(0);
    choose([]);
  }
  function go(to: number, index = 0, rev = false) {
    const masked = to === 7 || to === 3 || to === 4 || to === 5;
    reset(masked, to !== 7);
    explain(false);
    change({
      step: to,
      index,
      reverse: rev,
      reads: 0,
      hits: 0,
      method: to === 7 ? "test" : "read",
    });
    panel(true);
  }
  function reveal() {
    setTool("");
    hintLocked.current = true;
    hide(false);
    display(0);
    choose([]);
    expose(true);
  }
  function feedback(on: boolean) {
    if (finished || score) return;
    if (!on && live && !answer && !hintLocked.current && !score) {
      reset(true, false);
      return;
    }
    if (on) {
      hintLocked.current = true;
      expose(true);
      setLive(true);
    } else {
      hide(true);
      setLive(false);
    }
  }
  function read() {
    const reads = Math.min(l.readGoal, l.reads + 1);
    change({ reads, method: "read" });
    if (l.auto && reads === l.readGoal && !answer) reset(true, live);
    else if (l.auto && reads === l.readGoal) hide(true);
  }
  function practice(kind: "self" | "typed" | "fail") {
    if (composing || score || finished) return;
    const typed = kind === "typed";
    const g = typed ? grade(target.text, answer) : undefined;
    const success = kind === "self" || !!g?.pass;
    const clue = hint || !hidden || live || step === 1;
    const list = parts.map((p) => ({ ...p })),
      p = list[i];
    const method = typed ? (live ? "live" : "test") : "self";
    if (step === 1 && g) {
      result({ g, hint: true });
      notify("읽기 연습은 숙련도에 반영하지 않습니다.");
      return;
    }
    if (!partial && g) {
      const analysis = diagnostics(chunks, answer);
      list.forEach((x, j) => {
        if (analysis.errors[j]) {
          x.wrong++;
          x.weak = true;
          x.missed += analysis.missing[j];
          x.edge += analysis.edges[j];
        } else if (!analysis.uncertain) {
          x.correct++;
          if (!clue) x.weak = false;
        }
      });
      const updated = record(
        state,
        id,
        live ? "청킹 실시간" : "청킹 전체",
        text,
        answer,
        "oral",
        clue,
        (Date.now() - start.current) / 1000,
      );
      const drills =
        l.drills && g.pass && !clue
          ? Object.fromEntries(
              Object.entries(l.drills).map(([k, d]) => [
                k,
                { ...d, pending: false },
              ]),
            )
          : l.drills;
      change({ parts: list, method, step: 8, drills }, updated);
      result({ g, hint: clue, analysis });
      panel(true);
      return;
    }
    if (!partial) return;
    if (!success) {
      if (g && (chain || step === 6)) {
        const selected = chunks.slice(target.from, target.to + 1).map((x) => ({
          ...x,
          start: x.start - target.start,
          end: x.end - target.start,
        }));
        const info = diagnostics(selected, answer);
        info.errors.forEach((count, j) => {
          if (!count) return;
          const affected = list[target.from + j];
          affected.wrong++;
          affected.weak = true;
          affected.missed += info.missing[j];
          affected.edge += info.edges[j];
        });
        result({ g, hint: clue, analysis: info });
      } else if (step === 5) {
        p.edge++;
      } else {
        p.wrong++;
        p.weak = true;
        p.missed += g?.errors.filter((e) => e.type === "delete").length ?? 0;
      }
      notify("이 구간을 다시 읽고 가린 뒤 연습해 보세요.");
    } else {
      if (typed) {
        p.verified++;
        if (clue) p.aided++;
        if (live) p.live++;
      } else p.self++;
      p.correct++;
      if (chain && hidden) {
        p.linked = true;
        p.joins++;
      }
      if (step === 2 && hidden && l.hits + 1 >= l.goal) {
        p.complete = true;
        p.weak = false;
        if (reverse ? i === n - 1 : i === 0) p.linked = true;
      }
      notify(
        !hidden && step !== 6
          ? "입력 일치 · 다음엔 가린 뒤 도전하세요."
          : typed
            ? "입력 일치 · 부분 연습"
            : "자기평가 성공 · 부분 연습",
      );
    }
    change({
      parts: list,
      method,
      hits: success ? (hidden || step === 6 ? l.hits + 1 : l.hits) : 0,
    });
    if (g && (success || (!chain && step !== 6))) result({ g, hint: clue });
    if (success && !typed) {
      setEntries([]);
      selectVoice(0);
      hide(true);
    }
  }
  function proceed() {
    const more = reverse ? i > 0 : i < n - 1;
    if (step === 2 && (reverse ? i < n - 1 : i > 0))
      return go(reverse ? 4 : 3, i, reverse);
    if (step === 2 || chain) {
      if (more) return go(2, i + (reverse ? -1 : 1), reverse);
      return go(n > 1 ? 5 : 6);
    }
    if (step === 5 && i + 2 < n) return go(5, i + 1);
    if (step === 5) return go(6);
    go(7);
  }
  function retry() {
    reset(true, live);
    if (finished) go(7);
  }
  function selectChunk(j: number) {
    if (mask === 2 && !hidden) {
      choose(
        selected.includes(j)
          ? selected.filter((k) => k !== j)
          : [...selected, j],
      );
      return;
    }
    if (final || step === 1 || (step === 5 && j === n - 1)) return;
    if (step === 0 || step === 6) change({ index: j });
    else if (j !== i) go(step, j, reverse);
  }
  const last = state.attempts.findLast(
    (a) => a.verseId === id && a.mode.startsWith("청킹"),
  );
  const analysis = score?.analysis;
  const due = state.progress[id]?.due;
  const range =
    target.from === target.to
      ? String(target.from + 1)
      : [target.from + 1, target.to + 1].join("–");
  const title = final
    ? "전체 성구 · " + n + "구간"
    : step === 5
      ? "연결부 " + (i + 1) + " → " + (i + 2)
      : chain
        ? "구간 " + range
        : "구간 " + (i + 1) + "/" + n;
  const ready = partial && l.hits >= (step === 2 ? l.goal : 1);
  function recommended() {
    const a = recommendation.action;
    if (a === "전체") return go(7);
    if (a === "읽기") return go(1);
    if (a === "역방향") return go(2, n - 1, true);
    if (a === "취약") return go(2, weakest);
    practiceTool(a === "핵심 집중" ? "25%" : a);
  }

  // Only an unmasked, empty practice screen can lend the guide a verse.
  const canPreview =
    step === 0 && live && !hidden && mask === 0 && !score && !answer;
  const first =
    open && canPreview ? book.find((v) => v.id === "1:1") : undefined;
  const example = first && {
    text: first.text,
    parts: segments(first.text, first.id, profile(first.id)[level]),
  };
  function startFromGuide(choice?: PracticeChoice) {
    if (choice === "single" || choice === "forward") go(2);
    else if (choice === "reverse") go(2, n - 1, true);
    else if (choice === "bridge") go(5);
    else if (choice === "fade") go(6);
    else if (choice === "weak") go(2, weak ? weakest : i);
    else if (choice === "recall") go(7);
    else go(1);
    requestAnimationFrame(() => {
      stepRef.current?.focus({ preventScroll: true });
      stepRef.current?.scrollIntoView({ block: "start" });
    });
  }
  const methods = (
    <div className="methods">
      <button onClick={() => go(2)}>순방향 연결 암송</button>
      <button onClick={() => go(2, n - 1, true)}>역방향 연결 암송</button>
      <button onClick={() => go(2, weak ? weakest : i)}>
        취약 구간 집중 학습
      </button>
      {n > 1 && <button onClick={() => go(5)}>연결부 연습</button>}
      <button onClick={() => go(6)}>점진적으로 가리기</button>
      {step === 0 && <button onClick={() => go(7)}>전체 암송 도전</button>}
    </div>
  );
  return (
    <div className="coach stack">
      <div className="intro">
        <button aria-expanded={intro} onClick={() => explain(!intro)}>
          청킹 (나누어 암송하기) {intro ? "−" : "＋"}
        </button>
        {intro && (
          <p>
            긴 성구를 짧은 의미 단위로 나누어 외운 뒤, 하나씩 연결하여 전체
            성구를 암송하는 학습법입니다. 처음이라면 청킹 도우미를 이용해
            보세요.
          </p>
        )}
      </div>
      <div className="row">
        <strong className="guide-step-title" tabIndex={-1} ref={stepRef}>
          {step ? "STEP " + step + " · " : ""}
          {names[step]}
        </strong>
        <small>
          {title} · 완료 {done}/{n}
        </small>
      </div>
      <progress aria-label="개별 구간 완료" value={done} max={n} />
      {!activeTool && (
        <>
          <div
            ref={listRef}
            className={hidden ? "part-list masked" : "part-list"}
            aria-label="청킹 구간"
          >
            {chunks.map((part, j) => {
              const active =
                !final &&
                (j === i ||
                  (chain && j >= target.from && j <= target.to) ||
                  (step === 5 && j === i + 1));
              const concealed =
                hidden ||
                (mask === 1 && j !== i) ||
                (mask === 2 && selected.includes(j)) ||
                (mask === 3 && j < Math.ceil(n / 2)) ||
                (mask === 4 && j >= Math.floor(n / 2));
              return (
                <button
                  key={j}
                  className={[
                    "chunk",
                    active ? "current" : "",
                    risk[j] ? "trouble" : "",
                  ].join(" ")}
                  onClick={() => selectChunk(j)}
                  aria-current={active ? "step" : undefined}
                  disabled={
                    final ||
                    step === 1 ||
                    (step === 5 && j === n - 1 && mask !== 2)
                  }
                >
                  <b>
                    {j + 1}
                    {risk[j] ? " !" : parts[j].complete ? " ✓" : ""}
                  </b>
                  {hidden && j === 0 && <HiddenVerse />}
                  {!concealed && (
                    <span>
                      {mask === 5 ? (
                        initials(part.text)
                      ) : (
                        <Highlight
                          text={part.text}
                          start={part.start}
                          spans={spans}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="coach-actions">
        {!activeTool && !finished && !score && (
          <div className="feedback" role="group" aria-label="연습 방식">
            <button aria-pressed={live} onClick={() => feedback(true)}>
              실시간 체크
            </button>
            <button aria-pressed={!live} onClick={() => feedback(false)}>
              테스트
            </button>
          </div>
        )}
        <button
          aria-expanded={open}
          onClick={() => {
            setTool("");
            panel(!open);
          }}
        >
          <Lightbulb size={18} />
          청킹 도우미
        </button>
        <VerseVisibility
          hidden={hidden}
          toggle={() => {
            setTool("");
            if (hidden) reveal();
            else hide(true);
          }}
        />
      </div>
      {!activeTool && !hidden && !final && step !== 1 && (
        <label>
          단서 표시
          <select
            value={mask}
            onChange={(e) => {
              display(+e.target.value);
              expose(true);
            }}
          >
            {displays.map((s, j) => (
              <option key={s} value={j}>
                {s}
              </option>
            ))}
          </select>
          {mask === 2 && (
            <small>
              위에서 숨길 구간 번호를 누르세요. 다시 누르면 보입니다.
            </small>
          )}
        </label>
      )}
      {activeTool && (
        <>
          <button onClick={() => setTool("")}>구간으로 돌아가기</button>
          {adjacent ? (
            <Bridge
              pair={adjacent === book[pos - 1] ? [adjacent, v] : [v, adjacent]}
            />
          ) : tool !== "비교" ? (
            <Drill
              initial={tool}
              v={v}
              lesson={l}
              index={i}
              level={level}
              mistakes={mistakes}
              save={change}
              recall={() => {
                go(2, i);
                reset(true, false);
              }}
              finish={() => go(7)}
            />
          ) : (
            other && <Compare v={v} other={other} />
          )}
        </>
      )}
      {open && !activeTool && (
        <aside className="guide stack">
          <div className="row">
            <strong>청킹 도우미</strong>
            <button onClick={() => panel(false)}>도우미 닫기</button>
          </div>
          <ChunkGuide
            key={step}
            step={step}
            readGoal={l.readGoal}
            goal={l.goal}
            auto={l.auto}
            reverse={reverse}
            example={example}
            multiple={n > 1}
            onStart={() => startFromGuide()}
            onPractice={canPreview ? startFromGuide : undefined}
          />
          {!final && !score && (
            <>
              {!hidden && mask === 0 && (
                <>
                  <div className="methods">
                    <label>
                      청킹 난이도
                      <select
                        value={level}
                        onChange={(e) => switchLevel(e.target.value as Level)}
                      >
                        {levels.map((x, j) => (
                          <option key={x} value={x}>
                            {["중급", "초급", "고급"][j]} ·{p[x].length + 1}구간
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      표현 강조
                      <select
                        value={focus}
                        onChange={(e) => mark(e.target.value)}
                      >
                        {[
                          "끄기",
                          "전체",
                          ...kinds.filter((k) =>
                            p.focus.some((s) => s[2] === k),
                          ),
                          ...(mistakes.length ? ["나의 오답"] : []),
                        ].map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {step === 0 && (
                    <button className="primary" onClick={recommended}>
                      추천 · {recommendation.description}
                    </button>
                  )}
                  <strong>
                    {mistakes.length
                      ? "이전에 놓친 표현을 빈칸으로 다시 풀어 보세요."
                      : weak
                        ? "취약 구간부터 다시 연결하세요."
                        : state.progress[id]?.level >= 4
                          ? "전체 암송 도전으로 바로 시작하세요."
                          : strategies[p.type]}
                  </strong>
                  <details>
                    <summary>과정 선택</summary>
                    <div className="methods">
                      <button onClick={() => go(1)}>
                        초보자 · 단계별 완성
                      </button>
                      <button onClick={() => practiceTool("25%")}>
                        일반 · 핵심 집중
                      </button>
                      <button onClick={() => (weak ? go(2, weakest) : go(7))}>
                        숙련자 · {weak ? "취약점 집중" : "전체 시험"}
                      </button>
                    </div>
                    <small>
                      복습 대상 {recommendation.due}절{" "}
                      {recommendation.tight &&
                        "· 계획 시간에 맞춰 핵심 위주로 연습하세요."}
                    </small>
                  </details>
                  <details open={step === 1}>
                    <summary>구조와 기억 포인트</summary>
                    <small>
                      문법 표시는 자동 분석 후보입니다. 위치와 표현을 함께
                      확인하세요.
                    </small>
                    {segments(text, id).map((s, j) => (
                      <p key={j}>
                        {j + 1} · {p.roles[j]}　{s.text.trim().split(" ")[0]} …{" "}
                        {s.text.trim().split(" ").at(-1)}
                      </p>
                    ))}
                    {p.focus
                      .filter((x) => ["복수", "수량", "접속"].includes(x[2]))
                      .slice(0, 4)
                      .map(([a, b, k]) => (
                        <p key={a}>
                          {k} ·{" "}
                          {text.slice(
                            text.lastIndexOf(" ", a - 1) + 1,
                            text.indexOf(" ", b) < 0
                              ? text.length
                              : text.indexOf(" ", b),
                          )}
                        </p>
                      ))}
                  </details>
                  <div className="methods">
                    <button onClick={() => practiceTool("빈칸")}>
                      부분 빈칸
                    </button>
                    <button
                      onClick={() => {
                        go(6);
                        display(5);
                      }}
                    >
                      초성 암송
                    </button>
                    {other && (
                      <button onClick={() => practiceTool("비교")}>
                        유사 성구 비교
                      </button>
                    )}
                    {neighbors.map((x) => (
                      <button key={x.id} onClick={() => practiceTool(x.id)}>
                        {x === book[pos - 1] ? "이전" : "다음"} 절 연결
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {step === 0 ? (
            methods
          ) : (
            <>
              <p>
                {step === 2
                  ? l.reads >= l.readGoal
                    ? "화면을 보지 않고 방금 읽은 구간을 암송해 보세요."
                    : "현재 강조된 구간을 천천히 " +
                      l.readGoal +
                      "번 소리 내어 읽으세요. 특히 조사와 어미까지 정확하게 확인하세요."
                  : instructions[step]}
              </p>
              {step === 1 && (
                <button className="primary" onClick={() => go(2)}>
                  읽기 완료
                </button>
              )}
              {step === 2 && (
                <>
                  <div className="row">
                    <strong>
                      소리 내어 읽기 {l.reads}/{l.readGoal}회
                    </strong>
                    <strong>
                      암송 {l.hits}/{l.goal}회
                    </strong>
                  </div>
                  {l.reads < l.readGoal && (
                    <button className="primary" onClick={read}>
                      소리 내어 읽기
                    </button>
                  )}
                  <details>
                    <summary>
                      반복 설정 · {reverse ? "역방향" : "순방향"}
                    </summary>
                    {(["readGoal", "goal"] as const).map((k) => (
                      <label key={k}>
                        {k === "goal" ? "암송" : "읽기"} 횟수
                        <select
                          value={l[k]}
                          onChange={(e) => change({ [k]: +e.target.value })}
                        >
                          {Array.from({ length: 10 }, (_, j) => (
                            <option key={j}>{j + 1}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <label>
                      <input
                        type="checkbox"
                        checked={l.auto}
                        onChange={(e) => change({ auto: e.target.checked })}
                      />{" "}
                      읽기 완료 후 자동 가리기
                    </label>
                  </details>
                </>
              )}
              {step === 5 && !hidden && mask === 0 && (
                <strong className="bridge">
                  {target.text.trim().split(/\s+/).join(" → ")}
                </strong>
              )}
              {partial && (
                <div className="methods">
                  <button
                    disabled={i === 0}
                    onClick={() => go(step, i - 1, reverse)}
                  >
                    이전 구간
                  </button>
                  <button
                    disabled={i >= n - (step === 5 ? 2 : 1)}
                    onClick={() => go(step, i + 1, reverse)}
                  >
                    다음 구간
                  </button>
                  <button onClick={() => go(2, i, reverse)}>다시 학습</button>
                  <button onClick={reveal}>정답 확인</button>
                </div>
              )}
              {partial && <button onClick={() => go(7)}>전체 암송 도전</button>}
              {!finished && (
                <details open={!!score && !score.g.pass}>
                  <summary>학습 방식 바꾸기</summary>
                  {methods}
                  <button onClick={() => go(0)}>자유 연습</button>
                </details>
              )}
            </>
          )}
        </aside>
      )}
      {!activeTool && !finished && (
        <>
          <div className="row">
            <b>
              {partial
                ? step === 5
                  ? title
                  : "채점 구간 " + range
                : "구간별 입력"}
            </b>
            <small>
              {live
                ? "실시간 연습"
                : hint
                  ? "단서 사용 시도"
                  : "단서 없이 테스트"}
            </small>
          </div>
          {partial && step !== 6 && !score && (
            <div className="methods">
              <button
                disabled={!hidden || ready}
                onClick={() => practice("self")}
              >
                암송 성공
              </button>
              <button onClick={() => practice("fail")}>
                잘 기억나지 않아요
              </button>
            </div>
          )}
          {notice && <small role="status">{notice}</small>}
          {ready && (
            <button className="primary" onClick={proceed}>
              다음 학습
            </button>
          )}
          {!score && (
            <>
              <div className="chunk-answers">
                <div className="row">
                  <strong role="status">
                    {live ? "일치 " + matched : "입력 " + entered}/
                    {fields.length}
                  </strong>
                  {fields.length > 1 && <small>Enter로 다음 구간 이동</small>}
                </div>
                {fields.map((field, j) => (
                  <div
                    className="chunk-entry"
                    key={field.number}
                    onFocus={() => selectVoice(j)}
                    onKeyDown={(event) => {
                      if (
                        event.key !== "Enter" ||
                        composing ||
                        event.nativeEvent.isComposing ||
                        event.nativeEvent.keyCode === 229
                      )
                        return;
                      event.preventDefault();
                      event.currentTarget.nextElementSibling
                        ?.querySelector("textarea")
                        ?.focus();
                    }}
                  >
                    <b aria-hidden="true">{field.number}</b>
                    <Answer
                      chunk={field}
                      truth={field.truth}
                      value={field.value}
                      live={live}
                      whole={false}
                      guess={false}
                      set={(value) => edit(j, value)}
                      compose={compose}
                      composing={composing && voiceIndex === j}
                    />
                  </div>
                ))}
              </div>
              <div className="row">
                <button
                  aria-label="음성 입력"
                  onClick={() => speak((value) => edit(voiceIndex, value))}
                >
                  <Mic size={17} />
                  {target.from + voiceIndex + 1}구간 음성 입력
                </button>
                <button
                  className="primary"
                  disabled={composing || !answer.trim()}
                  onClick={() => practice("typed")}
                >
                  {partial ? "직접 입력하여 채점" : "채점하기"}
                </button>
              </div>
            </>
          )}
          {(step === 7 || (step === 0 && !live)) && hint && (
            <button onClick={() => go(7)}>입력 초기화</button>
          )}
          {(step === 0 || partial) && !open && (
            <button onClick={() => go(7)}>전체 암송 도전</button>
          )}
        </>
      )}
      {score && (
        <div className="stack" role="status">
          <b className={score.g.pass ? "ok" : "bad"}>
            {!score.g.pass
              ? "✗ 불일치"
              : partial
                ? "✓ 부분 입력 일치"
                : score.hint
                  ? "✓ 단서 사용 일치"
                  : "✓ 힌트 없이 전체 암송 성공"}{" "}
            · {score.g.accuracy.toFixed(2)}% · 오류 {score.g.distance}개
          </b>
          {partial && !!analysis?.uncertain && (
            <small>
              위치 미확정 {analysis.uncertain}건 · 연결부를 다시 확인하세요.
            </small>
          )}
          {!hidden && <Result g={score.g} hint={score.hint || partial} />}
          {(partial || step === 1) && (
            <button onClick={retry}>
              <RotateCcw size={16} />
              다시 암송
            </button>
          )}
        </div>
      )}
      {finished && (
        <div className="summary stack">
          <h3>학습 결과</h3>
          <div>
            개별 완료 {done}/{n} · 연결 완료 {linked}/{n} · 취약 {weak}구간
          </div>
          <div>
            자기평가 성공 {total("self")}회 · 부분 입력 성공 {total("verified")}
            회 (단서 {total("aided")}회, 실시간 {total("live")}회)
          </div>
          {last && (
            <div>
              전체 정확도 {last.accuracy.toFixed(2)}% ·{" "}
              {!last.pass
                ? "다시 연습해 보세요"
                : last.hint
                  ? "힌트를 받아 성공"
                  : "힌트 없이 성공"}
            </div>
          )}
          {due !== undefined && (
            <strong>
              다음 복습 ·{" "}
              {new Date(due).toLocaleString("ko-KR", {
                timeZone: "Asia/Seoul",
              })}
            </strong>
          )}
          {analysis && (
            <>
              <div className="breakdown">
                {analysis.accuracy.map((a, j) => (
                  <span key={j} className={analysis.errors[j] ? "bad" : ""}>
                    {j + 1}구간 {a.toFixed(1)}%
                  </span>
                ))}
              </div>
              {analysis.uncertain ? (
                <small>
                  위치 미확정 {analysis.uncertain}건 · 구간별 수치는 확정 오류만
                  반영합니다.
                </small>
              ) : (
                <small>
                  가장 정확한 구간 ·{" "}
                  {analysis.accuracy
                    .flatMap((v, j) =>
                      v === Math.max(...analysis.accuracy) ? [j + 1] : [],
                    )
                    .join(", ")}
                </small>
              )}
              {analysis.suffix.length > 0 && (
                <p>
                  조사·어미 후보 위치 {analysis.suffix.join(", ")}번째 · 토씨를
                  가리고 빈칸을 채워 보세요.
                </p>
              )}
            </>
          )}
          {parts.map((p, j) =>
            p.wrong > 1 || p.missed || p.edge ? (
              <small key={j}>
                {j + 1}구간 · 오답 {p.wrong}회 · 누락 {p.missed}자 · 연결부 오류{" "}
                {p.edge}회
              </small>
            ) : null,
          )}
          <p>
            {weak
              ? weakest === 0
                ? "첫 구간을 장·절 번호만 보고 떠올려 보세요."
                : weakest === n - 1
                  ? "마지막 구간부터 역방향으로 연결해 보세요."
                  : "가운데 취약 구간을 더 짧게 나누고 앞뒤 연결부를 연습하세요."
              : last?.pass && !last.hint
                ? "복습 시간에 가리고 다시 떠올려 보세요."
                : done === n
                  ? "순방향 누적 암송과 연결부를 연습하세요."
                  : "성구를 가리고 기억나는 내용을 다시 입력해 보세요."}
          </p>
          <button className="primary" onClick={() => go(7)}>
            전체 성구 암송 재도전
          </button>
          <div className="methods">
            <button onClick={() => go(2, weakest)}>취약 구간 다시 학습</button>
            <button
              onClick={() => {
                go(0);
                practiceTool("빈칸");
              }}
            >
              빈칸 다시 풀기
            </button>
            <button onClick={() => go(2)}>순방향 연결 재도전</button>
            <button onClick={() => go(2, n - 1, true)}>
              역방향 연결 재도전
            </button>
            <button onClick={next}>다음 성구 학습</button>
            <button onClick={advance}>다음 단계 · 조사 집중</button>
            <button onClick={() => go(0)}>자유 연습</button>
          </div>
        </div>
      )}
    </div>
  );
}
