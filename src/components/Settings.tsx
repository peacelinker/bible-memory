import {
  download,
  empty,
  parseState,
  planSchema,
  type State,
} from "../lib/state";
export default function Settings({
  s,
  save,
}: {
  s: State;
  save: (s: State) => void;
}) {
  return (
    <section className="card stack">
      <h2>설정</h2>
      <label className="inline">
        <input
          type="checkbox"
          checked={s.settings.dark}
          onChange={(e) =>
            save({ ...s, settings: { ...s.settings, dark: e.target.checked } })
          }
        />
        다크 모드
      </label>
      <label>
        본문 크기 {s.settings.size}px
        <input
          type="range"
          min={15}
          max={30}
          value={s.settings.size}
          onChange={(e) =>
            save({ ...s, settings: { ...s.settings, size: +e.target.value } })
          }
        />
      </label>
      <div className="verse">말씀을 마음에 새기다</div>
      <h3>백업과 복원</h3>
      <div className="fields">
        <button onClick={() => download("학습기록", s)}>전체 JSON</button>
        <button
          onClick={() =>
            download("시험", [
              ["성구", "시험", "정확도", "오류", "힌트", "시각"],
              ...s.attempts.map((a) => [
                a.verseId,
                a.mode,
                a.accuracy,
                a.distance,
                a.hint,
                new Date(a.at).toISOString(),
              ]),
            ])
          }
        >
          시험 CSV
        </button>
        <button
          onClick={() =>
            download("오답", [
              ["성구", "위치", "정답", "입력", "횟수", "해결"],
              ...s.errors.map((a) => [
                a.verseId,
                a.expectedIndex + 1,
                a.expected,
                a.actual,
                a.count,
                a.resolved,
              ]),
            ])
          }
        >
          오답 CSV
        </button>
        <button onClick={() => download("학습계획", { plan: s.plan })}>
          계획 JSON
        </button>
      </div>
      <label>
        전체 또는 계획 JSON 가져오기
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              if (file.size > 8000000) throw Error();
              const raw = JSON.parse(await file.text()),
                only = Object.keys(raw).length === 1 && raw.plan;
              const next = only
                ? { ...s, plan: planSchema.parse(raw.plan) }
                : parseState(raw);
              if (
                confirm(
                  (only ? "계획" : "기존 전체 기록") +
                    "을 백업으로 교체할까요?",
                )
              )
                save(next);
            } catch {
              alert("백업 형식, 크기 또는 성구 번호를 확인하세요.");
            }
          }}
        />
      </label>
      <button
        className="danger"
        onClick={() => {
          if (
            confirm("이 계정의 학습 기록, 오답과 개인 메모를 지울까요?") &&
            prompt("삭제하려면 삭제를 입력하세요.") === "삭제"
          )
            save({
              ...empty(),
              settings: { dark: s.settings.dark, size: s.settings.size },
              plan: s.plan,
            });
        }}
      >
        개인 학습 데이터 삭제
      </button>
      <details>
        <summary>서비스 정보</summary>
        <small>성경전서 개역한글판 © 대한성서공회 1961</small>
      </details>
    </section>
  );
}
