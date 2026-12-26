import { useState } from "react";
import { IDS, seoulDate, type Plan } from "../engine";
import { courses, label, planSchema } from "../lib/state";
const ends = ["2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31"];
export default function Planner({
  plan,
  save,
}: {
  plan: Plan;
  save: (p: Plan) => void;
}) {
  const [p, set] = useState(plan),
    [error, say] = useState("");
  const regular = p.type === "regular";
  function patch(changes: Partial<Plan>) {
    set({ ...p, ...changes });
  }
  const days = p.weekdays || [1, 2, 3, 4];
  return (
    <section className="card stack">
      <h2>나의 학습 계획</h2>
      <label>
        학습 과정
        <select
          value={p.type}
          onChange={(e) =>
            set(
              e.target.value === "regular"
                ? { type: "regular" }
                : {
                    type: e.target.value as Plan["type"],
                    minutes: p.minutes || 30,
                    start: seoulDate(),
                    end: seoulDate(Date.now() + 90 * 86400000),
                    weekdays: [...days],
                  },
            )
          }
        >
          {Object.entries(courses).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {regular ? (
        <>
          <small>2027년 1월 1일 시작 · 3분기에는 11장을 집중 복습합니다.</small>
          <div className="fields">
            {ends.map((date, i) => (
              <label key={i}>
                {i + 1}분기 목표일
                <input
                  type="date"
                  value={p.milestones?.[i] || date}
                  onChange={(e) =>
                    patch({
                      milestones: (p.milestones || ends).map((d, j) =>
                        i === j ? e.target.value : d,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <div className="fields">
          {(["start", "end"] as const).map((k) => (
            <label key={k}>
              {k === "start" ? "시작일" : "목표일"}
              <input
                type="date"
                value={p[k] || ""}
                onChange={(e) => patch({ [k]: e.target.value })}
              />
            </label>
          ))}
          {(["from", "to"] as const).map((k) => (
            <label key={k}>
              {k === "from" ? "시작 성구" : "마지막 성구"}
              <select
                value={p[k] || (k === "from" ? "1:1" : "22:21")}
                onChange={(e) => patch({ [k]: e.target.value })}
              >
                {IDS.map((x) => (
                  <option key={x} value={x}>
                    {label(x)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <label>
        하루 공부 시간 (분)
        <input
          type="number"
          min={1}
          max={600}
          value={p.minutes ?? 30}
          onChange={(e) => patch({ minutes: +e.target.value })}
        />
      </label>
      <div>신규 학습 · 주 {days.length}일</div>
      <div className="week">
        {[1, 2, 3, 4, 5, 6, 0].map((n) => (
          <button
            key={n}
            aria-pressed={days.includes(n)}
            onClick={() =>
              patch({
                weekdays: days.includes(n)
                  ? days.filter((v) => v !== n)
                  : [...days, n],
              })
            }
          >
            {"일월화수목금토"[n]}
          </button>
        ))}
      </div>
      {regular && !p.weekdays && (
        <small>금요일 누적 시험 · 토요일 보충 · 일요일 휴식</small>
      )}
      {(["exams", "rest"] as const).map((k) => (
        <label key={k}>
          {k === "exams" ? "시험일" : "휴식일"}
          <input
            type="date"
            value=""
            onChange={(e) => {
              if (e.target.value)
                patch({ [k]: [...new Set([...(p[k] || []), e.target.value])] });
            }}
          />
          <span>
            {p[k]?.map((d) => (
              <button
                key={d}
                onClick={() => patch({ [k]: p[k]?.filter((x) => x !== d) })}
              >
                {d} ×
              </button>
            ))}
          </span>
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        onClick={() => {
          if (
            !planSchema.safeParse(p).success ||
            !days.length ||
            p.exams?.some((x) => p.rest?.includes(x))
          )
            return say("기간, 범위, 요일과 시험·휴식일 중복을 확인해 주세요.");
          save(p);
        }}
      >
        계획 저장
      </button>
      <button
        onClick={() => {
          if (confirm("학습 기록을 유지하고 2027년 정규 과정으로 돌아갈까요?"))
            save({ type: "regular" });
        }}
      >
        계획만 초기화
      </button>
    </section>
  );
}
