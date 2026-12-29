import { useId, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import {
  difficulties,
  type PracticeChoice,
  type StudyOptions,
  features,
  habits,
  reasons,
  references,
  studySteps,
  topics,
} from "./guideContent";
import type { Segment } from "../engine/segments";
import "./chunk-guide.css";

type Example = { text: string; parts: Segment[] };
type Props = StudyOptions & {
  step: number;
  example?: Example;
  onStart: () => void;
  onPractice?: (choice: PracticeChoice) => void;
};
type PracticeProps = Pick<Props, "multiple" | "onPractice">;

function Introduction({ example }: { example?: Example }) {
  return (
    <>
      <p>분명히 여러 번 읽었는데 막상 외우려고 하면 생각이 나지 않으시나요?</p>
      <p>
        앞부분은 잘 외워지는데 뒷부분이 흐려지거나, 비슷한 성구가 서로 섞여
        혼란스러우신가요?
      </p>
      <p>
        이럴 때는 기억해야 할 말씀을 어떻게 나누고, 어떻게 연결하여 연습하는지가
        중요합니다.
      </p>
      <p>
        청킹 학습법은 긴 말씀을 의미 있는 작은 단위로 나누어 익히고, 다시 하나의
        흐름으로 연결하여 암송하도록 돕는 학습 방법입니다.
      </p>
      <h5>전화번호를 떠올려 보세요</h5>
      <div className="guide-phone">
        <span>01000000000</span>
        <span aria-hidden="true">↓</span>
        <span>
          <b>010</b> <b>0000</b> <b>0000</b>
        </span>
      </div>
      <p>
        같은 숫자도 몇 묶음으로 나누면 어디까지 말했는지 짚기 쉽지요. 잠깐
        정보를 붙들고 처리하는 <b>작업기억</b>에는 한계가 있어요. 서로 관련된
        정보를 익숙한 한 묶음으로 기억하는 방법이 청킹입니다.
      </p>
      <p>
        말씀은 글자 수보다 뜻과 흐름을 따라 나눠요. 누가 무엇을 하는지 살피며
        묶고, 각 묶음의 끝말을 다음 첫마디의 단서로 삼아 보세요.
      </p>
      <h5>요한계시록 1장 1절로 비교하기</h5>
      {example ? (
        <div className="guide-example">
          <figure>
            <figcaption>한 번에 읽기</figcaption>
            <p className="guide-original">{example.text}</p>
          </figure>
          <figure>
            <figcaption>{example.parts.length}구간으로 나누어 읽기</figcaption>
            <ol>
              {example.parts.map((s, j) => (
                <li key={s.start}>
                  <b>{j + 1}</b>
                  <span className="guide-piece">{s.text}</span>
                </li>
              ))}
            </ol>
          </figure>
        </div>
      ) : (
        <p className="guide-callout">
          지금은 예시 본문을 숨겼습니다. 현재 연습이나 시험을 마친 뒤, 자유
          연습에서 모든 구간이 보이고 답안이 비어 있을 때 비교해 보세요.
        </p>
      )}
      <p>
        번호는 잠시 빌리는 길잡이예요. 마지막에는 구간을 이어서 성구 전체를 원문
        그대로 암송해 보세요.
      </p>
    </>
  );
}

function Sequence({ reverse = false }: { reverse?: boolean }) {
  const order = [1, 2, 3, 4];
  return (
    <figure
      className="guide-sequence"
      data-direction={reverse ? "reverse" : "forward"}
    >
      <figcaption>
        {reverse ? "역방향" : "순방향"}{" "}
        <span>{reverse ? "앞에 더하기" : "뒤에 더하기"}</span>
      </figcaption>
      {order.map((round) => {
        const row = reverse ? order.slice(-round) : order.slice(0, round);
        const added = reverse ? row[0] : round;
        return (
          <div
            data-round={round}
            key={round}
            role="img"
            aria-label={
              round +
              "차, " +
              added +
              "번을 더해 " +
              row.join(", ") +
              "번 순으로 암송"
            }
          >
            {row.map((k) => (
              <b key={k} style={{ gridColumn: k }} data-new={added === k}>
                {k}
              </b>
            ))}
          </div>
        );
      })}
    </figure>
  );
}

function Benefits() {
  return (
    <>
      <ol className="guide-list">
        {reasons.map(([title, body]) => (
          <li key={title}>
            <h5>{title}</h5>
            <p>{body}</p>
          </li>
        ))}
      </ol>
      <details className="guide-sources">
        <summary>학습 원리와 참고 연구</summary>
        <p>
          문장을 다시 읽는 연습은 당장 기억하는 데 유리할 때도 있어요. 글을 읽고
          기억해 내는 실험에서는 시간이 지난 뒤의 회상에 인출 연습이 도움이
          됐습니다. 적절한 복습 간격은 기억해야 하는 기간에 따라 달라질 수
          있어요.
        </p>
        <p>
          아래 자료는 일반적인 기억과 학습에 관한 연구입니다. 천국고시 자체나
          특정 반복 횟수의 효과를 검증한 연구는 아닙니다.
        </p>
        {references.map(([topic, authors, url]) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer">
            {topic} · {authors} <span className="sr-only">새 탭에서 열기</span>
          </a>
        ))}
      </details>
    </>
  );
}

