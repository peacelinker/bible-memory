import { useState, useRef } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { grade, type Grade, type Verse } from "../engine";
import { segments } from "../engine/segments";
import {
  drillRanges,
  type Technique,
  type WeakTarget,
} from "../engine/weak-drill";
import { label, record, recordPart, type State } from "../lib/state";
import { Result } from "./PracticeTools";
import "./weak-drill.css";

type Props = {
  verse: Verse;
  target: WeakTarget;
  state: State;
  save: (s: State) => void;
  onBack: () => void;
};
const methods = { blank: "빈칸", bridge: "연결부", reverse: "역방향" };
const dueDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export default function WeakDrill(props: Props) {
  const { verse, target } = props;
  return (
    <Session
      key={[verse.id, target.start, target.end, target.technique].join(":")}
      {...props}
    />
  );
}

function Session({ verse, target, onBack, save, state }: Props) {
  const { id, text } = verse;
  const parts = segments(text, id);
  const [method, setMethod] = useState<Technique>(
    parts.length === 1 ? "blank" : target.technique,
  );
  const [round, setRound] = useState(0);
  const [input, setInput] = useState("");
  const [score, setScore] = useState<Grade>();
  const [show, reveal] = useState(false);
  const [composing, compose] = useState(false);
  const start = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const steps = drillRanges(text, parts, target, method);
  const whole = round === steps.length;
  const range = steps[round];
  const truth = whole ? text : text.slice(range.start, range.end);
  const next = state.progress[id]?.due;

  function reset(to: number) {
    reveal(false);
    compose(false);
    setInput("");
    setScore(undefined);
    setRound(to);
    start.current = Date.now();
    requestAnimationFrame(() => heading.current?.focus());
  }
  function submit() {
    if (score || composing || !input.trim()) return;
    const result = grade(truth, input, "oral");
    const updated = whole
      ? record(
          state,
          id,
          "약점 전체",
          text,
          input,
          "oral",
          false,
          (Date.now() - start.current) / 1000,
          { source: "test" },
        )
      : recordPart(state, id, text, range.start, range.end, input, {
          source: "drill",
          hint: true,
        });
    setScore(result);
    save(updated);
  }
  const prompt =
    method === "blank"
      ? "가려진 부분만 정확하게 입력해 보세요."
      : method === "reverse"
        ? "마지막 구간부터 범위를 늘려요. 가려진 부분을 원문 순서대로 입력하세요."
        : round === 0
          ? "앞 구간의 마지막 어절과 다음 구간의 첫 어절을 이어서 입력하세요."
          : "이제 빠뜨린 부분이 들어 있는 구간을 연결해서 입력하세요.";
  return (
    <section className="weak-drill card stack" aria-label="약점 집중 훈련">
      <div className="row">
        <button className="link" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          보고서로 돌아가기
        </button>
        <small>약점 집중 훈련</small>
      </div>
      <h2 ref={heading} tabIndex={-1}>
        요한계시록 {label(id)}
      </h2>
      {!steps.length ? (
        <p role="alert">원문의 위치를 확인할 수 없어 훈련을 열 수 없습니다.</p>
      ) : (
        <>
          {whole ? (
            <>
              <h3>전체 암송</h3>
              {!score && (
                <p className="notice">
                  성구를 가렸어요. 이제 힌트 없이 처음부터 끝까지 입력해 보세요.
                </p>
              )}
            </>
          ) : (
            <>
              <div>
                <strong className="drill-focus">{target.kind}</strong>
                <p>{target.reason}</p>
              </div>
              {parts.length > 1 && (
                <div
                  className="drill-methods"
                  role="group"
                  aria-label="연습 방법"
                >
                  {(Object.keys(methods) as Technique[]).map((k) => (
                    <button
                      key={k}
                      disabled={composing}
                      aria-pressed={method === k}
                      onClick={() => {
                        if (k !== method) {
                          setMethod(k);
                          reset(0);
                        }
                      }}
                    >
                      {methods[k]}
                    </button>
                  ))}
                </div>
              )}
              <div className="row">
                <h3>
                  {methods[method]} 연습 · {round + 1}/{steps.length}
                </h3>
                {!score && (
                  <button
                    disabled={composing}
                    onClick={() => reveal(!show)}
                    aria-pressed={show}
                  >
                    {show ? (
                      <EyeOff aria-hidden="true" />
                    ) : (
                      <Eye aria-hidden="true" />
                    )}
                    {show ? "정답 가리기" : "정답 보기"}
                  </button>
                )}
              </div>
              <p className="verse">
                {text.slice(0, range.start)}
                <mark>
                  {show || score ? truth : truth.replace(/\S/gu, "□")}
                </mark>
                {text.slice(range.end)}
              </p>
            </>
          )}
          {!score ? (
            <>
              <label>
                {whole ? "전체 암송 답안" : prompt}
                <textarea
                  key={round}
                  aria-label={whole ? "암송 답안" : "부분 암송 답안"}
                  autoComplete="off"
                  spellCheck={false}
                  rows={whole ? 5 : 2}
                  maxLength={650}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onCompositionStart={() => compose(true)}
                  onCompositionEnd={(e) => {
                    setInput(e.currentTarget.value);
                    compose(false);
                  }}
                />
              </label>
              <button
                className="primary"
                disabled={composing || !input.trim()}
                onClick={submit}
              >
                {whole ? "전체 채점" : "부분 채점"}
              </button>
            </>
          ) : (
            <>
              {whole && <p className="verse">{text}</p>}
              <div role="status">
                {whole ? (
                  <Result g={score} hint={false} />
                ) : (
                  <b className={score.pass ? "ok" : "bad"}>
                    {score.pass
                      ? "✓ 부분 암송 성공"
                      : "틀린 부분을 확인한 뒤 다시 입력해 보세요."}
                  </b>
                )}
              </div>
              {!whole && !score.pass && (
                <p className="drill-entry">내 입력　{input}</p>
              )}
              {whole && score.pass && next !== undefined && (
                <p>다음 복습　{dueDate.format(next)}</p>
              )}
              {whole ? (
                <>
                  <button className="primary" onClick={() => reset(round)}>
                    전체 암송 재도전
                  </button>
                  <button onClick={() => reset(0)}>약점 다시 연습</button>
                </>
              ) : score.pass ? (
                <button className="primary" onClick={() => reset(round + 1)}>
                  {round + 1 === steps.length ? "전체 암송 시작" : "다음 구간"}
                </button>
              ) : (
                <button className="primary" onClick={() => reset(round)}>
                  다시 입력
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
