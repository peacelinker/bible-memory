import { useRef } from "react";
import {
  ArrowRight,
  ChevronDown,
  Download,
  Printer,
  Target,
  CalendarDays,
  ChartColumn,
} from "lucide-react";
import type { Filters, Report, Item, Rate } from "../engine/report-types";
import { seoulDate } from "../engine";
import { label, download } from "../lib/state";
import "./error-report.css";

type Props = {
  data: Report;
  filters: Filters;
  onFilter: (f: Filters) => void;
  openKey: string;
  onOpen: (key: string) => void;
  onTrain: (item: Item) => void;
};
const modes = { test: "힌트 없이 테스트", practice: "연습", all: "전체 방식" };
const periods = [7, 30, 90, 0] as const;
const periodLabel = (n: number) => (n ? "최근 " + n + "일" : "전체 기간");
const chapterLabel = (n: number) => (n ? n + "장" : "전체 장");
const scope = (f: Filters) =>
  [periodLabel(f.days), chapterLabel(f.chapter), modes[f.mode]].join(" · ");
const kindLabel = (k: string) => (k === "수 표현" ? "단수·복수 표현" : k);
const fmt = (n: number) => Number(n.toFixed(1)).toLocaleString("ko-KR");
const percent = (n: number | null) =>
  n === null ? "평가 기록 없음" : fmt(n) + "%";
const change = (n: number) => (n > 0 ? "+" : "") + fmt(n) + "%p";
const info = (data: Report) =>
  [
    ["반복 오답", data.repeated, "곳"],
    ["여러 절의 약점", data.weak, "유형"],
    ["교정 후 재발", data.recurrent, "곳"],
    ["오늘 복습", data.due, "절"],
  ] as const;

// Allowlist only aggregate numbers, never original text, typed fragments or account data.
export function summaryRows(data: Report, filters: Filters) {
  return [
    ["천국고시 오답 분석", scope(filters), "서울 기준", data.today],
    [
      "시도별 기록 시작",
      data.since === null ? "기록 없음" : seoulDate(data.since),
    ],
    ["제출 수", data.attempts],
    ...info(data).map(([name, value, unit]) => [name, value, unit]),
    [
      "유형",
      "오류",
      "평가 기회",
      "오류율(%)",
      "오답 일수",
      "평가 일수",
      "오답 성구 수",
      "직전 대비(%p)",
    ],
    ...data.rates.map((r) => [
      kindLabel(r.kind),
      r.errors,
      r.opportunities,
      r.rate ?? "",
      r.days,
      r.evaluatedDays,
      r.verses,
      r.change ?? "",
    ]),
    ["입력 차이", "건수"],
    ...data.operations.map((o) => [o.name, o.count]),
    ...(!filters.days
      ? [
          ["월", "오류", "평가 기회", "오류율(%)"],
          ...data.months.map((m) => [
            m.month,
            m.errors,
            m.opportunities,
            m.rate ?? "",
          ]),
        ]
      : []),
  ];
}

