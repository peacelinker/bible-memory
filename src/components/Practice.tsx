import {shown, Result, speak} from "./PracticeTools"
import { focusParts } from "../engine/focus";
import Coach from "./Coach"
import { Answer } from "./Answer";
import { useMemo, useState, useRef, useEffect } from "react";
import { Mic, Lightbulb, ArrowRight } from "lucide-react";
import {
  chunks,
  cloze,
  grade,
  gradeChapter,
  IDS,
  initials,
  similar,
  updateProgress,
  seoulDate,
  type Grade,
  type Verse,
} from "../engine";
import { label, record, type State } from "../lib/state";
const modes: Record<number, string> = {
  0: "원문 읽기",
  1: "청킹 (나누어 암송하기)",
  2: "조사 집중",
  3: "어미 집중",
  4: "빈칸",
  5: "초성",
  6: "힌트 없이 암송",
  8: "오답 집중",
  14: "장별 통암송",
  15: "주간 모의고사",
  16: "월간 모의고사",
  17: "분기별 모의고사",
  18: "전체 404절 시험",
};
// 메뉴에서 항목을 빼도 기존 훈련 번호는 유지한다. 통암송 시험은 성경 탭에서만 시작한다.
const menuIds = [5, 0, 1, 2, 3, 4, 6, 8, 15, 16, 17, 18];
export type Run = { ids: string[]; mode: number };
type Props = {
  run: Run;
  book: Verse[];
  state: State;
  save: (s: State) => void;
  begin: (r: Run) => void;
  scope: string[];
};
export default function Practice({
  run,
  book,
  state,
  save,
  begin,
  scope,
}: Props) {
  const m = run.mode;
  const quiz = m >= 15 && m <= 18;
  const order = quiz || run.ids.length > 1 ? run.ids : IDS;
  const drafts = useRef(new Map<string, string>());
  const [index, move] = useState(() => order.indexOf(run.ids[0])),
    [answer, set] = useState(() => m === 14 ? "\n".repeat(Number(run.ids[0].split(":")[1]) - 1) : ""),
    [revealed, reveal] = useState(false),
    [held, hold] = useState(false),
    [hint, show] = useState(false),
    [ratio, fade] = useState(0.35),
    [graded, finish] = useState(false),
    [batch, add] = useState<{ id: string; g: Grade; index: number }[]>([]),
    [live, check] = useState(run.mode === 5),
    [composing, compose] = useState(false);
  // Link speech results to the attempt that requested them. An abandoned
  // recognition callback must not fill the next verse's answer.
  const assistance = useRef({ voice: false, live: false });
  function enter(value: string) {
    if (live && value.trim()) assistance.current.live = true;
    set(value);
  }
  function dictate() {
    const attempt = assistance.current;
    speak((value) => {
      if (assistance.current !== attempt) return;
      attempt.voice = true;
      enter(value);
    });
  }
  const peek = () => {
    hold(true);
    show(true);
  };
  useEffect(() => {
    const release = () => hold(false);
    window.addEventListener("blur", release);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      window.removeEventListener("blur", release);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      document.removeEventListener("visibilitychange", release);
    };
  }, []);
  const started = useRef(Date.now()),
    id = order[index],
    v = book.find((x) => x.id === id)!,
    text = v.text;
  const focus = m === 2 || m === 3;
  const submitted = quiz && batch.some((item) => item.index === index);
  const chapter = IDS.filter((k) => k.split(":")[0] === id.split(":")[0]);
  const menuValue = menuIds.includes(m) ? m : "";
  const whole = m === 14,
    read = m === 0;
  const target = whole ? chapter.map((k) => book[IDS.indexOf(k)]) : [v];
  const truth = whole
      ? target.map((x) => x.text).join("\n")
      : text;
  const style = "oral";
  const practice = !quiz && !whole && !read;
  const aided = hint || (practice && live) || [1, 2, 3, 4, 5, 8].includes(m);
  const issue = state.errors
    .filter((x) => x.verseId === id && !x.resolved)
    .sort((a, b) => b.count - a.count)[0];
  const neighbor = useMemo(() => {
    if (m !== 8 || !issue || issue.count < 3) return;
    const confused: Record<string, number> = {};
    for (const e of state.errors.filter((x) => x.verseId === id && x.actual))
      for (const b of book)
        if (
          b.text[e.expectedIndex] === e.actual &&
          b.text.slice(Math.max(0, e.expectedIndex - 3), e.expectedIndex) ===
            text.slice(Math.max(0, e.expectedIndex - 3), e.expectedIndex)
        )
          confused[b.id] = (confused[b.id] || 0) + e.count;
    return similar(v, book, confused, 1)[0];
  }, [book, m, id, issue?.count, state.errors, text, v]);
  const other = book.find((x) => x.id === neighbor?.id);
  const [confidence, rate] = useState(0);
  useEffect(() => {
    started.current = Date.now();
  }, [id, m]);
  function select(mode: number, key = id) {
    let ids =
      key === id && mode >= 1 && mode <= 6 && !quiz && run.ids.length > 1
        ? run.ids.slice(index)
        : [key];
    if (mode === 15 || mode === 16) {
      const cutoff = seoulDate(Date.now() - (mode === 15 ? 6 : 29) * 86400000);
      ids = [
        ...new Set(
          state.attempts
            .filter((a) => seoulDate(a.at) >= cutoff)
            .map((a) => a.verseId),
        ),
      ];
      if (!ids.length) return alert("이 기간의 시험 기록이 없습니다.");
    }
    if (mode === 17) ids = scope.length ? scope : [id];
    if (mode === 18) ids = IDS;
    begin({ ids, mode });
  }
  const combined =
    graded && whole ? gradeChapter(target, answer, style) : undefined;
  function submit() {
    if (composing || graded || submitted) return;
    const seconds = (Date.now() - started.current) / 1000;
    const g = grade(truth, answer, style);
    const voice = assistance.current.voice;
    const feedback = assistance.current.live || (practice && live);
    const source = aided || voice || feedback ? "guided" : "test";
    assistance.current = { voice: false, live: false };
    if (whole) {
      const result = gradeChapter(target, answer, style);
      if (
        !result.ambiguous &&
        !result.outOfOrder.length &&
        !result.duplicates.length &&
        !result.missing.length
      )
        save(
          result.rows.reduce(
            (s, row) =>
              record(
                s,
                row.id,
                modes[m],
                book[IDS.indexOf(row.id)].text,
                row.actual,
                style,
                aided,
                seconds / target.length,
                { source, live: feedback, voice },
              ),
            state,
          ),
        );
    } else
      save(record(state, id, modes[m], text, answer, style, aided, seconds, {
        source, live: feedback, voice,
      }));
    if (quiz) {
      const updated = [...batch, { id, g, index }].sort((a, b) => a.index - b.index);
      add(updated);
      const done = new Set(updated.map((item) => item.index));
      for (let offset = 1; offset < order.length; offset++) {
        const pending = (index + offset) % order.length;
        if (!done.has(pending)) {
          navigate(pending);
          return;
        }
      }
    }
    finish(true);
  }
  function navigate(to: number) {
    if (composing || to === index || !order[to]) return;
    const dest = order[to];
    const sameChapter = whole && chapter.includes(dest);
    if (quiz) drafts.current.set(id, answer);
    if (whole) {
      drafts.current.set(id.split(":")[0], answer);
      const [ch, verse] = dest.split(":");
      const previous = drafts.current.get(ch) ?? "";
      const missing = Math.max(0, Number(verse) - previous.split("\n").length);
      set(previous + "\n".repeat(missing));
    } else {
      set(quiz ? drafts.current.get(dest) ?? "" : "");
    }
    if (!sameChapter) {
      assistance.current = { voice: false, live: false };
      finish(false);
      show(false);
      rate(0);
      started.current = Date.now();
    }
    reveal(false);
    hold(false);
    move(to);
  }
  function chooseVerse(key: string) {
    const to = order.indexOf(key);
    if (to >= 0) navigate(to);
    else select(m, key);
  }
  const p = state.progress[id];
  const cue = () => {
    if (read || held) return text;
    if (focus) {
      return focusParts(text, m).map((part, j) =>
        part.blank ? (
          <mark className="focus-blank" key={j}>
            {revealed || graded ? part.text : "□".repeat(part.text.length)}
          </mark>
        ) : part.text,
      );
    }
    if (m === 4) return cloze(text, ratio);
    if (m === 5) return initials(text);
    if (m === 8 && issue) {
      const n = issue.expectedIndex;
      return issue.count >= 4
        ? chunks(text, 10).map((c, i) => <mark key={i}>{c}</mark>)
        : issue.count === 3
          ? initials(text)
          : issue.count === 2
            ? text.slice(0, n) + "□" + text.slice(n + 1)
            : text;
    }
    return null;
  };
  const prompt = cue();
  return (
    <section className="card stack">
      <div className="row">
        <h2>
          {whole ? id.split(":")[0] + "장 통암송 · " + id.split(":")[1] + "절" : "요한계시록 " + label(id)}
        </h2>
        <small>
          {index + 1} / {order.length} {!quiz && " · Lv." + (p?.level || 0)}
        </small>
      </div>
      {!(quiz && (index > 0 || batch.length > 0)) && (
        <div className="fields">
          <label>
            훈련 방식
            <select value={menuValue} onChange={(e) => select(+e.target.value)}>
              {menuValue === "" && (
                <option value="" disabled hidden>다른 훈련 선택</option>
              )}
              {menuIds.map((i) => (
                <option key={i} value={i}>
                  {modes[i]}
                </option>
              ))}
            </select>
          </label>
          {!quiz && (
            <label>
              성구 선택
              <select value={id} onChange={(e) => chooseVerse(e.target.value)}>
                {IDS.map((x) => (
                  <option key={x} value={x}>
                    {label(x)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {!(quiz && graded) && (
        <div className="row verse-nav">
          <button disabled={composing || index === 0} onClick={() => navigate(index - 1)}>이전 절</button>
          <button disabled={composing || index === order.length - 1} onClick={() => navigate(index + 1)}>다음 절</button>
        </div>
      )}
      {m === 1 ? <Coach book={book} key={id} id={id} text={text} state={state} save={save} next={index + 1 < order.length ? () => navigate(index + 1) : undefined} advance={()=>select(2)} /> : <>
      {m === 4 && (
        <label>
          가리기 {Math.round(ratio * 100)}%
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={ratio}
            onChange={(e) => fade(+e.target.value)}
          />
        </label>
      )}
      {m === 8 && (
        <p>
          {issue
            ? "반복 " +
              issue.count +
              "회 · " +
              (issue.expectedIndex + 1) +
              "번째 " +
              shown(issue.actual) +
              " → " +
              shown(issue.expected)
            : "틀린 곳을 고친 뒤 힌트 없이 성구 전체를 다시 암송해 보세요."}
        </p>
      )}
      {focus && !graded && (
        <div className="row">
          <strong>{m === 2 ? "조사" : "어미"} {revealed ? "정답 확인" : "빈칸 채우기"}</strong>
          <button
            className="focus-hint"
            aria-pressed={revealed}
            onClick={() => {
              reveal(!revealed);
              show(true);
            }}
          >
            <Lightbulb />
            {revealed ? "다시 가리기" : "힌트"}
          </button>
        </div>
      )}
      {prompt && <div className="verse">{prompt}</div>}
      {neighbor && other && (
        <div>
          <b>
            {label(other.id)} · 유사도 {Math.round(neighbor.score * 100)}%
          </b>
          <p className="verse">
            {Array.from(other.text).map((c, i) =>
              neighbor.diffs.some((d) => d.actualIndex === i) ? (
                <mark key={i}>{c}</mark>
              ) : (
                c
              ),
            )}
          </p>
          <small>공통 구간　{neighbor.common}</small>
        </div>
      )}
      {read ? (
        <button
          className="primary"
          onClick={() => {
            save({
              ...state,
              progress: {
                ...state.progress,
                [id]: updateProgress(p, "read"),
              },
            });
            select(1);
          }}
        >
          읽기 완료 · 청킹으로
        </button>
      ) : (
        <>
          {!graded && submitted && (
            <div className="stack"><strong>제출 완료</strong><p>{answer}</p></div>
          )}
          {!graded && !submitted && (
            <>
              {practice && (
                <div className="row">
                  <div className="feedback" role="group" aria-label="연습 방식">
                    <button
                      aria-pressed={live}
                      onClick={() => {
                        if (answer.trim()) assistance.current.live = true;
                        check(true);
                        if (answer) show(true);
                      }}
                    >
                      실시간 체크
                    </button>
                    <button
                      aria-pressed={!live}
                      onClick={() => {
                        if (live && answer) show(true);
                        check(false);
                      }}
                    >
                      테스트
                    </button>
                  </div>
                  {!focus && <button
                    className="hold"
                    aria-label="힌트"
                    title="누르는 동안 원문 보기"
                    aria-pressed={held}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      if (
                        e.currentTarget.hasPointerCapture(e.pointerId) ||
                        e.isTrusted
                      )
                        e.currentTarget.setPointerCapture(e.pointerId);
                      peek();
                    }}
                    onPointerUp={() => hold(false)}
                    onPointerCancel={() => hold(false)}
                    onLostPointerCapture={() => hold(false)}
                    onBlur={() => hold(false)}
                    onKeyDown={(e) => {
                      if (e.key === " " || e.key === "Enter") {
                        e.preventDefault();
                        peek();
                      }
                    }}
                    onKeyUp={() => hold(false)}
                  >
                    <Lightbulb />
                    힌트
                  </button>}
                </div>
              )}
              {whole && (
                <small>
                  한 줄에 한 절씩 입력하세요. 경계가 불분명하거나 순서가 맞지
                  않으면 숙련도에 반영하지 않습니다.
                </small>
              )}
              {quiz && (
                <small>
                  시험이 끝나면 정답이 공개됩니다. 이 화면을 떠나면 시험이
                  종료됩니다.
                </small>
              )}
              <Answer
                truth={text}
                value={answer}
                live={practice && live}
                whole={whole}
                line={whole ? chapter.indexOf(id) : undefined}
                set={enter}
                composing={composing}
                compose={compose}
              />
              {practice && (
                <div className="row">
                  <button onClick={dictate}>
                    <Mic />
                    음성 입력
                  </button>
                  <small>{focus ? "빈칸을 포함해 성구 전체를 입력하세요." : "띄어쓰기 제외 · 힌트를 누르는 동안 원문 보기"}</small>
                </div>
              )}
              <div className="row">
                <select
                  aria-label="자기 평가"
                  value={confidence}
                  onChange={(e) => rate(+e.target.value)}
                >
                  <option value={0}>내 확신도</option>
                  <option value={1}>불확실</option>
                  <option value={2}>보통</option>
                  <option value={3}>확실</option>
                </select>
                <button onClick={() => set("")}>지우기</button>
              </div>
              <button
                className="primary"
                disabled={!answer.trim() || composing}
                onClick={submit}
              >
                {quiz ? "제출" : "채점하기"}
                <ArrowRight />
              </button>
            </>
          )}
          {graded &&
            (quiz ? (
              <>
                <h3>
                  시험 결과 · {batch.filter((a) => a.g.pass).length} /{" "}
                  {batch.length}
                </h3>
                {batch.map((a) => (
                  <details key={a.index}>
                    <summary>
                      {label(a.id)} {a.g.pass ? "✓" : "✗"}
                    </summary>
                    <Result g={a.g} hint={false} />
                    <p className="verse">{book[IDS.indexOf(a.id)].text}</p>
                  </details>
                ))}
                <button onClick={() => select(6)}>시험 마치기</button>
              </>
            ) : (
              <>
                <Result
                  g={
                    combined ||
                    grade(truth, answer, style)
                  }
                  hint={aided}
                />
                {confidence === 3 &&
                  !grade(truth, answer, style).pass && (
                    <p>
                      확신한 표현에서 차이가 났습니다. 틀린 부분부터 소리 내어
                      읽어 보세요.
                    </p>
                  )}
                {combined && (
                  <p>
                    누락 {combined.missing.join(", ") || "없음"} · 중복{" "}
                    {combined.duplicates.join(", ") || "없음"} · 순서 변경{" "}
                    {combined.outOfOrder.join(", ") || "없음"}{" "}
                    {combined.ambiguous && "· 경계 확인 필요"}
                  </p>
                )}
                {!focus && <p className="verse">{truth}</p>}
                <button
                  className="primary"
                  onClick={() => select(whole ? 14 : 6)}
                >
                  힌트 없이 다시 암송
                </button>
                {m >= 1 && m < 6 && (
                  <button onClick={() => select(m + 1)}>
                    다음 단계 · {modes[m + 1]}
                  </button>
                )}

              </>
            ))}
        </>
      )}
    </>}
    </section>
  );
}
