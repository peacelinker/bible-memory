import { useState, useEffect, type FormEvent, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  ArrowUpDown,
} from "lucide-react";
import { api } from "../../lib/api";
import { Password } from "../../components/Account";
import { courses } from "../../lib/state";
import { COUNTS } from "../../engine";

const date = (time: string | number) =>
  time
    ? new Date(time).toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "기록 없음";
const time = (n: number) =>
  Math.floor(n / 3600) + "시간 " + Math.floor((n % 3600) / 60) + "분";
const rate = (n: number, total: number) =>
  total ? Math.round((n / total) * 1000) / 10 + "%" : "—";
const acc = (value: number) => (value == null ? "—" : value + "%");
const course = (v: keyof typeof courses) => courses[v] || "미설정";
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "연결 상태를 확인하세요.";
type Input = Record<string, unknown>;
type Item = Record<string, any>;
const actions = {
  suspend: "계정 정지",
  resume: "정지 해제",
  resetPassword: "임시 비밀번호 발급",
  resetPlan: "계획 초기화",
  resetData: "전체 학습 데이터 삭제",
  deleteMember: "회원 영구 삭제",
};
const auditLabels: Record<string, string> = {
  ...actions,
  publish: "공지 등록·수정",
  removeNotice: "공지 삭제",
  bootstrap: "관리자 생성",
  export: "CSV 내보내기",
  login: "로그인",
  changePassword: "비밀번호 변경",
  deleteAccount: "회원 탈퇴",
};
const tabs = ["운영 현황", "회원 관리", "공지 관리", "감사 기록"];
function Remote({
  action,
  params = {},
  children,
}: {
  action: string;
  params?: Input;
  children: (response: any) => ReactNode;
}) {
  const key = JSON.stringify(params);
  const [data, set] = useState<any>(),
    [error, fail] = useState(""),
    [retry, reload] = useState(0);
  useEffect(() => {
    let active = true;
    set(undefined);
    fail("");
    api(action, JSON.parse(key))
      .then((result) => {
        if (active) set(result);
      })
      .catch((e) => {
        if (active) fail(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [key, action, retry]);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => reload(retry + 1)}>다시 시도</button>
      </p>
    );
  return data === undefined ? (
    <p role="status">불러오는 중…</p>
  ) : (
    children(data)
  );
}
function Pager({
  page,
  next,
  go,
}: {
  page: number;
  next: boolean;
  go: (n: number) => void;
}) {
  return (
    <div className="row">
      <button
        aria-label="이전 페이지"
        disabled={!page}
        onClick={() => go(page - 1)}
      >
        <ChevronLeft />
      </button>
      {page + 1}쪽
      <button
        aria-label="다음 페이지"
        disabled={!next}
        onClick={() => go(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
function Stats({ data: d }: { data: Item }) {
  return (
    <>
      <h3>회원 현황</h3>
      <div className="grid">
        {Object.entries({
          "전체 회원": d.members,
          "오늘 학습": d.studiedToday,
          "오늘 접속": d.today,
          "완전 암송 성구": d.lv3,
          "장기기억 성구": d.lv4,
          "최근 7일 활동": d.week,
          "최근 7일 가입": d.new,
          "30일 이상 미접속": d.dormant,
          "계정 정지": d.suspended,
          "총 학습 시간": time(d.seconds),
          "회원당 학습 시간": time(d.avgSeconds),
          "평균 정확도": acc(d.accuracy),
          "기본 완료 · Lv.3+": rate(d.lv3, d.members * 404),
          "장기 암송 · Lv.4+": rate(d.lv4, d.members * 404),
        }).map(([name, value]) => (
          <div className="card stack" key={name}>
            <small>{name}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <h3>분기별 목표 달성률</h3>
      <small>
        전체 일반 회원의 분기별 대상 절 수를 기준으로 합니다. 정지 계정도
        포함합니다.
      </small>
      {[113, 81, 102, 108].map((total, i) => {
        const q = d.quarters[i + 1] || { lv3: 0, lv4: 0 };
        return (
          <div className="stack" key={i}>
            <strong>
              {i + 1}분기 · {total}절
            </strong>
            {[3, 4].map((l) => (
              <label className="row" key={l}>
                Lv.{l}+{" "}
                <progress
                  style={{ maxWidth: "50%" }}
                  max={Math.max(total * d.members, 1)}
                  value={q["lv" + l]}
                />
                {rate(q["lv" + l], total * d.members)}
              </label>
            ))}
          </div>
        );
      })}
    </>
  );
}
function Detail({
  m,
  close,
  refresh,
}: {
  m: Item;
  close: () => void;
  refresh: (msg: string) => void;
}) {
  const [op, choose] = useState<keyof typeof actions>(),
    [busy, wait] = useState(false),
    [err, say] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!op || busy) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (
      !confirm(m.username + " 회원에게 " + actions[op] + " 작업을 실행할까요?")
    )
      return;
    wait(true);
    say("");
    try {
      await api(op, {
        ...values,
        id: m.id,
        confirmed: values.confirmed === "on",
      });
      refresh(actions[op] + " 작업을 완료했습니다.");
    } catch (e) {
      say(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="row">
        <button onClick={close}>
          <ChevronLeft />
          목록
        </button>
        <h3>
          {m.username} · {m.nickname}
        </h3>
      </div>
      <p>
        가입 {date(m.created_at)}
        <br />
        마지막 활동 {date(m.last_active)}
        <br />
        {course(m.course)} · {m.start_date || "기본 시작일"} ~{" "}
        {m.end_date || "기본 종료일"}
      </p>
      <p>
        총 {time(m.seconds)} · {m.attempts}회 · 정확도 {acc(m.accuracy)}
        <br />
        최근 학습 {date(m.recent)}
      </p>
      <div className="grid">
        {[3, 4, 5, 6].map((l) => (
          <div className="card" key={l}>
            Lv.{l}+ <strong>{m["lv" + l]}절</strong>
            <br />
            {rate(m["lv" + l], 404)}
          </div>
        ))}
      </div>
      <Remote action="member" params={{ id: m.id }}>
        {(d) => (
          <>
            <h4>장별 기본 완료 · Lv.3 이상</h4>
            <div className="row" style={{ flexWrap: "wrap" }}>
              {COUNTS.map((total, i) => (
                <small key={i}>
                  {i + 1}장 {d.chapters?.[i + 1] || 0}/{total}
                </small>
              ))}
            </div>
            <p>
              누적 오류 {d.mistakes}회 · 누락 {d.types?.delete || 0} · 추가{" "}
              {d.types?.insert || 0} · 치환 {d.types?.replace || 0}
            </p>
            <h4>최근 학습일</h4>
            {d.days
              ? Object.keys(d.days)
                  .sort()
                  .reverse()
                  .map((day) => (
                    <small key={day}>
                      {day} · {d.days[day]}초
                    </small>
                  ))
              : "학습 기록이 없습니다."}
          </>
        )}
      </Remote>
      {m.role === "user" && (
        <>
          <h4>계정 및 기록 관리</h4>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {(Object.keys(actions) as (keyof typeof actions)[])
              .filter((a) => a !== (m.suspended ? "suspend" : "resume"))
              .map((a) => (
                <button
                  key={a}
                  aria-pressed={op === a}
                  onClick={() => {
                    choose(a);
                    say("");
                  }}
                >
                  {actions[a]}
                </button>
              ))}
          </div>
          {op && (
            <form key={op} className="card stack" onSubmit={submit}>
              <strong>{actions[op]}</strong>
              {op === "resetPlan" && (
                <p>기존 진도는 유지되며 연간 정규 과정으로 전환됩니다.</p>
              )}
              {(op === "resetData" || op === "deleteMember") && (
                <p role="alert">
                  계획, 기록, 메모와 설정이 모두 삭제됩니다. 되돌릴 수 없습니다.
                </p>
              )}
              {op === "resetPassword" && (
                <>
                  <label>
                    <input type="checkbox" required name="confirmed" /> 별도
                    경로로 요청자의 본인 여부를 확인했습니다.
                  </label>
                  <Password
                    name="temporary"
                    label="임시 비밀번호 · 무작위 생성"
                  />
                  <small>
                    안전한 경로로 전달하세요. 다음 로그인에서 반드시 변경해야
                    합니다.
                  </small>
                </>
              )}
              {(op === "deleteMember" || op === "resetPassword") && (
                <label>
                  대상 아이디 재입력
                  <input name="identity" autoComplete="off" required />
                </label>
              )}
              <label>
                작업 사유
                <input
                  name="reason"
                  required
                  minLength={2}
                  maxLength={160}
                  placeholder="개인정보 및 비밀번호 기재 금지"
                />
              </label>
              <Password name="currentPassword" label="관리자 비밀번호 재확인" />
              {err && <p role="alert">{err}</p>}
              <button disabled={busy} className="danger">
                {actions[op]} 실행
              </button>
            </form>
          )}
        </>
      )}
    </>
  );
}
function csv(value: unknown) {
  const text = String(value ?? "");
  return (
    '"' +
    (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
    text.replaceAll('"', '""') +
    '"'
  );
}
async function download(params: Input) {
  const rows = [
    [
      "아이디",
      "닉네임",
      "상태",
      "가입일",
      "최근 활동",
      "과정",
      "총 학습 초",
      "정확도",
      "Lv3 이상",
      "Lv4 이상",
      "Lv5 이상",
      "Lv6 이상",
    ],
  ];
  for (let page = 0; ; page++) {
    const result = await api("members", { ...params, page, export: true });
    for (const m of result.rows)
      rows.push([
        m.username,
        m.nickname,
        m.suspended ? "정지" : "정상",
        date(m.created_at),
        date(m.last_active),
        course(m.course),
        m.seconds,
        acc(m.accuracy),
        m.lv3,
        m.lv4,
        m.lv5,
        m.lv6,
      ]);
    if (!result.rows.length || rows.length > result.count) break;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((row) => row.map(csv).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  a.download = "천국고시-회원현황.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function Members({ refresh }: { refresh: (msg: string) => void }) {
  const [selected, pick] = useState<Item>(),
    [page, go] = useState(0),
    [params, filter] = useState({
      sort: "created_at",
      asc: false,
      q: "",
      filter: "",
    }),
    [msg, say] = useState("");
  if (selected)
    return (
      <Detail m={selected} close={() => pick(undefined)} refresh={refresh} />
    );
  function change(values: Partial<typeof params>) {
    filter({ ...params, ...values });
    go(0);
  }
  return (
    <>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          change({ q: String(new FormData(e.currentTarget).get("q")) });
        }}
      >
        <input
          aria-label="회원 검색"
          style={{ minWidth: 0 }}
          name="q"
          placeholder="아이디 또는 닉네임"
          maxLength={32}
          defaultValue={params.q}
        />
        <button aria-label="검색">
          <Search />
        </button>
      </form>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <select
          aria-label="회원 상태"
          value={params.filter}
          onChange={(e) => change({ filter: e.target.value })}
        >
          <option value="">모든 회원</option>
          <option value="active">정상</option>
          <option value="suspended">정지</option>
          <option value="dormant">30일 미접속</option>
        </select>
        <select
          aria-label="정렬 기준"
          value={params.sort}
          onChange={(e) => change({ sort: e.target.value })}
        >
          {Object.entries({
            created_at: "가입일",
            username: "아이디",
            last_active: "활동일",
            lv3: "Lv.3+",
            lv4: "Lv.4+",
            seconds: "학습 시간",
            accuracy: "정확도",
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button onClick={() => change({ asc: !params.asc })}>
          <ArrowUpDown />
          {params.asc ? "오름차순" : "내림차순"}
        </button>
        <button
          onClick={() => {
            if (
              confirm(
                "검색 결과의 회원 정보가 파일로 저장됩니다. 안전하게 보관하세요.",
              )
            )
              download(params)
                .then(() => say("CSV 파일을 생성했습니다."))
                .catch((e) => say(errorText(e)));
          }}
        >
          <Download />
          CSV
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
      <Remote action="members" params={{ ...params, page }}>
        {(result) => (
          <>
            <small>총 {result.count}명</small>
            {result.rows.map((m: Item) => (
              <button
                key={m.id}
                style={{
                  display: "grid",
                  justifyItems: "start",
                  textAlign: "left",
                  gap: 5,
                }}
                onClick={() => pick(m)}
              >
                <strong>
                  {m.username} · {m.nickname}{" "}
                  {m.suspended
                    ? "정지"
                    : m.role === "super_admin"
                      ? "최고 관리자"
                      : ""}
                </strong>
                <small>
                  {course(m.course)} · {m.quarter}분기 · 학습 {m.studied}절 ·
                  완전 {m.lv3}절 · 장기 {m.lv4}절<br />
                  개인 목표 {rate(m.goal_complete, m.goal_count)} · 전체{" "}
                  {rate(m.lv3, 404)}
                  <br />
                  최근 활동 {date(m.last_active)} · {time(m.seconds)}
                </small>
              </button>
            ))}
            <Pager page={page} go={go} next={(page + 1) * 15 < result.count} />
          </>
        )}
      </Remote>
    </>
  );
}
function localInput(value: string) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function Notices({ refresh }: { refresh: (msg: string) => void }) {
  const [edit, set] = useState<Item>(),
    [remove, mark] = useState(""),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const stamp = (k: string) =>
      f.get(k) ? new Date(String(f.get(k))).toISOString() : null;
    wait(true);
    say("");
    try {
      if (remove)
        await api("removeNotice", {
          id: remove,
          currentPassword: f.get("currentPassword"),
        });
      else
        await api("publish", {
          id: edit?.id,
          note: {
            title: f.get("title"),
            body: f.get("body"),
            visible: f.has("visible"),
            important: f.has("important"),
            pinned: f.has("pinned"),
            starts_at: stamp("start"),
            ends_at: stamp("end"),
          },
        });
      refresh(remove ? "공지를 삭제했습니다." : "공지를 저장했습니다.");
    } catch (e) {
      say(errorText(e));
    } finally {
      wait(false);
    }
  }
  if (edit)
    return (
      <form className="stack" onSubmit={submit}>
        <strong>
          {remove
            ? "공지 삭제 · " + edit.title
            : edit.id
              ? "공지 수정"
              : "새 공지"}
        </strong>
        {remove ? (
          <Password name="currentPassword" label="관리자 비밀번호 재확인" />
        ) : (
          <>
            <label>
              제목
              <input
                name="title"
                required
                defaultValue={edit.title}
                maxLength={120}
              />
            </label>
            <label>
              내용
              <textarea
                rows={6}
                name="body"
                required
                defaultValue={edit.body}
                maxLength={5000}
              />
            </label>
            <small>
              기기 현지 시간으로 입력하세요. 비워 두면 기간 제한이 없습니다.
            </small>
            <label>
              게시 시작
              <input
                type="datetime-local"
                name="start"
                defaultValue={localInput(edit.starts_at)}
              />
            </label>
            <label>
              게시 종료
              <input
                type="datetime-local"
                name="end"
                defaultValue={localInput(edit.ends_at)}
              />
            </label>
            <div className="row">
              {Object.entries({
                visible: "공개",
                pinned: "상단 고정",
                important: "중요",
              }).map(([k, v]) => (
                <label key={k}>
                  <input type="checkbox" name={k} defaultChecked={edit[k]} />
                  {v}
                </label>
              ))}
            </div>
          </>
        )}
        {msg && <p role="alert">{msg}</p>}
        <div className="row">
          <button
            type="button"
            onClick={() => {
              set(undefined);
              mark("");
              say("");
            }}
          >
            취소
          </button>
          <button disabled={busy} className={remove ? "danger" : "primary"}>
            {remove ? "영구 삭제" : "저장"}
          </button>
        </div>
      </form>
    );
  return (
    <>
      <button className="primary" onClick={() => set({ visible: true })}>
        새 공지 작성
      </button>
      <Remote action="notices">
        {(data) =>
          data.length ? (
            data.map((n: Item) => (
              <article key={n.id} className="card stack">
                <small>
                  {n.visible ? "공개" : "비공개"} {n.pinned && "· 상단 고정"}{" "}
                  {n.important && "· 중요"}
                </small>
                <strong>{n.title}</strong>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {n.body}
                </p>
                <small>
                  {n.starts_at ? date(n.starts_at) : "즉시"} ~{" "}
                  {n.ends_at ? date(n.ends_at) : "기한 없음"} (한국 시간)
                </small>
                <div className="row">
                  <button onClick={() => set(n)}>수정</button>
                  <button
                    onClick={() => {
                      set(n);
                      mark(n.id);
                    }}
                  >
                    삭제
                  </button>
                </div>
              </article>
            ))
          ) : (
            <p>등록한 공지가 없습니다.</p>
          )
        }
      </Remote>
    </>
  );
}
function Logs() {
  const [page, go] = useState(0);
  return (
    <Remote action="logs" params={{ page }}>
      {(data) => (
        <>
          {data.map((entry: Item) => (
            <article
              key={entry.id}
              className="card stack"
              style={{ overflowWrap: "anywhere" }}
            >
              <strong>
                {auditLabels[entry.action] || entry.action} ·{" "}
                {entry.result === "ok"
                  ? "완료"
                  : entry.result === "failed"
                    ? "실패"
                    : "요청"}
              </strong>
              <small>{date(entry.created_at)} · 한국 시간</small>
              <small>
                실행자 {entry.actor_id || "미인증"}
                <br />
                대상 {entry.target_id || "없음"}
              </small>
              {entry.reason && <p>{entry.reason}</p>}
            </article>
          ))}
          <Pager page={page} next={data.length === 30} go={go} />
        </>
      )}
    </Remote>
  );
}
export default function Admin() {
  const [tab, select] = useState(0),
    [version, reload] = useState(0),
    [msg, say] = useState("");
  function refresh(message: string) {
    reload((v) => v + 1);
    say(message);
  }
  return (
    <section className="card stack" style={{ minWidth: 0 }}>
      <h2>관리자 센터</h2>
      <div className="row" style={{ flexWrap: "wrap" }}>
        {tabs.map((name, i) => (
          <button
            key={name}
            className={i === tab ? "primary" : ""}
            aria-pressed={i === tab}
            onClick={() => {
              select(i);
              refresh("");
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {msg && <p role="status">{msg}</p>}
      <div className="stack" key={version}>
        {tab === 0 ? (
          <Remote action="overview">{(d) => <Stats data={d} />}</Remote>
        ) : tab === 1 ? (
          <Members refresh={refresh} />
        ) : tab === 2 ? (
          <Notices refresh={refresh} />
        ) : (
          <Logs />
        )}
      </div>
    </section>
  );
}
