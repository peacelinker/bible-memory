import { lessons } from "./coach.ts";
import { z } from "zod";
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
const offset = z.int().min(0).max(4096);
const trial = z
  .strictObject({
    id: z.uuid(),
    verseId: verse,
    at: stamp,
    mode: z.string().max(40),
    source: z.enum(["test", "guided", "chunk", "drill", "self"]),
    hint: z.boolean(),
    live: z.boolean(),
    voice: z.boolean(),
    from: offset,
    to: offset,
    body: z.string().regex(/^[a-f0-9]{64}$/),
    version: z.int().positive(),
    changes: z
      .array(
        z.tuple([
          offset,
          z.enum(["d", "r", "i"]),
          z.string().refine((v) => Array.from(v).length <= 1),
        ]),
      )
      .max(4096),
    uncertain: z.array(offset).max(4097),
  })
  .refine(
    (e) =>
      e.from < e.to &&
      e.changes.every(
        ([p, t, a], i) =>
          p >= (i ? e.changes[i - 1][0] : e.from) &&
          (p < e.to || (p === e.to && t === "i")) &&
          (t !== "d" || a === ""),
      ) &&
      e.uncertain.every((p) => p >= e.from && p <= e.to),
  );
export const analysisSchema = z
  .strictObject({
    prior: z.array(z.tuple([z.int().nonnegative(), z.int().positive(), stamp])),
    events: z.array(trial),
  })
  .refine(
    (a) =>
      new Set(a.events.map((e) => e.id)).size === a.events.length &&
      new Set(a.prior.map((p) => p[0])).size === a.prior.length,
  );
export function linkedAnalysis(s: {
  settings: { analysis?: z.infer<typeof analysisSchema> };
  attempts: {
    id: string;
    verseId: string;
    at: number;
    hint: boolean;
    mode: string;
    distance: number;
  }[];
  errors: { count: number }[];
}) {
  const a = s.settings.analysis;
  if (!a) return true;
  const attempts = new Map(s.attempts.map((r) => [r.id, r]));
  return (
    a.prior.every(([index, count]) => s.errors[index]?.count >= count) &&
    a.events.every((e) => {
      const row = attempts.get(e.id);
      if (e.source !== "test" && e.source !== "guided") return !row;
      return (
        !!row &&
        row.verseId === e.verseId &&
        row.at === e.at &&
        row.mode === e.mode &&
        row.hint === e.hint &&
        row.distance === e.changes.length &&
        e.from === 0
      );
    })
  );
}
export const snapshot = z
  .strictObject({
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
      .refine(
        (rows) => new Set(rows.map((row) => row.id)).size === rows.length,
      ),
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
      analysis: analysisSchema.optional(),
      dark: z.boolean(),
      size: z.number(),
    }),
  })
  .refine(linkedAnalysis);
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
