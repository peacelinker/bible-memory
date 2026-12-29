import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { seoulDate, COUNTS } from "../engine";
import { pct, type State } from "../lib/state";
export default function Stats({ s }: { s: State }) {
  const [period, pick] = useState(4);
  const today = seoulDate(),
    d = new Date(today);
  const cutoff = [
    today,
    seoulDate(Date.parse(today) - ((d.getUTCDay() + 6) % 7) * 86400000),
    today.slice(0, 7) + "-01",
    today.slice(0, 5) +
      String(1 + 3 * Math.floor(d.getUTCMonth() / 3)).padStart(2, "0") +
      "-01",
    "",
  ][period];
  const list = s.attempts.filter((a) => seoulDate(a.at) >= cutoff);
  const solo = list.filter((x) => !x.hint),
    ids = [...new Set(list.map((a) => a.verseId))];
  const learned = ids.filter((id) => s.progress[id]?.level >= 3);
  const values = {
    "학습 시간":
      Math.round(list.reduce((v, a) => v + a.seconds, 0) / 60) + "분",
    "시험 성구": ids.length + "절",
    "복습 성구":
      new Set(list.filter((a) => a.review).map((a) => a.verseId)).size + "절",
    "현재 완전 암송": learned.length + "절",
    "평균 문자 정확도": pct(
      list.reduce((v, a) => v + a.accuracy / 100, 0),
      list.length,
    ),
    "힌트 없이 성공한 비율": pct(solo.filter((a) => a.pass).length, solo.length),
    "장기기억 비율": pct(
      learned.filter((id) => s.progress[id].level >= 4).length,
      learned.length,
    ),
  };
  return (
    <section className="card stack">
      <h2>학습 통계</h2>
      <select
        aria-label="통계 기간"
        value={period}
        onChange={(e) => pick(+e.target.value)}
      >
        {["오늘", "이번 주", "이번 달", "이번 분기", "전체"].map((v, i) => (
          <option key={v} value={i}>
            {v}
          </option>
        ))}
      </select>
      <div className="metrics">
        {Object.entries(values).map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <h3>{v}</h3>
          </div>
        ))}
      </div>
      {!list.length ? (
        <p className="notice">
          분석 대기 · 선택한 기간에 암송 시험 기록이 없습니다.
        </p>
      ) : (
        <>
          <h3>장별 시험 성구 수</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={COUNTS.map((_, i) => ({
                장: i + 1,
                성구: ids.filter((id) => id.startsWith(i + 1 + ":")).length,
              }))}
            >
              <XAxis dataKey="장" />
              <YAxis width={30} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="성구" fill="#FACC15" />
            </BarChart>
          </ResponsiveContainer>
          <p>
            오류별 누적 횟수　
            {["insert", "delete", "replace"]
              .map(
                (t, i) =>
                  ["추가", "누락", "치환"][i] +
                  " " +
                  s.errors
                    .filter((e) => e.type === t && seoulDate(e.at) >= cutoff)
                    .reduce((v, a) => v + a.count, 0),
              )
              .join(" · ")}
          </p>
        </>
      )}
    </section>
  );
}
