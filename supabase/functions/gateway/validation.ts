import { lessons } from "./coach.ts";
import { z } from "npm:zod@4.6.7";
export const username = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{4,24}$/);
export const nickname = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9_ .-]+$/);
export const password = z
  .string()
  .min(6)
  .refine((v) => Array.from(v).length >= 6)
  .refine((v) => new TextEncoder().encode(v).length <= 72);
const stamp = z.int().min(0).max(8640000000000000);
const counts = [
  20, 29, 22, 11, 14, 17, 17, 13, 21, 11, 19, 17, 18, 20, 8, 21, 18, 24, 21, 15,
  27, 21,
];
const verse = z
  .string()
  .regex(/^[1-9]\d?:[1-9]\d?$/)
  .refine((v) => {
    const [chapter, n] = v.split(":").map(Number);
    return n <= counts[chapter - 1];
  });
export const snapshot = z.strictObject({
  plan: z.strictObject({
    type: z.enum([
      "regular",
      "custom",
      "advance",
      "free",
      "intensive",
      "review",
    ]),
    start: z.iso.date().optional(),
    end: z.iso.date().optional(),
    from: verse.optional(),
    to: verse.optional(),
    rest: z.array(z.iso.date()).optional(),
    exams: z.array(z.iso.date()).optional(),
    milestones: z.array(z.iso.date()).optional(),
    weekdays: z.array(z.int().min(0).max(6)).optional(),
    minutes: z.number().nonnegative().optional(),
  }),
  progress: z.record(
    verse,
    z.strictObject({
      level: z.int().min(0).max(6),
      streak: z.int(),
      errors: z.int(),
      interval: z.int(),
      due: stamp,
      last: stamp,
      anchor: stamp,
      lastSuccess: stamp,
    }),
  ),
  attempts: z
    .array(
      z.strictObject({
        id: z.uuid(),
        verseId: verse,
        mode: z.string().max(64),
        accuracy: z.number().min(0).max(100),
        distance: z.number(),
        pass: z.boolean(),
        hint: z.boolean(),
        at: stamp,
        seconds: z.number().min(0).max(86400),
        review: z.boolean(),
      }),
    )
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length),
  errors: z.array(
    z.strictObject({
      verseId: verse,
      type: z.enum(["insert", "delete", "replace"]),
      expected: z.string().max(4),
      actual: z.string().max(4),
      expectedIndex: z.int(),
      count: z.int(),
      at: stamp,
      resolved: z.boolean(),
    }),
  ),
  notes: z.record(verse, z.string()),
  settings: z.strictObject({
    coach: lessons.optional(),
    dark: z.boolean(),
    size: z.number(),
  }),
});
export const announcement = z
  .strictObject({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(5000),
    pinned: z.boolean(),
    important: z.boolean(),
    visible: z.boolean(),
    starts_at: z.iso.datetime().nullable(),
    ends_at: z.iso.datetime().nullable(),
  })
  .refine((v) => !v.starts_at || !v.ends_at || v.starts_at < v.ends_at);

export async function digest(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
// RFC 6238. The enrollment secret never leaves the server.
export async function totp(secret: string, step: number) {
  const chars = secret.toUpperCase().replace(/\s|=/g, "");
  if (!/^[A-Z2-7]{26,}$/.test(chars)) throw Error("TOTP configuration");
  const bits = Array.from(chars, (x) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(x).toString(2).padStart(5, "0"),
  ).join("");
  const bytes = Uint8Array.from(bits.match(/.{8}/g)!, (b) => parseInt(b, 2));
  const key = await crypto.subtle.importKey(
    "raw",
    bytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(step));
  const sig = new DataView(await crypto.subtle.sign("HMAC", key, counter));
  return ((sig.getUint32(sig.getUint8(19) & 15) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, "0");
}
