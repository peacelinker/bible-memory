import { readdirSync, readFileSync } from "node:fs";
for (const file of readdirSync("dist", { recursive: true, encoding: "utf8" })) {
  if (!/\.(js|json|html|css|webmanifest)$/.test(file)) continue;
  const s = readFileSync("dist/" + file, "utf8");
  if (
    /ADMIN_INITIAL_PASSWORD|SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|sb_secret_|REVELATION 404/i.test(
      s,
    )
  )
    throw Error("비공개 설정 또는 이전 브랜드 " + file);
  for (const [, jwt] of s.matchAll(/eyJ[\w-]+\.([\w-]+)\.[\w-]+/g))
    if (Buffer.from(jwt, "base64url").toString().includes("service_role"))
      throw Error("권한 키 노출");
}
console.log("프런트엔드 정적 검사 통과");