function Revelation() {
  return (
    <>
      <h5>긴 문장 속에서 순서 찾기</h5>
      <p>
        요한계시록에는 한 절 안에 여러 행동이 나오거나 다음 절까지 한 장면이
        이어지는 대목이 있어요. 인물과 대상이 바뀌는 곳을 짚고, 무슨 일이
        먼저이고 다음인지 구간별로 떠올려 보세요.
      </p>
      <h5>익숙한 표현일수록 다른 부분 짚기</h5>
      <p>
        예를 들어 2~3장에서는 여러 교회에 전하는 말에 비슷한 표현이 반복돼요.
        공통된 흐름은 기억해도 대상이나 동작, 짧은 조사와 어미가 다른 절과 섞일
        수 있어요. 장·절 번호를 확인하고 서로 다른 짧은 표현부터 가리고 말해
        보세요.
      </p>
      <h5>마지막 구간도 충분히 연습하기</h5>
      <p>
        막힐 때마다 첫머리로 돌아가면 뒷부분은 적게 연습하게 돼요. 오늘은
        끝에서부터 범위를 넓혀 보세요. 읽는 방향은 항상 원문 순서입니다.
      </p>
      <p className="guide-callout">
        22장 404절을 한꺼번에 생각하기보다 오늘 완성할 한 구간을 정하세요.
        ‘완료’ 표시로 익힌 구간을 확인하고 다음 구간을 더하세요. 한 절을
        마쳤다면 전체 시험과 다음 복습까지 챙기세요.
      </p>
    </>
  );
}

function PracticeLink({
  choice,
  multiple,
  onPractice,
  label,
}: PracticeProps & {
  choice: PracticeChoice;
  label: string;
}) {
  if (
    !multiple &&
    (choice === "forward" || choice === "reverse" || choice === "bridge")
  )
    return (
      <p>
        지금은 한 구간이에요. 두 구간 이상인 성구에서 연결 연습을 할 수 있어요.
      </p>
    );
  if (!onPractice || choice === "endings") return null;
  return (
    <button
      type="button"
      className="guide-practice"
      onClick={() => onPractice(choice)}
    >
      {label}
      <ArrowRight aria-hidden="true" />
    </button>
  );
}

const practiceLabels = {
  read: "전체 읽기 시작하기",
  single: "한 구간 연습하기",
  forward: "순방향으로 연습하기",
  reverse: "역방향으로 연습하기",
  bridge: "연결부 연습하기",
  fade: "가리며 연습하기",
  weak: "취약 구간 연습하기",
  recall: "전체 시험 시작하기",
};

