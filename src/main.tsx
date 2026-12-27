import { createRoot } from "react-dom/client";
import { Suspense, lazy, useEffect, useState, useRef } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { create } from "zustand";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  House,
  BookOpen,
  Brain,
  NotebookPen,
  ChartColumn,
  Settings as Cog,
  UserRound,
  ChevronRight,
  Flame,
  RotateCcw,
  ArrowRight,
  CalendarDays,
  Clock3,
  PenLine,
  ShieldCheck,
  LockKeyhole,
  CheckCircle2,
} from "lucide-react";
import { approved, loadBook, report, manifest } from "./lib/book";
import { api, hasSession, logout } from "./lib/api";
import { start, queue, clearLocal } from "./lib/sync";
import { empty, label, courses, pct, type State, download } from "./lib/state";
import { schedule, seoulDate, COUNTS, IDS, quarters } from "./engine";
import { Account, type User } from "./components/Account";
import Landscape from "./components/Landscape";
import Planner from "./components/Plan";
import Settings from "./components/Settings";
import Practice, { type Run } from "./components/Practice";
import "./style.css";
const Admin = lazy(() => import("./pages/admin/Admin")),
  Stats = lazy(() => import("./components/Stats"));
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const pages = [
  "홈",
  "성경",
  "암송",
  "오답",
  "통계",
  "설정",
  "계정",
  "학습 계획",
  "관리자",
];
const icons = [House, BookOpen, Brain, NotebookPen, ChartColumn];
const exams = [
  ["1:1-3", "7:1-4", "10:10-11", "20:4-6", "22:18-19"],
  ["3:12-13", "12:10-11", "15:4-5", "18:7-8", "22:15-16"],
].map((groups) =>
  groups.flatMap((g) => {
    const [s, e] = g.split("-");
    return IDS.slice(
      IDS.indexOf(s),
      IDS.indexOf(s.split(":")[0] + ":" + e) + 1,
    );
  }),
);
const adminPath = () => location.pathname.replace(/\/$/, "").endsWith("/admin");
const route = () =>
  adminPath()
    ? 8
    : Math.max(
        0,
        pages.findIndex(
          (x) => encodeURIComponent(x) === location.hash.slice(1),
        ),
      );
