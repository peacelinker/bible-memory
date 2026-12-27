import { useState, Fragment } from "react";
import {
  profile,
  words,
  blanks,
  modes,
  strategies,
  type Level,
  type Span,
} from "../engine/profile";
import { grade, type Verse } from "../engine";
import { segments } from "../engine/segments";
import type { Lesson } from "../engine/coach";

export function Highlight({
  text,
  start,
  spans,
}: {
  text: string;
  start: number;
  spans: Span[];
}) {
  let cursor = start;
  return (
    <>
      {spans
        .filter(([a, b]) => a >= start && b <= start + text.length)
        .map(([a, b, k]) => {
          const before = text.slice(cursor - start, a - start);
          cursor = b;
          return (
            <Fragment key={a}>
              {before}
              <mark data-kind={k} title={k}>
                {text.slice(a - start, b - start)}
              </mark>
            </Fragment>
          );
        })}
      {text.slice(cursor - start)}
    </>
  );
}

type Props = {
  initial: string;
  v: Verse;
  level: Level;
  index: number;
  lesson: Lesson;
  mistakes: number[];
  save: (patch: Partial<Lesson>) => void;
  recall: () => void;
  finish: () => void;
};
export function Drill(props: Props) {
  const { v, index, level } = props;
  const [mistakes] = useState(props.mistakes);
  const p = profile(v.id);
  const [part, scope] = useState(false),
    [mode, select] = useState(
      props.initial === "빈칸"
        ? mistakes.length
          ? "나의 오답"
          : "조사"
        : props.initial,
    );
  const a = part ? (p[level][index - 1] ?? 0) : 0,
    b = part ? (p[level][index] ?? v.text.length) : v.text.length;
  const options = modes
    .map((m) => ({ m, spans: blanks(v.text, p, m, a, b, mistakes, level) }))
    .filter((x) => x.spans.length);
  const choice = options.find((x) => x.m === mode) ?? options[0];
  return (
    <section className="stack guide">
      <strong>빈칸에 빠진 표현을 입력하세요</strong>
      <div className="methods">
        <label>
          연습 범위
          <select
            value={Number(part)}
            onChange={(e) => scope(!!Number(e.target.value))}
          >
            <option value="0">성구 전체</option>
            <option value="1">{index + 1}구간</option>
          </select>
        </label>
        <label>
          빈칸 유형
          <select value={choice.m} onChange={(e) => select(e.target.value)}>
            {options.map(({ m }) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <Questions
        key={choice.m + a + "-" + b}
        {...props}
        from={a}
        to={b}
        spans={choice.spans}
        next={() => {
          const steps = ["25%", "50%", "75%"];
          const k = steps.indexOf(choice.m);
          if (k === 2) props.finish();
          else select(steps[k + 1]);
        }}
      />
    </section>
  );
}

function Questions({
  v,
  lesson,
  spans,
  from,
  to,
  save,
  recall,
  next,
  level,
}: Props & { spans: Span[]; from: number; to: number; next: () => void }) {
  const [items, ask] = useState(spans),
    [values, set] = useState<Record<number, string>>({}),
    [checked, check] = useState(false),
    [ime, compose] = useState(false);
  const { text } = v;
  const correct = ([a, b]: Span) => values[a] === text.slice(a, b);
  const missed = items.filter((x) => !correct(x));
  function submit() {
    if (ime || checked) return;
    const drills = { ...lesson.drills },
      parts = lesson.parts.map((x) => ({ ...x }));
    for (const item of items) {
      const a = item[0],
        ok = correct(item);
      const row = {
        ...(drills[a] ?? { right: 0, wrong: 0, unanswered: 0 }),
        pending: values[a] ? !ok : !!drills[a]?.pending,
      };
      row[ok ? "right" : values[a] ? "wrong" : "unanswered"]++;
      drills[a] = row;
      const part = parts[profile(v.id)[level].filter((x) => x <= a).length];
      if (ok) {
        for (const [offset, prior] of Object.entries(drills))
          if (Number(offset) > a && Number(offset) < item[1])
            drills[offset] = { ...prior, pending: false };
      } else if (values[a]) {
        part.weak = true;
        part.wrong++;
      }
    }
    save({ drills, parts });
    check(true);
  }
  let cursor = from;
  return (
    <>
      <div className="cloze-line">
        {items.map((item, j) => {
          const [a, b] = item,
            pre = text.slice(cursor, a);
          cursor = b;
          return (
            <Fragment key={a}>
              {pre}
              <span className="slot">
                <input
                  aria-label={"빈칸 " + (j + 1)}
                  value={values[a] ?? ""}
                  maxLength={64}
                  autoComplete="off"
                  spellCheck={false}
                  readOnly={checked}
                  onCompositionStart={() => compose(true)}
                  onCompositionEnd={() => compose(false)}
                  onChange={(e) => set({ ...values, [a]: e.target.value })}
                />
                {checked && (
                  <small className={correct(item) ? "ok" : "bad"}>
                    {correct(item)
                      ? "✓ 정답"
                      : (values[a] ? "✗ 오답" : "미응답") +
                        " · " +
                        text.slice(a, b)}
                  </small>
                )}
              </span>
            </Fragment>
          );
        })}
        {text.slice(cursor, to)}
      </div>
      {checked ? (
        <>
          <strong role="status">
            부분 연습 · {items.length - missed.length}/{items.length} 정답
          </strong>
          {missed.length ? (
            <button
              onClick={() => {
                ask(missed);
                set({});
                check(false);
              }}
            >
              틀린 빈칸만 다시 풀기
            </button>
          ) : (
            <button className="primary" onClick={next}>
              다음 난이도
            </button>
          )}
          <button onClick={recall}>현재 구간 가리고 암송</button>
        </>
      ) : (
        <button className="primary" disabled={ime} onClick={submit}>
          빈칸 채점
        </button>
      )}
    </>
  );
}

export function Compare({ v, other }: { v: Verse; other: Verse }) {
  const [test, toggle] = useState(false),
    [answers, set] = useState(["", ""]),
    [checked, check] = useState(false),
    [ime, compose] = useState(false);
  const [i, j, n] = profile(v.id).match;
  const pair = [v, other].map(({ text, id }, r) => {
    const k = r ? j : i,
      w = words(text);
    const a = w[k][0],
      b = w[k + n - 1][1];
    const start = w[Math.max(0, k - 2)][0],
      end = w[Math.min(w.length - 1, k + n + 1)][1];
    return { id, start, end, a, b, text, answer: text.slice(start, end) };
  });
  const before = pair[0].a > pair[0].start || pair[1].a > pair[1].start;
  return (
    <section className="guide stack">
      <strong>
        {test
          ? "장·절별로 방금 본 구간을 입력하세요"
          : "공통 표현 앞뒤의 차이를 확인하세요"}
      </strong>
      {pair.map(({ id, start, end, text, a, b, answer }, r) => {
        const p = profile(id),
          other = pair[1 - r];
        const edits = grade(answer, other.answer, "strict").errors;
        return (
          <div className="stack" key={id}>
            <b>{id} · 비교 구간</b>
            {test && (
              <input
                aria-label={id + " 비교 답안"}
                value={answers[r]}
                maxLength={256}
                readOnly={checked}
                onCompositionStart={() => compose(true)}
                onCompositionEnd={() => compose(false)}
                onChange={(e) =>
                  set(answers.map((x, k) => (k === r ? e.target.value : x)))
                }
              />
            )}
            {checked && (
              <strong>{answer === answers[r] ? "✓ 정답" : "✗ 불일치"}</strong>
            )}
            {(!test || checked) && (
              <>
                <div>
                  {Array.from(answer, (c, k) =>
                    edits.some(
                      (e) => e.type !== "insert" && e.expectedIndex === k,
                    ) ? (
                      <mark key={k}>{c}</mark>
                    ) : (
                      c
                    ),
                  )}
                </div>
                <small>
                  공통 · {text.slice(a, b)} · {before ? "앞" : "뒤"} 표현과{" "}
                  {Array.from(
                    new Set(
                      edits.map(
                        (e) =>
                          p.focus.find(
                            ([a, b]) =>
                              a <= start + e.expectedIndex &&
                              start + e.expectedIndex < b,
                          )?.[2] ?? "어절",
                      ),
                    ),
                  ).join("·")}{" "}
                  확인
                </small>
                <small>
                  {strategies[p.type]} · {text.slice(start, a)} …{" "}
                  {text.slice(b, end)}
                </small>
              </>
            )}
          </div>
        );
      })}
      <button
        disabled={ime}
        onClick={() => {
          if (test && !checked) check(true);
          else {
            toggle(true);
            check(false);
            set(["", ""]);
          }
        }}
      >
        {test && !checked ? "비교 채점" : "교차 시험"}
      </button>
    </section>
  );
}
export function Bridge({ pair }: { pair: Verse[] }) {
  const [test, toggle] = useState(false),
    [checked, check] = useState(false),
    [answers, set] = useState(["", ""]),
    [ime, compose] = useState(false);
  const targets = pair.map((v, i) =>
    segments(v.text, v.id)
      .at(i === 0 ? -1 : 0)!
      .text.trim(),
  );
  const ok = targets.map((t, i) => grade(t, answers[i]).pass);
  return (
    <section className="guide stack">
      <strong>앞 절의 끝 구간과 다음 절의 첫 구간을 차례로 암송하세요.</strong>
      {pair.map((v, i) => (
        <div key={v.id} className="stack">
          <b>
            {v.id} · {i ? "첫" : "마지막"} 구간
          </b>
          {test && (
            <textarea
              aria-label={v.id + " 연결 답안"}
              maxLength={256}
              value={answers[i]}
              readOnly={checked}
              onCompositionStart={() => compose(true)}
              onCompositionEnd={() => compose(false)}
              onChange={(e) =>
                set(answers.map((s, j) => (i === j ? e.target.value : s)))
              }
            />
          )}
          {checked && (
            <span className={ok[i] ? "ok" : "bad"}>
              {ok[i] ? "✓ 일치" : "✗ 다시 연습"}
            </span>
          )}
          {(!test || checked) && <p>{targets[i]}</p>}
        </div>
      ))}
      {checked && ok.every(Boolean) && (
        <strong>두 구간 일치 · 부분 연습</strong>
      )}
      <button
        className="primary"
        disabled={ime}
        onClick={() => {
          if (test && !checked) check(true);
          else {
            set(["", ""]);
            toggle(true);
            check(false);
          }
        }}
      >
        {test && !checked ? "연결 채점" : "연결 시험"}
      </button>
    </section>
  );
}
