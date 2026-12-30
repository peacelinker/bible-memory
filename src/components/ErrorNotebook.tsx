import { CheckCircle2, ChevronDown, RotateCcw, BookOpen } from "lucide-react";
import { seoulDate, type Verse } from "../engine";
import { label, type State } from "../lib/state";
import { shown } from "./PracticeTools";
import "./error-notebook.css";

type Errors = State["errors"];
type Detail = Errors[number] & { end: number; located: boolean };
const kind = { delete: "누락", replace: "바꿔 쓴 글자", insert: "추가" };

function position(e: Detail) {
  if (!e.located) return "위치 확인 필요";
  if (e.type === "insert")
    return e.expectedIndex === 0 ? "맨 앞" : e.expectedIndex + "번째 글자 뒤";
  const range = e.end === e.expectedIndex ? "" : "–" + (e.end + 1);
  return e.expectedIndex + 1 + range + "번째 글자";
}

// The grader reports offsets in the original verse, including spaces.
// An insertion sits between characters, even at the very end of the verse.
function review(text: string, errors: Errors) {
  const chars = Array.from(text);
  const wrong = new Set<number>();
  const added = new Set<number>();
  const details: Detail[] = [];
  let latest = 0;
  for (const e of errors.toSorted(
    (a, b) => a.expectedIndex - b.expectedIndex,
  )) {
    const i = e.expectedIndex;
    const extra = e.type === "insert";
    const located = extra
      ? i <= chars.length && e.expected === ""
      : chars[i] === e.expected;
    if (located) (extra ? added : wrong).add(i);
    latest = Math.max(latest, e.at);
    const prev = details.at(-1);
    // Join a missing phrase across spaces the oral grader skipped. Keep
    // separate attempts and insertions at the same offset distinct.
    const gap =
      prev && i > prev.end ? chars.slice(prev.end + 1, i).join("") : "";
    if (
      located &&
      !extra &&
      prev?.located &&
      i > prev.end &&
      (gap === "" || (e.type === "delete" && /^\s+$/.test(gap))) &&
      prev.type === e.type &&
      prev.at === e.at &&
      prev.count === e.count
    ) {
      prev.end = i;
      prev.expected += gap + e.expected;
      prev.actual += e.actual;
    } else {
      details.push({ ...e, end: i, located });
    }
  }
  const passage = [];
  for (let i = 0; i <= chars.length;) {
    if (added.has(i)) {
      passage.push(
        <span
          key={"extra" + i}
          className="extra-letter"
          role="img"
          aria-label="이 위치에 글자를 추가했어요"
        />,
      );
    }
    if (i === chars.length) break;
    const start = i,
      marked = wrong.has(i);
    do {
      i++;
    } while (i < chars.length && !added.has(i) && wrong.has(i) === marked);
    const part = chars.slice(start, i).join("");
    passage.push(marked ? <mark key={start}>{part}</mark> : part);
  }
  return { passage, details, latest };
}

function ErrorVerse({
  verse,
  errors,
  retry,
}: {
  verse: Verse;
  errors: Errors;
  retry: (id: string) => void;
}) {
  const { passage, details, latest } = review(verse.text, errors);
  const name = label(verse.id);
  const date = seoulDate(latest);
  return (
    <article className="card error-verse" aria-labelledby={"ref-" + verse.id}>
      <div className="row">
        <h3 className="inline" id={"ref-" + verse.id}>
          <BookOpen aria-hidden="true" />
          요한계시록 {name}
        </h3>
        <time dateTime={date} aria-label={"최근 오답 " + date}>
          {date.replaceAll("-", ". ")}
        </time>
      </div>
      <p className="verse">{passage}</p>
      {details.some((d) => !d.located) && (
        <small>원문 위치가 맞지 않는 기록은 상세 내역에만 표시했어요.</small>
      )}
      <div className="review-actions">
        <details>
          <summary>
            오답 자세히 <ChevronDown aria-hidden="true" />
          </summary>
          <ul>
            {details.map((e, i) => (
              <li key={i}>
                <div className="inline">
                  <strong>{kind[e.type]}</strong>
                  {e.type === "delete" ? (
                    <b>{shown(e.expected)}</b>
                  ) : e.type === "insert" ? (
                    <del>{shown(e.actual)}</del>
                  ) : (
                    <span>
                      <del>{shown(e.actual)}</del> → <b>{shown(e.expected)}</b>
                    </span>
                  )}
                </div>
                <small>
                  {position(e)}
                  {" · "}
                  {e.count}회 · {seoulDate(e.at)}
                </small>
              </li>
            ))}
          </ul>
        </details>
        <button
          className="primary"
          aria-label={name + " 다시 암송"}
          onClick={() => retry(verse.id)}
        >
          <RotateCcw aria-hidden="true" />
          다시 암송
        </button>
      </div>
    </article>
  );
}

export default function ErrorNotebook({
  book,
  errors,
  retry,
}: {
  book: Verse[];
  errors: Errors;
  retry: (id: string) => void;
}) {
  const groups = new Map<string, Errors>();
  for (const e of errors) {
    const group = groups.get(e.verseId);
    if (group) group.push(e);
    else groups.set(e.verseId, [e]);
  }
  const verses = book.filter((v) => groups.has(v.id));
  return (
    <section className="stack error-notebook">
      <div>
        <h2 className="inline">
          오답 노트 {verses.length > 0 && <span>{verses.length}절</span>}
        </h2>
        {verses.length > 0 && (
          <p className="error-legend">
            <span>
              <em>빨간 밑줄</em>은 틀리거나 빠뜨린 부분이에요.
            </span>
            {errors.some((e) => e.type === "insert") && (
              <span>
                <span
                  className="extra-letter"
                  role="img"
                  aria-label="더하기 표시"
                />
                는 글자를 더 쓴 자리예요.
              </span>
            )}
          </p>
        )}
      </div>
      {!errors.length && (
        <p className="card inline">
          <CheckCircle2 className="ok" /> 아직 교정할 오답이 없습니다.
        </p>
      )}
      {verses.map((v) => (
        <ErrorVerse
          key={v.id}
          verse={v}
          errors={groups.get(v.id)!}
          retry={retry}
        />
      ))}
    </section>
  );
}
