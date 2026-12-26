import { Answer } from "./Answer";
import { useMemo, useState, useRef, useEffect } from "react";
import { Mic, Lightbulb, ArrowRight } from "lucide-react";
import {
  chunks,
  cloze,
  cues,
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
const modes = [
  "원문 읽기",
  "청킹",
  "조사 집중",
  "어미 집중",
  "빈칸",
  "초성",
  "무단서",
  "유사 성구",
  "오답 집중",
  "무작위 시험",
  "장·절 맞히기",
  "이어 말하기",
  "순방향 연결",
  "역방향 연결",
  "장별 통암송",
  "주간 모의고시",
  "월간 모의고시",
  "분기별 모의고시",
  "전체 404절 시험",
  "기억의 궁전",
];
const shown = (x: string) => (x === " " ? "␣" : x === "\n" ? "↵" : x || "∅");
const names = { insert: "＋ 추가", delete: "− 누락", replace: "↔ 치환" };
export function Result({ g, hint }: { g: Grade; hint: boolean }) {
  return (
    <div className="stack">
      <b className={g.pass ? "ok" : "bad"}>
        {g.pass ? (hint ? "✓ 단서 사용 일치" : "✓ 완전 일치") : "✗ 불일치"} ·{" "}
        {g.accuracy.toFixed(2)}% · 오류 {g.distance}개
      </b>
      {g.errors.slice(0, 80).map((e, i) => (
        <div key={i}>
          {e.expectedIndex + 1}번째 {names[e.type]}　
          <del className="bad">{shown(e.actual)}</del> →{" "}
          <strong className="ok">{shown(e.expected)}</strong>
        </div>
      ))}
      {g.errors.length > 80 && <small>처음 80개 오류 표시</small>}
    </div>
  );
}
export type Run = { ids: string[]; mode: number };
type Props = {
  run: Run;
  book: Verse[];
  state: State;
  save: (s: State) => void;
  begin: (r: Run) => void;
  scope: string[];
};
function speak(set: (s: string) => void) {
  const w = window as any,
    Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Speech)
    return alert(
      "이 브라우저는 음성 인식을 지원하지 않습니다. 직접 입력해 주세요.",
    );
  if (
    !confirm(
      "브라우저가 음성을 외부 서버로 전송할 수 있습니다. 앱은 녹음을 저장하지 않습니다. 조사와 어미 인식 오류를 확인한 뒤 채점하세요.",
    )
  )
    return;
  const r = new Speech();
  r.lang = "ko-KR";
  r.onresult = (e: any) => set(e.results[0][0].transcript);
  r.onerror = () =>
    alert("인식하지 못했습니다. 직접 입력하거나 다시 시도하세요.");
  r.start();
}
export default function Practice({
  run,
  book,
  state,
  save,
  begin,
  scope,
}: Props) {
  const [index, move] = useState(0),
    [answer, set] = useState(""),
    [held, hold] = useState(false),
    [hint, show] = useState(false),
    [ratio, fade] = useState(0.35),
    [graded, finish] = useState(false),
    [batch, add] = useState<{ id: string; g: Grade }[]>([]),
    [live, check] = useState(run.mode === 5),
    [composing, compose] = useState(false);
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
    m = run.mode,
    id = run.ids[index],
    v = book.find((x) => x.id === id)!,
    text = v.text;
  const chapter = IDS.filter((k) => k.split(":")[0] === id.split(":")[0]);
  const whole = m === 14,
    quiz = m >= 15 && m <= 18,
    guess = m === 10,
    read = m === 0 || m === 19;
  const target = whole ? chapter.map((k) => book[IDS.indexOf(k)]) : [v];
  const truth = guess
    ? id
    : whole
      ? target.map((x) => x.text).join("\n")
      : text;
  const style = "oral";
  const practice = !quiz && !whole && !guess && !read;
  const aided = hint || (practice && live) || [1, 2, 3, 4, 5, 7, 8, 10, 11].includes(m);
  const issue = state.errors
    .filter((x) => x.verseId === id && !x.resolved)
    .sort((a, b) => b.count - a.count)[0];
  const neighbor = useMemo(() => {
    if (m !== 7 && !(m === 8 && issue?.count >= 3)) return;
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
    const all = IDS.filter((k) => k.split(":")[0] === key.split(":")[0]);
    let ids =
      key === id && mode >= 1 && mode <= 6 && !quiz
        ? run.ids.slice(index)
        : [key];
    if (mode === 9 || mode === 10)
      ids = [IDS[Math.floor(Math.random() * IDS.length)]];
    if (mode === 12) ids = all;
    if (mode === 13) ids = all.reverse();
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
    if (composing || graded) return;
    const seconds = (Date.now() - started.current) / 1000;
    const g = grade(
      truth,
      guess ? answer.replace(/\s/g, "") : answer,
      guess ? "strict" : style,
    );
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
              ),
            state,
          ),
        );
    } else if (!guess)
      save(record(state, id, modes[m], text, answer, style, aided, seconds));
    if (quiz) {
      add([...batch, { id, g }]);
      if (index + 1 < run.ids.length) {
        next();
        return;
      }
    }
    finish(true);
  }
  function next() {
    set("");
    show(false);
    finish(false);
    hold(false);
    rate(0);
    started.current = Date.now();
    if (index + 1 < run.ids.length) move(index + 1);
    else if (m === 9 || m === 10) select(m);
    else if (m === 13) select(0, id);
    else if (IDS.indexOf(id) < 403)
      begin({ ids: [IDS[IDS.indexOf(id) + 1]], mode: m });
    else select(0, "1:1");
  }
  const p = state.progress[id];
  const cue = () => {
    if (guess || m === 0 || m === 19 || held) return text;
    if (m === 1) return chunks(text).map((c, i) => <mark key={i}>{c}</mark>);
    if (m === 2 || m === 3) {
      const xs = m === 2 ? cues(text).particles : cues(text).endings;
      return (
        <>
          표현 후보 · {xs.join(" / ") || "없음"}
          <br />
          {text.split(/(\s+)/).map((w, i) => {
            const end = xs.find((s) => w.endsWith(s));
            return end ? (
              <span key={i}>
                {w.slice(0, -end.length)}
                <mark>{end}</mark>
              </span>
            ) : (
              w
            );
          })}
        </>
      );
    }
    if (m === 4) return cloze(text, ratio);
    if (m === 5) return initials(text);
    if (m === 7)
      return Array.from(text).map((c, i) =>
        neighbor?.diffs.some((d) => d.expectedIndex === i) ? (
          <mark key={i}>{c}</mark>
        ) : (
          c
        ),
      );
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
    if (m === 11) return chunks(text)[0];
    return null;
  };
  return (
    <section className="card stack">
      <div className="row">
        <h2>
          {guess && !graded
            ? "장·절 맞히기"
            : whole
              ? id.split(":")[0] + "장 통암송"
              : "요한계시록 " + label(id)}
        </h2>
        <small>
          {index + 1} / {run.ids.length} {!guess && " · Lv." + (p?.level || 0)}
        </small>
      </div>
      {!(quiz && index > 0) && (
        <div className="fields">
          <label>
            훈련 방식
            <select value={m} onChange={(e) => select(+e.target.value)}>
              {[5, ...modes.map((_, i) => i).filter((i) => i !== 5)].map(
                (i) => (
                  <option key={i} value={i}>
                    {modes[i]}
                  </option>
                ),
              )}
            </select>
          </label>
          {!guess && !quiz && (
            <label>
              성구 선택
              <select value={id} onChange={(e) => select(m, e.target.value)}>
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
            : "교정한 뒤 무단서로 전체를 다시 암송하세요."}
        </p>
      )}
      {cue() && <div className="verse">{cue()}</div>}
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
        <>
          {m === 19 && (
            <label>
              장소와 묵상 메모
              <textarea
                placeholder="기억을 연결할 장소와 장면을 적어 보세요."
                value={state.notes[id] || ""}
                maxLength={3000}
                onChange={(e) =>
                  save({
                    ...state,
                    notes: { ...state.notes, [id]: e.target.value },
                  })
                }
              />
            </label>
          )}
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
          <button onClick={next}>다음 절</button>
        </>
      ) : (
        <>
          {!graded && (
            <>
              {practice && (
                <div className="row">
                  <div className="feedback" role="group" aria-label="연습 방식">
                    <button
                      aria-pressed={live}
                      onClick={() => {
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
                  <button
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
                  </button>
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
                guess={guess}
                set={set}
                composing={composing}
                compose={compose}
              />
              {practice && (
                <div className="row">
                  <button onClick={() => speak(set)}>
                    <Mic />
                    음성 입력
                  </button>
                  <small>띄어쓰기 제외 · 힌트를 누르는 동안 원문 보기</small>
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
                  <details key={a.id}>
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
                    grade(
                      truth,
                      guess ? answer.replace(/\s/g, "") : answer,
                      guess ? "strict" : style,
                    )
                  }
                  hint={aided}
                />
                {confidence === 3 &&
                  !grade(
                    truth,
                    guess ? answer.replace(/\s/g, "") : answer,
                    guess ? "strict" : style,
                  ).pass && (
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
                <p className="verse">{truth}</p>
                <button
                  className="primary"
                  onClick={() => select(whole ? 14 : 6)}
                >
                  무단서로 다시 암송
                </button>
                {m >= 1 && m < 6 && (
                  <button onClick={() => select(m + 1)}>
                    다음 단계 · {modes[m + 1]}
                  </button>
                )}
                {!whole && <button onClick={next}>다음 성구</button>}
              </>
            ))}
        </>
      )}
    </section>
  );
}
