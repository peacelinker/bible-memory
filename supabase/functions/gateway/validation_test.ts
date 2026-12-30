import { password, snapshot, totp, username } from "./validation.ts";

Deno.test(
  "five codepoints fail, six succeed, no silent byte truncation",
  () => {
    const six = crypto.randomUUID().slice(0, 6);
    for (const [v, want] of [
      [six, true],
      [six.slice(1), false],
      ["😀".repeat(5), false],
      ["😀".repeat(3), false],
      ["가".repeat(25), false],
    ]) {
      if (password.safeParse(v).success !== want) throw Error("length");
    }
  },
);
Deno.test("prevents role injection and impossible verse ids", () => {
  if (username.safeParse("abc@def").success) throw Error("username");
  const sample = {
    plan: { type: "regular" },
    attempts: [],
    notes: {},
    settings: { size: 18, dark: false },
    errors: [],
    progress: {},
  };
  snapshot.parse(sample);
  for (const v of [
    { ...sample, role: "super_admin" },
    { ...sample, notes: { "22:22": "invalid" } },
  ]) {
    if (snapshot.safeParse(v).success) throw Error("invalid");
  }
});
Deno.test("RFC 6238 public test vector with six digits", async () => {
  if ((await totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1)) !== "287082")
    throw Error("TOTP");
});

Deno.test(
  "optional private error analysis accepts legacy and rejects injection, bad offsets or duplicated trials",
  () => {
    const payload = {
      plan: { type: "regular" },
      settings: { size: 19, dark: false },
      attempts: [],
      errors: [],
      notes: {},
      progress: {},
    };
    snapshot.parse(payload);
    const event = {
      id: crypto.randomUUID(),
      verseId: "1:1",
      mode: "부분",
      at: 1,
      hint: true,
      source: "drill",
      voice: false,
      live: false,
      from: 0,
      to: 3,
      body: "a".repeat(64),
      version: 1,
      changes: [[1, "r", "X"]],
      uncertain: [],
    };
    const make = (...events: unknown[]) => ({
      ...payload,
      settings: { ...payload.settings, analysis: { prior: [], events } },
    });
    snapshot.parse(make(event));
    for (const v of [
      make(event, event),
      make({ ...event, user_id: crypto.randomUUID() }),
      make({ ...event, changes: [[3, "r", "Y"]] }),
      make({ ...event, changes: [[0, "i", "full answer"]] }),
      make({ ...event, verseId: "22:22" }),
      make({ ...event, source: "test" }),
    ]) {
      if (snapshot.safeParse(v).success) throw Error("accepted invalid report");
    }
  },
);
