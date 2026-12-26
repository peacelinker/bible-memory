import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { z } from "zod";

async function bootstrap() {
  const env = process.env;
  const url = z.url().parse(env.SUPABASE_URL);
  const secret = z
    .string()
    .min(1)
    .parse(
      env.SUPABASE_SECRET_KEY ||
        env.SUPABASE_SERVICE_ROLE_KEY ||
        env.SERVICE_ROLE_KEY,
    );
  const username = z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{4,24}$/)
    .parse(env.ADMIN_USERNAME || "sdm_04A");
  const client = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const find = async () => {
    const { data, error } = await client
      .from("profiles")
      .select("id,user_roles(role)")
      .eq("login_key", username.toLowerCase())
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const roles = [data.user_roles].flat();
    if (!roles.some((r) => r.role === "super_admin"))
      throw new Error("existing");
    return data.id;
  };
  if (await find()) {
    console.log("이미 등록된 관리자입니다. 계정과 비밀번호를 유지합니다.");
    return;
  }
  const password = z
    .string()
    .min(6)
    .refine((v) => Buffer.byteLength(v) <= 72)
    .parse(env.ADMIN_INITIAL_PASSWORD);
  const { data, error } = await client.auth.admin.createUser({
    email: randomUUID() + "@login.invalid",
    email_confirm: true,
    password,
    app_metadata: { login: username, bootstrap: true },
  });
  if (error || !data.user || (await find()) !== data.user.id)
    throw new Error("create");
  console.log("관리자를 생성했습니다. 첫 로그인에서 비밀번호를 변경해 주세요.");
}
bootstrap().catch((e) => {
  console.error(
    e.message === "existing"
      ? "기존 일반 회원을 관리자로 승격할 수 없습니다."
      : "관리자 생성 실패. 환경 변수와 마이그레이션 적용 여부를 확인하세요.",
  );
  process.exitCode = 1;
});