function Tools({ multiple, onPractice }: PracticeProps) {
  return (
    <>
      <h5>네 구간을 연결하는 두 가지 방법</h5>
      <p>
        한 줄씩 위에서 아래로 따라오세요. 노란색으로 표시한 구간을 따로 익힌 뒤,
        그 줄의 번호를 왼쪽부터 이어 말합니다.
      </p>
      <div className="guide-diagrams">
        <Sequence />
        <Sequence reverse />
      </div>
      <p className="guide-callout">
        <b>역방향도 3번 다음은 4번이에요.</b> 시작하는 위치만 앞당깁니다. 단어나
        구간을 거꾸로 읽지 않아요.
      </p>
      <h5>내가 막히는 상황을 눌러 보세요</h5>
      <p>
        {onPractice
          ? "설명을 읽고 지금 선택한 성구로 바로 연습할 수 있어요."
          : "진행 중인 학습은 그대로 유지됩니다. 여기서는 방법만 살펴보세요."}
      </p>
      <div className="guide-folds">
        {features.map(
          ({ difficulty, principle, feature, action, practice }, i) => (
            <details key={feature} className="guide-feature">
              <summary>
                <span>{i + 1}</span>
                {difficulty}
              </summary>
              <p>{principle}</p>
              <div>
                <b>연습 방법 · {feature}</b>
                <p>{action}</p>
                <PracticeLink
                  choice={practice}
                  label={practiceLabels[practice]}
                  multiple={multiple}
                  onPractice={onPractice}
                />
              </div>
            </details>
          ),
        )}
      </div>
    </>
  );
}

function Steps({ step, ...options }: StudyOptions & Pick<Props, "step">) {
  const { multiple, reverse } = options;
  return (
    <>
      <div className="guide-callout guide-route">
        <b>
          {!multiple
            ? "한 구간으로 된 성구"
            : reverse
              ? "선택한 연습 · 역방향"
              : "기본 순서 · 순방향"}
        </b>
        <strong>
          {!multiple
            ? "1 → 2 → 6 → 7 → 8"
            : reverse
              ? "2 ↔ 4 → 5 → 6 → 7 → 8"
              : "1 → 2 ↔ 3 → 5 → 6 → 7 → 8"}
        </strong>
        <p>
          {!multiple
            ? "한 구간이면 연결할 곳이 없으므로 3~5단계를 건너뛰어요. 한 구간을 익힌 뒤 단서를 줄여 보세요."
            : reverse
              ? "마지막 구간부터 익혀요. 그 앞 구간을 따로 연습한 뒤, 거기서부터 끝까지 원래 순서로 이어 말하세요."
              : "전체를 읽고 첫 두 구간을 하나씩 익히세요. 그다음에는 새 구간을 따로 외우는 2단계와 처음부터 이어 말하는 3단계를 번갈아 진행해요."}
        </p>
      </div>
      {multiple && !reverse && (
        <p>
          뒷부분이 약하다면 ‘역방향 연결 암송’을 선택하세요. 진행 중에는 ‘학습
          방식 바꾸기’에서 고를 수 있어요. 마지막 구간의 2단계부터 새로 시작해
          2단계와 4단계를 번갈아 진행합니다.
        </p>
      )}
      <div className="guide-folds">
        {studySteps(options).map(({ title, what, why, how, next }, i) => (
          <details key={title} className="guide-step" open={step === i + 1}>
            <summary>
              <span>
                STEP {i + 1}
                {!multiple && i >= 2 && i <= 4
                  ? " · 건너뜀"
                  : i === 3
                    ? " · 선택"
                    : ""}
                {step === i + 1 ? " · 현재" : ""}
              </span>
              {title}
            </summary>
            <p>
              <strong>{what}</strong>
            </p>
            <dl>
              <dt>이유</dt>
              <dd>{why}</dd>
              <dt>연습 방법</dt>
              <dd>{how}</dd>
              <dt>다음으로</dt>
              <dd>{next}</dd>
            </dl>
          </details>
        ))}
      </div>
      <p>
        ‘암송 성공’은 스스로 확인한 결과예요. 부분 채점에서 맞혔거나 실시간
        도움을 받았다면 힌트 없이 전체를 암송한 횟수에는 포함되지 않아요.
      </p>
    </>
  );
}

