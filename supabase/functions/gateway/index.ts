import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { z } from "npm:zod@4.6.7";
import {
  announcement,
  digest,
  nickname,
  password,
  snapshot,
  totp,
  username,
} from "./validation.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const secret =
  Deno.env.get("SUPABASE_SECRET_KEY") ||
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const client = () =>
  createClient(url, secret, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
const db = client();
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
};
class Failure extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
function unwrap<T>({
  data,
  error,
}: {
  data: T;
  error: unknown;
}): NonNullable<T> {
  if (error) throw Error("Database");
  return data!;
}
async function limit(key: string, max: number) {
  if (!unwrap(await db.rpc("allowed", { k: await digest(key), lim: max })))
    throw new Failure("시도 횟수가 많습니다. 10분 후 다시 시도하세요.", 429);
}
async function audit(
  actor_id: string | null,
  target_id: string | null,
  action: string,
  result: string,
  reason = "",
) {
  unwrap(
    await db
      .from("admin_audit_logs")
      .insert({ actor_id, target_id, action, result, reason }),
  );
}
const fields =
  "id,username,nickname,suspended,must_change,auth_email,session_epoch,user_roles!inner(role)";
async function profile(column: "id" | "login_key", value: string) {
  const p = unwrap(
    await db.from("profiles").select(fields).eq(column, value).maybeSingle(),
  );
  if (!p) return null;
  const role = [p.user_roles].flat()[0]?.role;
  if (!["super_admin", "user"].includes(role)) return null;
  return {
    id: p.id,
    username: p.username,
    nickname: p.nickname,
    mustChangePassword: p.must_change,
    role,
    suspended: p.suspended,
    email: p.auth_email,
    epoch: p.session_epoch,
  };
}
type Member = NonNullable<Awaited<ReturnType<typeof profile>>>;
function present(p: Member) {
  return {
    id: p.id,
    username: p.username,
    nickname: p.nickname,
    role: p.role,
    mustChangePassword: p.mustChangePassword,
  };
}
async function issue(p: Member) {
  if (p.suspended) throw new Failure("정지된 계정입니다.", 403);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const minutes = p.mustChangePassword
    ? 15
    : p.role === "super_admin"
      ? 60
      : 20160;
  unwrap(
    await db
      .from("gateway_sessions")
      .insert({
        user_id: p.id,
        session_epoch: p.epoch,
        token_hash: await digest(token),
        expires_at: new Date(Date.now() + minutes * 60000).toISOString(),
      }),
  );
  unwrap(
    await db
      .from("profiles")
      .update({ last_active: new Date().toISOString() })
      .eq("id", p.id),
  );
  return { ...present(p), token };
}
async function verify(p: Member | null, pass: unknown) {
  // Keep the service-role client isolated from transient Auth sessions.
  const auth = client().auth;
  const { data, error } = await auth.signInWithPassword({
    email: p?.email || crypto.randomUUID() + "@login.invalid",
    password: password.parse(pass),
  });
  if (error || !data.session) return false;
  await auth.signOut({ scope: "local" });
  return !!p && data.user.id === p.id;
}
async function setPassword(p: Member, value: string, temporary: boolean) {
  // Fail closed across the Auth and PostgREST transaction boundary.
  if (temporary)
    unwrap(
      await db.from("profiles").update({ must_change: true }).eq("id", p.id),
    );
  const { error } = await db.auth.admin.updateUserById(p.id, {
    password: value,
  });
  if (error)
    throw new Failure(
      "비밀번호를 변경할 수 없습니다. 새 비밀번호를 확인하세요.",
    );
  if (!temporary)
    unwrap(
      await db.from("profiles").update({ must_change: false }).eq("id", p.id),
    );
}
async function authenticate(b: Record<string, unknown>, req: Request) {
  const key = username.parse(b.username);
  const pass = b.password;
  const lower = key.toLowerCase();
  const signup = b.action === "signup";
  const ip =
    req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
  await limit((signup ? "signup:" : "login:") + ip, signup ? 20 : 120);
  const p = await profile("login_key", lower);
  if (signup) {
    if (p || lower === "sdm_04a")
      throw new Failure("사용할 수 없는 아이디입니다.", 409);
    const alias = b.nickname ? nickname.parse(b.nickname) : key;
    const { data, error } = await db.auth.admin.createUser({
      email: crypto.randomUUID() + "@login.invalid",
      password: password.parse(pass),
      email_confirm: true,
      app_metadata: { login: key, nickname: alias },
    });
    if (error || !data.user)
      throw new Failure("가입할 수 없습니다. 아이디와 비밀번호를 확인하세요.");
    const created = await profile("id", data.user.id);
    if (!created) throw Error("Provision");
    return issue(created);
  }
  const admin = p?.role === "super_admin";
  try {
    await limit("id:" + lower, admin ? 5 : 15);
    if (!(await verify(p, pass)) || !p)
      throw new Failure("아이디 또는 비밀번호를 확인하세요.");
    if (p.suspended) throw new Failure("정지된 계정입니다.", 403);
    const factor = Deno.env.get("ADMIN_TOTP_SECRET");
    if (admin && factor) {
      const step = Math.floor(Date.now() / 30000);
      if (b.otp !== (await totp(factor, step)))
        throw new Failure("현재 2단계 인증 코드를 입력하세요.", 428);
      await limit("totp:" + p.id + ":" + step, 1);
    }
    const response = await issue(p);
    if (admin) await audit(p.id, p.id, "login", "ok");
    return response;
  } catch (e) {
    await audit(null, p?.id || null, "login", "failed");
    throw e;
  }
}
async function reauth(p: Member, value: unknown) {
  await limit("reauth:" + p.id, p.role === "super_admin" ? 5 : 10);
  if (!(await verify(p, value)))
    throw new Failure("현재 비밀번호를 확인하세요.");
}
async function read(uid: string) {
  return unwrap(await db.rpc("load_state", { uid }));
}
async function save(uid: string, previous: number, s: unknown) {
  const version = unwrap(await db.rpc("save_state", { uid, previous, s }));
  if (version == null)
    throw new Failure(
      "서버 기록이 변경되었습니다. 최신 기록을 확인하세요.",
      409,
    );
  return { version };
}
function notices() {
  return db
    .from("announcements")
    .select("*")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false });
}
async function run(req: Request) {
  if (req.method !== "POST")
    throw new Failure("지원하지 않는 요청입니다.", 405);
  const raw = await req.text();
  if (raw.length > 12000000)
    throw new Failure("저장할 내용이 너무 큽니다.", 413);
  const b = z.record(z.string(), z.unknown()).parse(JSON.parse(raw));
  const action = z.string().max(40).parse(b.action);
  if (action === "login" || action === "signup") return authenticate(b, req);
  const token = req.headers
    .get("Authorization")
    ?.match(/^Bearer ([0-9a-f-]{72})$/i)?.[1];
  if (!token) throw new Failure("로그인이 필요합니다.", 401);
  const hash = await digest(token);
  const session = unwrap(
    await db
      .from("gateway_sessions")
      .select("user_id")
      .eq("token_hash", hash)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle(),
  );
  const p = session && (await profile("id", session.user_id));
  if (!p || p.suspended) throw new Failure("다시 로그인해 주세요.", 401);
  if (action === "logout") {
    unwrap(await db.from("gateway_sessions").delete().eq("token_hash", hash));
    return { ok: true };
  }
  if (action === "me") return present(p);
  if (action === "changePassword") {
    await reauth(p, b.currentPassword);
    if (b.currentPassword === b.newPassword)
      throw new Failure("기존과 다른 비밀번호를 입력하세요.");
    await setPassword(
      p,
      (p.role === "super_admin" ? password.min(14) : password).parse(
        b.newPassword,
      ),
      false,
    );
    await audit(p.id, p.id, action, "ok");
    const fresh = await profile("id", p.id);
    if (!fresh) throw new Failure("다시 로그인해 주세요.", 401);
    return issue(fresh);
  }
  if (p.mustChangePassword)
    throw new Failure("먼저 비밀번호를 변경하세요.", 403);
  switch (action) {
    case "profile": {
      const alias = b.nickname ? nickname.parse(b.nickname) : p.username;
      unwrap(
        await db.from("profiles").update({ nickname: alias }).eq("id", p.id),
      );
      return { ...present(p), nickname: alias };
    }
    case "deleteAccount":
      if (p.role !== "user")
        throw new Failure("최고 관리자는 삭제할 수 없습니다.", 403);
      await reauth(p, b.currentPassword);
      unwrap<unknown>(await db.auth.admin.deleteUser(p.id));
      await audit(p.id, p.id, action, "ok");
      return { ok: true };
    case "load":
      unwrap(
        await db
          .from("profiles")
          .update({ last_active: new Date().toISOString() })
          .eq("id", p.id),
      );
      return read(p.id);
    case "save":
      return save(
        p.id,
        z.int().nonnegative().parse(b.version),
        snapshot.parse(b.state),
      );
    case "announcements": {
      const now = new Date().toISOString();
      return unwrap(
        await notices()
          .eq("visible", true)
          .or("starts_at.is.null,starts_at.lte." + now)
          .or("ends_at.is.null,ends_at.gt." + now),
      );
    }
  }
  if (p.role !== "super_admin")
    throw new Failure("관리자 권한이 필요합니다.", 403);
  return admin(p, action, b);
}
async function admin(
  actor: Member,
  action: string,
  b: Record<string, unknown>,
) {
  switch (action) {
    case "overview":
      return unwrap(await db.rpc("overview"));
    case "members": {
      const q = z
        .string()
        .trim()
        .max(32)
        .regex(/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9_ .-]*$/)
        .parse(b.q ?? "")
        .replaceAll("_", "\\_");
      const page = z
        .int()
        .nonnegative()
        .parse(b.page ?? 0);
      const field = z
        .enum([
          "username",
          "last_active",
          "created_at",
          "lv3",
          "lv4",
          "seconds",
          "accuracy",
        ])
        .parse(b.sort ?? "created_at");
      const size = b.export ? 500 : 15;
      let query = db
        .from("member_metrics")
        .select("*", { count: "exact" })
        .order(field, { ascending: b.asc === true, nullsFirst: false })
        .order("id")
        .range(page * size, (page + 1) * size - 1);
      if (q)
        query = query.or(
          "username.ilike.*" + q + "*,nickname.ilike.*" + q + "*",
        );
      if (b.filter === "suspended") query = query.eq("suspended", true);
      if (b.filter === "active") query = query.eq("suspended", false);
      if (b.filter === "dormant")
        query = query.lt(
          "last_active",
          new Date(Date.now() - 30 * 86400000).toISOString(),
        );
      if (b.export) await audit(actor.id, null, "export", "requested");
      const result = await query;
      return { rows: unwrap(result), count: result.count };
    }
    case "member": {
      const uid = z.uuid().parse(b.id);
      return unwrap(await db.rpc("member_detail", { uid }));
    }
    case "notices":
      return unwrap(await notices());
    case "logs": {
      const page = z
        .int()
        .nonnegative()
        .parse(b.page ?? 0);
      return unwrap(
        await db
          .from("admin_audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .range(page * 30, page * 30 + 29),
      );
    }
  }
  const op = z
    .enum([
      "publish",
      "removeNotice",
      "resetPlan",
      "resetData",
      "deleteMember",
      "suspend",
      "resume",
      "resetPassword",
    ])
    .parse(action);
  const id =
    op === "publish" && !b.id ? crypto.randomUUID() : z.uuid().parse(b.id);
  let reason = "";
  try {
    if (op === "publish") {
      const note = announcement.parse(b.note);
      unwrap(await db.from("announcements").upsert({ id, ...note }));
    } else if (op === "removeNotice") {
      await reauth(actor, b.currentPassword);
      unwrap(
        await db
          .from("announcements")
          .delete()
          .eq("id", id)
          .select("id")
          .single(),
      );
    } else {
      const target = await profile("id", id);
      if (!target || target.role !== "user" || id === actor.id)
        throw new Failure("관리자 계정은 변경할 수 없습니다.", 403);
      await reauth(actor, b.currentPassword);
      reason = z.string().trim().min(2).max(160).parse(b.reason);
      if (
        reason.includes(String(b.currentPassword)) ||
        (b.temporary && reason.includes(String(b.temporary)))
      )
        throw new Failure("사유에서 비밀번호를 지우세요.");
      switch (op) {
        case "resetPassword":
          if (b.confirmed !== true || b.identity !== target.username)
            throw new Failure("본인 확인 후 대상 아이디를 입력하세요.");
          await setPassword(target, password.parse(b.temporary), true);
          break;
        case "deleteMember":
          if (b.identity !== target.username)
            throw new Failure("삭제 대상 아이디를 입력하세요.");
          unwrap<unknown>(await db.auth.admin.deleteUser(id));
          break;
        case "resetData":
        case "resetPlan": {
          const before = await read(id);
          await save(
            id,
            before.version,
            op === "resetData" || !before.state
              ? null
              : { ...before.state, plan: { type: "regular" } },
          );
          break;
        }
        default:
          unwrap(
            await db
              .from("profiles")
              .update({ suspended: op === "suspend" })
              .eq("id", id)
              .select("id")
              .single(),
          );
      }
    }
  } catch (e) {
    await audit(actor.id, id, op, "failed");
    throw e;
  }
  await audit(actor.id, id, op, "ok", reason);
  return { ok: true };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  try {
    return Response.json(await run(req), { headers });
  } catch (e) {
    const err =
      e instanceof Failure
        ? e
        : e instanceof z.ZodError || e instanceof SyntaxError
          ? new Failure("입력 형식이나 길이를 확인하세요.")
          : new Failure("서버에서 요청을 처리할 수 없습니다.", 500);
    return Response.json(
      { message: err.message },
      { headers, status: err.status },
    );
  }
});
