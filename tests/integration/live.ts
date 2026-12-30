import { fresh, lessonKey } from "../../src/engine/coach.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const env = process.env;
const url = new URL(env.SUPABASE_URL!);
assert(
  ["localhost", "127.0.0.1"].includes(url.hostname),
  "Disposable local Supabase only",
);
const apikey = env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY;
assert(apikey && env.ADMIN_INITIAL_PASSWORD);
async function call(
  action: string,
  body: Record<string, unknown> = {},
  token = "",
  expected = 200,
) {
  const response = await fetch(new URL("/functions/v1/gateway", url), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: apikey!,
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ action, ...body }),
  });
  assert.equal(
    response.status,
    expected,
    action + " unexpected status " + response.status,
  );
  return response.json() as Promise<any>;
}
const settings = await fetch(new URL("/auth/v1/settings", url), {
  headers: { apikey },
});
const config = await settings.json();
assert.equal(config.disable_signup, true, "Public signup must be disabled");
assert.equal(
  config.external.email,
  true,
  "Password provider required for gateway login",
);
const username = "test_" + randomUUID().replaceAll("-", "").slice(0, 10);
const password = randomUUID().slice(0, 6);
const auth = { username, password };
const adminPassword = randomUUID();
const adminLogin = {
  username: env.ADMIN_USERNAME || "sdm_04A",
  password: env.ADMIN_INITIAL_PASSWORD,
};
const state = {
  progress: {},
  plan: { type: "free" },
  notes: { "1:1": "private" },
  errors: [],
  attempts: [],
  settings: {
    size: 18,
    dark: false,
    analysis: {
      prior: [],
      events: [
        {
          id: randomUUID(),
          at: Date.now(),
          verseId: "1:1",
          mode: "private-drill",
          source: "drill",
          voice: false,
          hint: true,
          live: false,
          from: 0,
          to: 2,
          changes: [[0, "d", ""]],
          uncertain: [],
          body: "a".repeat(64),
          version: 1,
        },
      ],
    },
    coach: { [lessonKey("1:1")]: fresh(3) },
  },
};
await call("signup", { ...auth, password: password.slice(1) }, "", 400);
await call("signup", { ...auth, username: "SDM_04a" }, "", 409);
const u = await call("signup", { ...auth, role: "super_admin" });
assert.equal(u.role, "user");
await call("signup", { ...auth, username: username.toUpperCase() }, "", 409);
await call("overview", {}, u.token, 403);
await call("save", { state, version: 0 }, u.token);
assert.deepEqual(
  (await call("load", {}, u.token)).state.settings,
  state.settings,
);
await call("save", { state, version: 0 }, u.token, 409);
const v = await call("signup", { ...auth, username: username + "2" });
assert.equal((await call("load", { uid: u.id }, v.token)).state, null);
await call("deleteAccount", { currentPassword: password }, v.token);
await call("me", {}, v.token, 401);
await call("login", { ...adminLogin, password: randomUUID() }, "", 400);
const initial = await call("login", adminLogin);
assert(initial.mustChangePassword);
await call("members", {}, initial.token, 403);
const admin = await call(
  "changePassword",
  { currentPassword: adminLogin.password, newPassword: adminPassword },
  initial.token,
);
await call("me", {}, initial.token, 401);
assert.equal(admin.role, "super_admin");
const members = await call("members", { q: username }, admin.token);
assert.equal(members.count, 1);
assert(!JSON.stringify(members).includes("private"));
assert(
  !JSON.stringify(await call("member", { id: u.id }, admin.token)).includes(
    "private",
  ),
);
const mutation = {
  id: u.id,
  reason: "local test",
  currentPassword: adminPassword,
};
await call("suspend", { ...mutation, id: admin.id }, admin.token, 403);
await call("suspend", mutation, admin.token);
await call("me", {}, u.token, 401);
await call("login", auth, "", 403);
await call("resume", mutation, admin.token);
const temporary = randomUUID();
await call(
  "resetPassword",
  { ...mutation, temporary, identity: username, confirmed: true },
  admin.token,
);
const rotated = await call("login", { username, password: temporary });
assert(rotated.mustChangePassword);
await call("load", {}, rotated.token, 403);
const updated = await call(
  "changePassword",
  { currentPassword: temporary, newPassword: password },
  rotated.token,
);
assert.deepEqual((await call("load", {}, updated.token)).state, state);
await call("deleteAccount", { currentPassword: password }, updated.token);
const logs = await call("logs", {}, admin.token);
assert(logs.some((x: any) => x.action === "login" && x.result === "failed"));
assert(!JSON.stringify(logs).includes(temporary));
console.log("Local gateway integration checks passed.");
if (process.env.GITHUB_ACTIONS === "true") {
  const { checkBrowsers } = await import("./browser.ts");
  await checkBrowsers(url, apikey, adminLogin.username, adminPassword);
}