const useNav = create<{ page: number; go: (n: number) => void }>((set) => ({
  page: route(),
  go: (n) => {
    history.pushState(
      {},
      "",
      import.meta.env.BASE_URL + (n === 8 ? "admin" : n ? "#" + pages[n] : ""),
    );
    set({ page: n });
    scrollTo(0, 0);
  },
}));
window.addEventListener("popstate", () => useNav.setState({ page: route() }));
function App() {
  const { page, go } = useNav();
  const [s, put] = useState(empty),
    [user, identify] = useState<User>(),
    [loading, busy] = useState(hasSession),
    [sync, status] = useState(""),
    [chapter, choose] = useState(0),
    [run, pick] = useState<Run>({ ids: ["1:1"], mode: 5 }),
    [serial, bump] = useState(0),
    [now, time] = useState(Date.now);
  const link = useRef<ReturnType<typeof queue> | null>(null);
  const { data: book = [], isError } = useQuery({
    queryKey: ["book"],
    queryFn: loadBook,
    staleTime: Infinity,
  });
  const { data: notices = [] } = useQuery<
    { title: string; important: boolean; body: string; id: string }[]
  >({
    queryKey: ["notices", user?.id],
    queryFn: () => api("announcements"),
    enabled: !!user && !user.mustChangePassword,
  });
  async function exit(force = false) {
    if (
      !force &&
      /대기|충돌/.test(sync) &&
      !confirm("저장되지 않은 기기 기록이 삭제됩니다. 로그아웃할까요?")
    )
      return;
    await link.current?.stop(true);
    link.current = null;
    if (user) await clearLocal(user.id);
    identify(undefined);
    put(empty());
    pick({ ids: ["1:1"], mode: 5 });
    status("");
    client.removeQueries({ queryKey: ["notices"] });
    go(6);
    await logout();
  }
  async function login(u: User) {
    if (user?.id === u.id && !user.mustChangePassword) {
      identify(u);
      return;
    }
    if (!u.mustChangePassword) {
      const snap = await start(u.id);
      link.current = queue(u.id, snap.version, status, () => void exit(true));
      put(snap.state);
      const latest = Object.entries(snap.state.settings.coach ?? {}).sort(
        (a, b) => b[1].at - a[1].at,
      )[0];
      if (latest && IDS.includes(latest[0].split("@")[0]))
        pick({ ids: [latest[0].split("@")[0]], mode: 1 });
      status("동기화 완료");
      if (snap.dirty) link.current.save(snap.state);
    }
    identify(u);
    if (page === 6) go(0);
  }
  useEffect(() => {
    if (hasSession())
      api("me")
        .then(login)
        .catch(() => status("세션을 확인할 수 없습니다. 다시 로그인하세요."))
        .finally(() => busy(false));
    const online = () => link.current?.retry();
    const interval = setInterval(() => time(Date.now()), 30000);
    window.addEventListener("online", online);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", online);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", s.settings.dark);
    document.documentElement.style.setProperty(
      "--size",
      s.settings.size + "px",
    );
  }, [s.settings]);
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => {
      if (navigator.onLine)
        api("me").catch((e) => {
          if (e.status === 401 || e.status === 403) void exit(true);
        });
    }, 60000);
    return () => clearInterval(id);
  }, [user]);
  const save = (state: State) => {
    put(state);
    link.current?.save(state);
  };
  const today = seoulDate(now),
    { progress: p, plan } = s,
    day = schedule(book, p, plan, now);
  const done = (ids: string[], level = 3) =>
    ids.filter((k) => p[k]?.level >= level).length;
  const count = done(IDS),
    goal = done(day.scope),
    errors = s.errors.filter((e) => !e.resolved);
  const dates = new Set([
    ...s.attempts.map((x) => seoulDate(x.at)),
    ...Object.values(p).map((x) => seoulDate(x.last)),
  ]);
  let streak = 0;
  while (dates.has(seoulDate(now - 86400000 * streak))) streak++;
  const end =
    plan.end ||
    plan.milestones?.[3] ||
    (plan.type === "regular" ? "2027-12-31" : "");
  const left = end
    ? differenceInCalendarDays(parseISO(end), parseISO(today))
    : 0;
  const begin = (r: Run) => {
    pick(r);
    bump((v) => v + 1);
    go(2);
  };
  const launch = (ids: string[], mode = 6) =>
    begin({ ids: ids.length ? ids : [day.scope[0] || "1:1"], mode });
  const locked = (
    <div className="notice">
      <LockKeyhole />
      {isError ? "본문 무결성 오류" : <b>본문 검증 대기</b>}
      <p>
        전수 대조 {report.verified}/404절 · 승인 해시 확인 전에는 본문 열람과
        출제가 잠깁니다.
      </p>
    </div>
  );
  const rows = [
    {
      title: "신규 암송",
      ids: day.fresh,
      icon: BookOpen,
      action: () => launch(day.fresh, 0),
    },
    {
      title: "간격 복습",
      ids: day.review,
      icon: RotateCcw,
      action: () => launch(day.review),
    },
    {
      title: "집중 오답",
      ids: [...new Set(errors.map((x) => x.verseId))],
      icon: PenLine,
      action: () => go(3),
    },
  ];
  const summary = (
    <div className="notice">
      목표 달성률 {pct(goal, day.scope.length)} · {goal} / {day.scope.length}
      절　
      {day.catchup
        ? "학습 시간을 늘리거나 보충일을 추가하고 마감일을 조정해 보세요."
        : s.attempts.length < 3
          ? "달성 전망 분석 대기"
          : "남은 신규 " +
            day.remaining +
            "절 · 학습 가능일 " +
            day.days +
            "일"}
    </div>
  );
  const home = (
    <>
      <div className="row greeting">
        <div>
          <small>
            {new Intl.DateTimeFormat("ko-KR", {
              timeZone: "Asia/Seoul",
              year: "numeric",
              month: "long",
              day: "numeric",
              weekday: "long",
            }).format(now)}
          </small>
          <h1>
            {user ? (user.nickname || user.username) + "님의 " : ""}오늘의 학습
          </h1>
        </div>
        <span className="streak">
          <Flame fill="#FACC15" /> {streak}일 연속
        </span>
      </div>
      <section className="hero">
        <Landscape />
        <div className="heroText">
          <div className="inline">
            <span className="tag">요한계시록</span>
            <b>
              {plan.type === "regular" ? "2027 " : ""}
              {courses[plan.type]} · {day.quarter}분기
            </b>
          </div>
          <h2>말씀을 마음에 새기다</h2>
          <div className="row">
            <strong>
              {count} <span>/ 404절</span>
            </strong>
            <b>{count ? pct(count, 404) : "0%"}</b>
          </div>
          <progress aria-label="완전 암송률" value={count} max={404} />
          <div className="row">
            <span>완전 암송</span>
            <span>
              학습 {done(IDS, 1)}절 · 장기기억 {done(IDS, 4)}절
            </span>
          </div>
        </div>
      </section>
      {notices.map((n) => (
        <details key={n.id} className="card">
          <summary>
            {n.important ? "[중요] " : ""}
            {n.title}
          </summary>
          <p>{n.body}</p>
        </details>
      ))}
      <div className="columns">
        <section className="card">
          <div className="row">
            <h2>오늘의 학습 목록</h2>
            <small className="inline">
              <Clock3 />
              {plan.minutes || 30}분
            </small>
          </div>
          {rows.map(({ title, ids, icon: Icon, action }) => (
            <button key={title} className="task" onClick={action}>
              <span className="tile">
                <Icon />
              </span>
              {title}
              <span className="push">{ids.length}절</span>
              <ChevronRight />
            </button>
          ))}
          <button
            className="primary wide"
            onClick={() =>
              launch(
                [...day.review, ...day.fresh],
                day.kind === "exam" && day.review.length
                  ? 15
                  : day.review.length
                    ? 6
                    : 0,
              )
            }
          >
            오늘의 학습 시작
            <ArrowRight />
          </button>
          <small className="row foot">
            밀린 복습 {day.backlog}절
            <span>
              {day.kind === "rest"
                ? "휴식일 · 자유 학습 가능"
                : day.kind === "exam"
                  ? "누적 시험일"
                  : day.kind === "remedial"
                    ? "보충 학습일"
                    : "신규 학습일"}
            </span>
          </small>
        </section>
        <section className="card">
          <div className="row">
            <h2>나의 학습 계획</h2>
            <button className="link" onClick={() => go(7)}>
              계획 설정
              <ChevronRight />
            </button>
          </div>
          <p className="deadline">
            <CalendarDays />
            {end ? end.replaceAll("-", ". ") + " 목표" : "자유 학습"}
            <b className="push">
              {end && "D" + (left > 0 ? "-" : "+") + Math.abs(left)}
            </b>
          </p>
          {quarters.map((group, i) => {
            const ids = IDS.filter((k) => group.includes(+k.split(":")[0]));
            return (
              <button
                className={
                  "quarter " + (i + 1 === day.quarter ? "current" : "")
                }
                key={i}
                onClick={() => {
                  choose(group[0]);
                  go(1);
                }}
              >
                <b>{i + 1}분기</b>
                <span>
                  {group[0]}–{group.at(-1)}장
                </span>
                <progress value={done(ids)} max={ids.length} />
                <span>
                  {done(ids)} / {ids.length}절
                </span>
              </button>
            );
          })}
          <small className="row foot">
            개인 목표 달성률<b>{pct(goal, day.scope.length)}</b>
          </small>
        </section>
      </div>
      {!user && (
        <div className="row note">
          <span>로그인하면 기기 간 학습 기록을 이어갈 수 있습니다.</span>
          <button onClick={() => go(6)}>로그인</button>
        </div>
      )}
    </>
  );
  const bible = (
    <section className="card stack">
      <div className="row">
        <h2>요한계시록 {chapter ? chapter + "장" : "· 22장 404절"}</h2>
        {!!chapter && <button onClick={() => choose(0)}>전체 장</button>}
      </div>
      {!chapter ? (
        <div className="grid">
          {COUNTS.map((n, i) => {
            const ids = IDS.filter((k) => k.startsWith(i + 1 + ":"));
            return (
              <button
                className="chapter"
                key={i}
                aria-label={i + 1 + "장"}
                onClick={() => choose(i + 1)}
              >
                <h3>
                  {i + 1}장 <small>{n}절</small>
                </h3>
                <progress value={done(ids)} max={n} />
                <small>
                  학습 {done(ids, 1)} · 완전 {done(ids)}
                  <br />
                  복습 {ids.filter((k) => p[k]?.due <= now).length} · 장기{" "}
                  {done(ids, 4)}
                </small>
              </button>
            );
          })}
        </div>
      ) : book.length ? (
        <>
          <div className="row">
            <button onClick={() => launch(IDS.filter((key) => key.startsWith(chapter + ":")), 6)}>
              장별 암송
            </button>
            <button onClick={() => launch([chapter + ":1"], 14)}>
              통암송 시험
            </button>
          </div>
          {book
            .filter((v) => v.id.startsWith(chapter + ":"))
            .map((v) => (
              <button
                key={v.id}
                className="verse"
                onClick={() => launch([v.id], 0)}
              >
                <b>{v.id.split(":")[1]}</b> {v.text}
              </button>
            ))}
        </>
      ) : (
        locked
      )}
    </section>
  );
  const content = [
    home,
    bible,
    book.length ? (
      <>
        <Practice
          key={serial}
          run={run}
          state={s}
          book={book}
          scope={day.scope}
          save={save}
          begin={begin}
        />
        <div className="fields">
          {exams.map((ids, i) => (
            <button key={i} onClick={() => launch(ids, 15)}>
              {i + 1}차 시험 · {ids.length}절
            </button>
          ))}
        </div>
      </>
    ) : (
      locked
    ),
    <section className="card stack">
      <h2>오답 노트</h2>
      {!errors.length && (
        <p>
          <CheckCircle2 /> 아직 교정할 오답이 없습니다.
        </p>
      )}
      {errors
        .sort((a, b) => b.count - a.count)
        .map((e, i) => (
          <button key={i} onClick={() => launch([e.verseId], 8)}>
            {label(e.verseId)} · {e.expectedIndex + 1}번째　
            <del className="bad">{e.actual || "∅"}</del> →{" "}
            <b className="ok">{e.expected || "∅"}</b> {e.count}회 ·{" "}
            {seoulDate(e.at)}
          </button>
        ))}
    </section>,
    <>
      <Stats s={s} />
      {summary}
    </>,
    <>
      <Settings s={s} save={save} />
      <button onClick={() => go(7)}>학습 계획 변경</button>
      <button onClick={() => go(6)}>계정 관리</button>
    </>,
    null,
    <Planner
      plan={plan}
      save={(v) => {
        save({ ...s, plan: v });
        go(0);
      }}
    />,
    user?.role === "super_admin" ? (
      <>
        <h1>천국고시 관리자</h1>
        <p>관리자 아이디　{user.username}</p>
        <Admin />
        <section className="card stack">
          <h2>본문 검증</h2>
          <p>
            개역한글 1961 · 22장 · {report.total}절 · 검증 {report.verified}절 ·
            충돌 {report.conflicts}절 · 미검증 {report.unverified}절
          </p>
          <p>
            수집일 {manifest.snapshots.at(-1)?.retrievedAt} · SHA-256{" "}
            {report.sha256}
          </p>
          <b>{approved ? "본문 배포 조건 충족" : "배포 차단"}</b>
          <button onClick={() => download("검증보고서", report)}>
            보고서 저장
          </button>
        </section>
      </>
    ) : (
      <p>관리자 권한이 필요합니다.</p>
    ),
  ];
  const account =
    page === 6 || user?.mustChangePassword || (!user && page === 8);
  return (
    <>
      <header>
        <div className="shell bar">
          <button className="brand" onClick={() => go(0)}>
            <img src={import.meta.env.BASE_URL + "icons/book.svg"} alt="" />
            천국고시
          </button>
          <nav>
            {icons.map((Icon, i) => (
              <button
                key={i}
                aria-current={page === i ? "page" : undefined}
                onClick={() => {
                  if (i === 1) choose(0);
                  go(i);
                }}
              >
                <Icon />
                {pages[i]}
              </button>
            ))}
          </nav>
          <div className="inline">
            {user?.role === "super_admin" && (
              <button aria-label="관리자" onClick={() => go(8)}>
                <ShieldCheck />
              </button>
            )}
            <button aria-label="설정" onClick={() => go(5)}>
              <Cog />
            </button>
            <button className="account" onClick={() => go(6)}>
              <UserRound />
              {user ? "계정" : "로그인"}
            </button>
          </div>
        </div>
      </header>
      <main
        className={"shell stack " + (page !== 0 && page !== 8 ? "inner" : "")}
      >
        {sync && (
          <div className="row">
            <small role="status">{sync}</small>
            {sync.includes("대기") && (
              <button onClick={() => link.current?.retry()}>재시도</button>
            )}
            {sync.includes("충돌") && (
              <button
                onClick={async () => {
                  download("충돌백업", s);
                  if (
                    confirm(
                      "이 기기 기록을 백업했습니다. 서버의 최신 기록을 불러올까요?",
                    )
                  ) {
                    await link.current?.stop(true);
                    location.reload();
                  }
                }}
              >
                백업 후 서버 기록 불러오기
              </button>
            )}
          </div>
        )}
        {!user && !account && page !== 0 && !loading && (
          <small>
            비회원 학습은 이 화면을 새로 고치면 사라집니다. 로그인 시 개인
            기록으로 전환됩니다.
          </small>
        )}
        <Suspense fallback={<p>불러오는 중…</p>}>
          {loading ? (
            <p>세션 확인 중…</p>
          ) : account ? (
            <>
              <Account
                user={user}
                done={login}
                remove={() => void exit(true)}
              />
              {user && <button onClick={() => void exit()}>로그아웃</button>}
            </>
          ) : (
            content[page]
          )}
        </Suspense>
        <footer>천국고시 · 시몬지파 서대문교회 청년회 교육부</footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
if (
  import.meta.env.PROD &&
  import.meta.env.MODE === "production" &&
  "serviceWorker" in navigator
)
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js");
