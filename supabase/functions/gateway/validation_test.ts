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