function FilterBar({
  filters: f,
  onFilter,
  onOpen,
}: Pick<Props, "filters" | "onFilter" | "onOpen">) {
  const update = (v: Partial<Filters>) => {
    onOpen("");
    onFilter({ ...f, ...v });
  };
  return (
    <div className="er-filters">
      <label>
        분석 기간
        <select
          value={f.days}
          onChange={(e) =>
            update({ days: Number(e.target.value) as Filters["days"] })
          }
        >
          {periods.map((n) => (
            <option value={n} key={n}>
              {periodLabel(n)}
            </option>
          ))}
        </select>
      </label>
      <label>
        장 선택
        <select
          value={f.chapter}
          onChange={(e) => update({ chapter: Number(e.target.value) })}
        >
          {Array.from({ length: 23 }, (_, i) => (
            <option value={i} key={i}>
              {chapterLabel(i)}
            </option>
          ))}
        </select>
      </label>
      <label>
        학습 방식
        <select
          value={f.mode}
          onChange={(e) => update({ mode: e.target.value as Filters["mode"] })}
        >
          {Object.entries(modes).map(([mode, title]) => (
            <option value={mode} key={mode}>
              {title}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
function passage(item: Item, preview = false) {
  const { verse, start, end } = item,
    chars = Array.from(verse.text);
  if (start < 0 || end < start || end > chars.length)
    return <span>위치 확인 필요</span>;
  const from = preview ? Math.max(0, start - 8) : 0,
    to = preview ? Math.min(chars.length, end + 8) : chars.length;
  return (
    <>
      {from > 0 ? "…" : ""}
      {chars.slice(from, start).join("")}
      {start === end ? (
        <span className="er-plus" role="img" aria-label="글자 추가 위치" />
      ) : (
        <mark>{chars.slice(start, end).join("")}</mark>
      )}
      {chars.slice(end, to).join("")}
      {to < chars.length ? "…" : ""}
    </>
  );
}
function Difference({
  expected,
  actual,
  operation,
}: Pick<Item, "actual" | "expected"> & { operation: string }) {
  return (
    <span className="er-pair">
      <b>{operation === "추가" ? "추가" : expected || "원문 확인"}</b>
      <ArrowRight aria-hidden />
      <span>{operation === "누락" ? "누락" : actual || "입력 미보관"}</span>
    </span>
  );
}
function elapsed(today: string, at: number) {
  const days = (Date.parse(today) - Date.parse(seoulDate(at))) / 86400000;
  return days > 0 ? days + "일 전" : "오늘";
}
function Trend({ data, filters }: { data: Report; filters: Filters }) {
  const changes = data.rates.filter(
    (r): r is Rate & { change: number } => r.change !== null,
  );
  return (
    <section className="card er-section">
      <h3>변화 추이</h3>
      {filters.days ? (
        <>
          <small>
            직전 {filters.days}일과 비교한 오류율 차이입니다. 값이 내려가면 같은
            유형에서 틀리는 비율이 줄어든 거예요.
          </small>
          {!changes.length ? (
            <p>비교할 기록이 더 필요해요.</p>
          ) : (
            changes.map((r) => (
              <div key={r.kind} className="er-line">
                <b>{kindLabel(r.kind)}</b>
                <span>
                  {percent(r.rate)}　
                  <strong
                    className={r.change < 0 ? "ok" : r.change > 0 ? "bad" : ""}
                  >
                    {change(r.change)}
                  </strong>
                </span>
              </div>
            ))
          )}
        </>
      ) : (
        <>
          <small>
            월별로 분류 가능한 표현의 오류 수와 평가 기회를 비교해요.
          </small>
          {!data.months.length ? (
            <p>비교할 기록이 더 필요해요.</p>
          ) : (
            data.months.map((m) => (
              <div className="er-line" key={m.month}>
                <b>{m.month}</b>
                <span>
                  {m.errors} / {m.opportunities} · {percent(m.rate)}
                </span>
              </div>
            ))
          )}
        </>
      )}
    </section>
  );
}
function Train({ item, onTrain }: { item: Item; onTrain: Props["onTrain"] }) {
  return (
    <button className="primary" onClick={() => onTrain(item)}>
      바로 연습 <ArrowRight aria-hidden />
    </button>
  );
}

const clock = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function RecordRow({
  item,
  open,
  toggle,
  onTrain,
  today,
}: {
  item: Item;
  open: boolean;
  toggle: () => void;
  onTrain: Props["onTrain"];
  today: string;
}) {
  const old = item.status === "이전 누적 기록";
  const canLocate =
    item.start >= 0 &&
    item.end >= item.start &&
    item.end <= Array.from(item.verse.text).length;
  return (
    <article className="er-record">
      <button className="er-disclosure" aria-expanded={open} onClick={toggle}>
        <span className="er-line">
          <b>
            {label(item.verse.id)} · {kindLabel(item.kind)}
          </b>
          <small>
            {item.count}회{!old && " · " + item.days + "일"}
          </small>
        </span>
        <span className="er-text">{passage(item, true)}</span>
        <span className="er-meta">
          {old
            ? "마지막 오답 " + seoulDate(item.last)
            : item.status + " · 마지막 오답 " + elapsed(today, item.last)}
        </span>
        <ChevronDown aria-hidden />
      </button>
      {open && (
        <div className="er-detail">
          <p className="verse">{canLocate ? passage(item) : item.verse.text}</p>
          <div className="er-line">
            <span>{item.operation}</span>
            <Difference
              actual={item.actual}
              operation={item.operation}
              expected={item.expected}
            />
          </div>
          {!old && (
            <small>
              마지막 오답 {seoulDate(item.last)}
              {item.repeat ? " · 여러 날 반복" : ""}
              {item.recurrent ? " · 재발 이력 있음" : ""}
            </small>
          )}
          {item.history.length > 0 && (
            <div className="er-history">
              <strong>최근 평가</strong>
              {item.history.map((h, i) => (
                <div key={i} className="er-line">
                  <small>
                    {seoulDate(h.at)} {clock.format(h.at)}
                    <br />
                    {h.mode} · {h.source} · {h.hint ? "힌트 사용" : "힌트 없음"}
                  </small>
                  <b className={h.pass ? "ok" : "bad"}>
                    {h.pass ? "일치" : h.operation || "오답"}
                    {!h.pass && h.actual ? " · " + h.actual : ""}
                  </b>
                </div>
              ))}
            </div>
          )}
          {canLocate && <Train item={item} onTrain={onTrain} />}
        </div>
      )}
    </article>
  );
}

const pageSize = 8;
export default function ErrorReport({
  data,
  filters,
  onFilter,
  openKey,
  onOpen,
  onTrain,
}: Props) {
  const state = new URLSearchParams(openKey);
  const kind = state.get("kind"),
    itemKey = state.get("item");
  const match = state.get("confusion");
  // A new attempt can change the order of items while the drill is open.
  // This selection stays in React state only; never add it to the URL.
  const pairKey = (c: Report["confusions"][number]) =>
    JSON.stringify([c.operation, c.expected, c.actual]);
  const confusion =
    match === null ? null : data.confusions.find((c) => pairKey(c) === match);
  const detailRef = useRef<HTMLElement>(null);
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(openKey);
    for (const [k, v] of Object.entries(changes))
      if (v) next.set(k, v);
      else next.delete(k);
    onOpen(next.toString());
  };
  const show = (keys: Record<string, string>) => {
    update({ kind: "", item: "", confusion: "", items: "", ...keys });
    requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: "start" });
    });
  };
  const items = kind
    ? data.items.filter((i) => i.kind === kind)
    : confusion
      ? data.items.filter((i) => confusion.keys.includes(i.key))
      : data.items;
  const rows = (list: Item[], section: string) => {
    const count = Math.max(
      pageSize,
      Number(state.get(section)) || 0,
      list.findIndex((i) => i.key === itemKey) + 1,
    );
    return (
      <>
        {list.slice(0, count).map((item) => (
          <RecordRow
            key={item.key}
            item={item}
            open={item.key === itemKey}
            toggle={() =>
              update({ item: itemKey === item.key ? "" : item.key })
            }
            today={data.today}
            onTrain={onTrain}
          />
        ))}
        {list.length > count && (
          <button
            onClick={() => update({ [section]: String(count + pageSize) })}
          >
            더 보기 · {list.length - count}곳 남음
          </button>
        )}
      </>
    );
  };
  const recorded = data.rates.filter((r) => r.opportunities || r.errors);
  const empty = data.rates.filter((r) => !r.opportunities && !r.errors);
  const first = data.since !== null ? seoulDate(data.since) : null;
  const pairLimit = Number(state.get("pairs")) || pageSize;
  return (
    <div className="stack error-report">
      <section className="card er-section">
        <FilterBar filters={filters} onFilter={onFilter} onOpen={onOpen} />
        <div className="er-print">
          천국고시 · 오답 분석 보고서
          <br />
          {scope(filters)} · {data.today} 서울 기준
        </div>
        <div className="er-line">
          <h3>한눈에 보는 요약</h3>
          <small>제출 {data.attempts}회</small>
        </div>
        <dl className="er-totals">
          {info(data).map(([name, n, unit]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {n}
                <span>{unit}</span>
              </dd>
            </div>
          ))}
        </dl>
        <small className="er-caption">
          <CalendarDays aria-hidden />
          {first
            ? "시도별 기록 시작 " + first + " · 서울 기준"
            : "첫 제출부터 시도별 기록이 쌓입니다."}
        </small>
        {!data.attempts && (
          <p className="er-empty">
            선택한 범위에 평가 기록이 없어요.{" "}
            {filters.mode === "test"
              ? "‘힌트 없이 암송’에서 한 절을 끝까지 테스트해 보세요."
              : "다른 기간이나 학습 방식을 선택해 보세요."}
          </p>
        )}
        {!data.attempts &&
          filters.mode === "test" &&
          data.sources.some((s) => s.count > 0) && (
            <button
              className="er-private"
              onClick={() => {
                onOpen("");
                onFilter({ ...filters, mode: "practice" });
              }}
            >
              연습 기록 보기 <ArrowRight aria-hidden />
            </button>
          )}
        {data.sources.length > 0 && (
          <details
            open={state.has("sources")}
            onToggle={(e) => {
              if (e.currentTarget.open !== state.has("sources"))
                update({ sources: e.currentTarget.open ? "1" : "" });
            }}
          >
            <summary>학습 방식별 제출 내역</summary>
            <small>선택한 기간과 장의 모든 학습 방식입니다.</small>
            {data.sources.map((s) => (
              <div className="er-line" key={s.name}>
                {s.name}
                <b>{s.count}회</b>
              </div>
            ))}
          </details>
        )}
        {data.excluded > 0 && (
          <small>
            위치 확인 필요 · 위치가 모호하거나 분석 버전이 다른 {data.excluded}
            건에서 불확실한 부분을 분류에서 제외했어요.
          </small>
        )}
      </section>
      <section className="card er-section er-priority">
        <h3 className="inline">
          <Target aria-hidden />
          오늘 먼저 연습할 표현
        </h3>
        {!data.recommendations.length ? (
          <p>
            지금 추천할 표현이 없어요. 여러 날에 걸쳐 다시 암송하면 반복해서
            틀리는 부분을 확인할 수 있어요.
          </p>
        ) : (
          data.recommendations.map((item, i) => (
            <div className="er-practice" key={item.key}>
              <div>
                <strong>
                  <span className="er-index">{i + 1}</span>
                  {label(item.verse.id)} · {kindLabel(item.kind)}
                </strong>
                <p className="er-text">{passage(item, true)}</p>
                <small>
                  {item.status === "이전 누적 기록" ? "이전 누적 기록 · " : ""}
                  {item.reason}
                </small>
              </div>
              <Train item={item} onTrain={onTrain} />
            </div>
          ))
        )}
      </section>
      <section className="card er-section">
        <h3 className="inline">
          <ChartColumn aria-hidden />
          유형별 분석
        </h3>
        <small>
          오류 수 / 평가 기회 · 오답을 낸 일수입니다. 막대를 누르면 해당 오답이
          있는 절로 이동해요.
        </small>
        {recorded.map((r) => (
          <button
            key={r.kind}
            className="er-bar"
            disabled={!r.errors}
            aria-pressed={kind === r.kind}
            onClick={() => show({ kind: r.kind })}
          >
            <span className="er-line">
              <b>{kindLabel(r.kind)}</b>
              <strong>
                {r.rate === null ? r.errors + "건" : percent(r.rate)}
              </strong>
            </span>
            {r.rate !== null && (
              <span className="er-track" aria-hidden>
                <span style={{ width: r.rate + "%" }} />
              </span>
            )}
            <span className="er-line">
              <small>
                {r.rate === null
                  ? "횟수만 집계"
                  : r.errors + " / " + r.opportunities}{" "}
                · 오답 {r.days}일
              </small>
              {r.rate !== null && (
                <small className={r.weak ? "er-weak" : ""}>
                  {!r.sufficient
                    ? "기록 부족"
                    : r.weak
                      ? "여러 절의 약점"
                      : r.verses === 1
                        ? "집중 연습 구간"
                        : ""}
                </small>
              )}
            </span>
          </button>
        ))}
        {empty.length > 0 && (
          <div className="er-empty">
            <b>평가 기록 없음</b>
            <p>{empty.map((r) => kindLabel(r.kind)).join(" · ")}</p>
          </div>
        )}
        <details
          open={state.has("method")}
          onToggle={(e) => {
            if (e.currentTarget.open !== state.has("method"))
              update({ method: e.currentTarget.open ? "1" : "" });
          }}
        >
          <summary>유형과 오류율 계산 방법</summary>
          <p>
            검토한 표현이 실제 평가된 횟수에 비해 몇 번 틀렸는지 계산해요. 한
            번에 한 표현을 여러 글자 틀려도 한 번으로 셉니다. 구간 전체를
            빠뜨렸다면 그 안의 개별 표현은 평가에서 제외해요.
          </p>
          <p>
            평가 10회와 서로 다른 평가일 2일을 채운 뒤 여러 절에서 반복되는
            유형만 약점 후보로 봅니다. 같은 자리에서 서로 다른 날에 두 번 이상
            틀리면 반복 오답으로 표시해요.
          </p>
          <p>
            검토한 일부 위치만 집계합니다. 단수와 복수는 표지가 분명하고 검토된
            경우만 분류합니다. ‘들’이 없다고 단수로 보지 않아요. 불확실한 표현은
            판단을 보류합니다.
          </p>
        </details>
        <h4>입력 차이</h4>
        <div className="er-ops">
          {data.operations.map((o) => (
            <span key={o.name}>
              {o.name} <b>{o.count}건</b>
            </span>
          ))}
        </div>
        <small>
          누락·추가·바꿔 쓰기는 같은 오답을 입력 방식에 따라 센 값이에요. 유형별
          오류와 겹칠 수 있어요.
        </small>
      </section>
      <section className="card er-section er-private">
        <h3>자주 헷갈리는 표현</h3>
        {data.confusions.length ? (
          <>
            <small>
              원문 → 내 입력 순서입니다. 항목을 누르면 해당 절을 확인할 수
              있어요.
            </small>
            {data.confusions.slice(0, pairLimit).map((c) => (
              <button
                key={pairKey(c)}
                className="er-confusion"
                aria-pressed={confusion === c}
                onClick={() => show({ confusion: pairKey(c) })}
              >
                <Difference {...c} />
                <small>{c.count}회</small>
              </button>
            ))}
            {data.confusions.length > pairLimit && (
              <button
                onClick={() => update({ pairs: String(pairLimit + pageSize) })}
              >
                표현 더 보기
              </button>
            )}
          </>
        ) : (
          <p>비교할 표현이 아직 없어요.</p>
        )}
      </section>
      <section
        ref={detailRef}
        className="card er-section er-private"
        tabIndex={-1}
        aria-label="상세 내역"
      >
        <div className="er-line">
          <h3>상세 내역</h3>
          {(kind || confusion) && (
            <button onClick={() => show({})}>전체 보기</button>
          )}
        </div>
        {kind && (
          <b>
            {kindLabel(kind)} · {items.length}곳
          </b>
        )}
        {confusion && <Difference {...confusion} />}
        {items.length ? (
          <>
            <small>
              표현을 누르면 성구 전체와 최근 평가 내역이 열립니다. 빨간 밑줄은
              틀리거나 빠뜨린 부분, ＋는 글자를 더 쓴 위치예요.
            </small>
            {rows(items, "items")}
          </>
        ) : (
          <p>선택한 범위에 오답이 없어요.</p>
        )}
      </section>
      <Trend data={data} filters={filters} />
      {data.legacy.length > 0 && (
        <section className="card er-section er-private">
          <h3>이전 누적 기록</h3>
          <small>
            선택한 장에서 아직 교정하지 않은 이전 기록입니다. 기간과 학습 방식은
            적용되지 않으며, 시도별 오류율과 재발 분석에서는 제외했어요.
          </small>
          {rows(data.legacy, "legacy")}
        </section>
      )}
      <div className="er-actions">
        <button
          onClick={() => download("오답분석", summaryRows(data, filters))}
        >
          <Download aria-hidden />
          요약 CSV
        </button>
        <button onClick={() => window.print()}>
          <Printer aria-hidden />
          인쇄
        </button>
      </div>
    </div>
  );
}