function Match({ multiple, onPractice }: PracticeProps) {
  return (
    <>
      <p>
        지금 가장 어려운 상황을 고르세요. 연습 도중에는 현재 답안을 유지하도록
        추천 방법만 보여 드립니다.
      </p>
      <div className="guide-folds">
        {difficulties.map(([choice, problem, method, tip]) => (
          <details className="guide-match" key={problem}>
            <summary>{problem}</summary>
            <b>{method}</b>
            <p>{tip}</p>
            <PracticeLink
              choice={choice}
              onPractice={onPractice}
              multiple={multiple}
              label={
                choice === "recall"
                  ? "전체 암송 도전하기"
                  : "이 방법으로 연습하기"
              }
            />
          </details>
        ))}
      </div>
    </>
  );
}

export default function ChunkGuide(props: Props) {
  const { step, onStart, example } = props;
  const [open, setOpen] = useState(false);
  const [active, select] = useState<number | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  function close() {
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
    toggle.current?.scrollIntoView({ block: "nearest" });
  }
  function content(index: number) {
    switch (index) {
      case 0:
        return <Introduction example={example} />;
      case 1:
        return <Benefits />;
      case 2:
        return <Revelation />;
      case 3:
        return <Tools {...props} />;
      case 4:
        return <Steps {...props} />;
      case 5:
        return <Match {...props} />;
      case 6:
        return (
          <ul className="guide-habits">
            {habits.map((t) => (
              <li key={t}>
                <Check aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        );
    }
  }
  return (
    <div className="chunk-guide">
      {step === 0 && (
        <div className="guide-hero">
          <div>
            <h3>긴 말씀도 한 구간씩, 마음에 새기듯</h3>
            <p>
              나누어 기억하고, 연결하여 암송하고, 시간을 두고 다시 떠올리세요.
            </p>
          </div>
          <button type="button" className="primary" onClick={onStart}>
            단계별 청킹 학습 시작
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      )}
      <button
        className="guide-toggle"
        type="button"
        ref={toggle}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <BookOpen aria-hidden="true" />
        청킹 학습 가이드
        <ChevronDown aria-hidden="true" />
      </button>
      <div id={id} hidden={!open}>
        {open && (
          <>
            <div className="guide-topics">
              {topics.map((label, j) => {
                const expanded = active === j;
                const section = id + "-" + j;
                return (
                  <section key={label}>
                    <h4>
                      <button
                        type="button"
                        id={section + "-btn"}
                        aria-controls={section}
                        aria-expanded={expanded}
                        onClick={(e) => {
                          const button = e.currentTarget;
                          select(expanded ? null : j);
                          requestAnimationFrame(() => {
                            if (button.getBoundingClientRect().top < 0)
                              button.scrollIntoView({ block: "start" });
                          });
                        }}
                      >
                        <span aria-hidden="true">{j + 1}</span>
                        {label}
                        <ChevronDown aria-hidden="true" />
                      </button>
                    </h4>
                    <div
                      className="guide-body"
                      id={section}
                      role="region"
                      aria-labelledby={section + "-btn"}
                      hidden={!expanded}
                    >
                      {expanded && content(j)}
                    </div>
                  </section>
                );
              })}
            </div>
            <div className="guide-end">
              {step === 0 && props.onPractice && (
                <button className="primary" type="button" onClick={onStart}>
                  읽고 단계별 연습 시작
                  <ArrowRight aria-hidden="true" />
                </button>
              )}
              <button type="button" onClick={close}>
                <RotateCcw aria-hidden="true" />
                연습으로 돌아가기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
