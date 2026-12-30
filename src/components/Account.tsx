import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { api } from "../lib/api";
export type User = {
  id: string;
  username: string;
  nickname?: string;
  role: "user" | "super_admin";
  mustChangePassword: boolean;
};
export function Password({
  name,
  label,
  min = 6,
}: {
  name: string;
  label: string;
  min?: number;
}) {
  const [visible, toggle] = useState(false);
  const [generated] = useState(() =>
    name === "temporary"
      ? crypto.randomUUID().replaceAll("-", "").slice(0, 20)
      : undefined,
  );
  return (
    <label>
      {label}
      <span className="password">
        <input
          required
          name={name}
          defaultValue={generated}
          readOnly={!!generated}
          minLength={min}
          maxLength={128}
          type={visible ? "text" : "password"}
          autoComplete={
            name === "currentPassword" ? "current-password" : "new-password"
          }
        />
        <button
          type="button"
          aria-label={visible ? "비밀번호 숨기기" : "비밀번호 표시"}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}
export function Account({
  user,
  done,
  remove,
}: {
  user?: User;
  done: (u: User) => Promise<void>;
  remove: () => void;
}) {
  const [join, set] = useState(false),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [otp, need] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const action = f.action;
    if (f.confirm !== undefined && f.confirm !== (f.password || f.newPassword))
      return say("비밀번호가 일치하지 않습니다.");
    if (
      action === "deleteAccount" &&
      !confirm("회원 탈퇴 시 학습 기록이 모두 삭제됩니다. 계속하시겠습니까?")
    )
      return;
    delete f.confirm;
    wait(true);
    say("");
    try {
      const u = await api(action, f);
      if (action === "deleteAccount") return remove();
      await done(u);
      say(
        action === "profile"
          ? "닉네임을 변경했습니다."
          : action === "changePassword"
            ? "비밀번호를 변경했습니다."
            : "",
      );
    } catch (err) {
      if ((err as { status?: number }).status === 428) need(true);
      say(err instanceof Error ? err.message : "연결을 확인해 주세요.");
    } finally {
      wait(false);
    }
  }
  const form = (action: string, title: string, content: React.ReactNode) => (
    <form key={action} onSubmit={submit} className="stack">
      <input type="hidden" name="action" value={action} />
      {content}
      <button
        className={action === "deleteAccount" ? "danger" : "primary"}
        disabled={busy}
      >
        {title}
      </button>
    </form>
  );
  return (
    <section
      className={
        "card stack " + (!user || user.mustChangePassword ? "narrow" : "")
      }
    >
      <h2>
        {user
          ? user.mustChangePassword
            ? "첫 로그인 · 비밀번호 변경"
            : "계정 관리"
          : join
            ? "회원가입"
            : "로그인"}
      </h2>
      {msg && <p role="alert">{msg}</p>}
      {user ? (
        <>
          <p>{user.username}</p>
          {!user.mustChangePassword &&
            form(
              "profile",
              "닉네임 저장",
              <label>
                닉네임
                <input
                  name="nickname"
                  defaultValue={user.nickname}
                  maxLength={24}
                />
              </label>,
            )}
          {form(
            "changePassword",
            "비밀번호 변경",
            <>
              <Password label="현재 비밀번호" name="currentPassword" />
              <Password
                label={
                  "새 비밀번호 · " +
                  (user.role === "super_admin" ? 14 : 6) +
                  "자 이상"
                }
                name="newPassword"
                min={user.role === "super_admin" ? 14 : 6}
              />
              <Password label="새 비밀번호 확인" name="confirm" />
            </>,
          )}
          {user.role === "user" && !user.mustChangePassword && (
            <details>
              <summary>회원 탈퇴</summary>
              {form(
                "deleteAccount",
                "영구 탈퇴",
                <Password label="비밀번호 재확인" name="currentPassword" />,
              )}
            </details>
          )}
        </>
      ) : (
        <>
          {form(
            join ? "signup" : "login",
            join ? "가입하기" : "로그인",
            <>
              <label>
                아이디
                <input
                  name="username"
                  pattern="[a-zA-Z0-9_]{4,24}"
                  required
                  autoComplete="username"
                  placeholder="영문, 숫자, 밑줄 4~24자"
                />
              </label>
              <Password
                name="password"
                label={join ? "비밀번호 · 6자 이상" : "비밀번호"}
              />
              {join ? (
                <>
                  <Password label="비밀번호 확인" name="confirm" />
                  <label>
                    닉네임 (선택)
                    <input name="nickname" maxLength={24} />
                  </label>
                </>
              ) : (
                otp && (
                  <label>
                    인증 앱 코드
                    <input
                      name="otp"
                      required
                      pattern="[0-9]{6}"
                      inputMode="numeric"
                    />
                  </label>
                )
              )}
            </>,
          )}
          <button
            onClick={() => {
              set(!join);
              say("");
            }}
          >
            {join ? "로그인으로 돌아가기" : "새 계정 만들기"}
          </button>
          <small>
            이메일과 전화번호를 받지 않아 자동 복구가 어렵습니다. 길고 고유한
            비밀번호를 사용하세요. 분실 시 관리자에게 본인 확인을 요청하세요.
          </small>
          {!import.meta.env.VITE_SUPABASE_URL && (
            <p className="notice">
              개발 환경에 인증 서버가 연결되지 않았습니다. 회원 기능은 서버 설정
              후 사용할 수 있습니다.
            </p>
          )}
        </>
      )}
      <small>
        관리자는 운영과 학습 지원을 위해 아이디, 닉네임, 활동일, 계획, 진도와
        오류 집계를 확인할 수 있습니다. 오답 분석을 위해 제출 시각, 평가 범위, 도움 사용 여부와 틀린 글자를 개인 학습 기록에 저장합니다. 전체 답안과 음성 파일은 저장하지 않습니다. 관리자 화면에는 개인 메모와 오답 상세 내역이 표시되지 않습니다.
      </small>
    </section>
  );
}
