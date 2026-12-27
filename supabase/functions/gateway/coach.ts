import { z } from "zod";
const count = z.int().nonnegative();
const part = z.strictObject({
  self: count,
  verified: count,
  aided: count,
  live: count,
  wrong: count,
  missed: count,
  joins: count,
  edge: count,
  correct: count,
  complete: z.boolean(),
  linked: z.boolean(),
  weak: z.boolean(),
});
export const lessonSchema = z
  .strictObject({
    step: count.max(8),
    drills: z
      .record(
        z.string().regex(/^\d{1,3}$/),
        z.strictObject({
          right: count,
          wrong: count,
          unanswered: count,
          pending: z.boolean(),
        }),
      )
      .optional(),
    index: count,
    reverse: z.boolean(),
    reads: count,
    hits: count,
    readGoal: count.min(1).max(10),
    goal: count.min(1).max(10),
    auto: z.boolean(),
    parts: z.array(part).min(1).max(128),
    at: count,
    method: z.enum(["live", "test", "self", "read"]),
  })
  .refine(
    (x) =>
      x.index < x.parts.length &&
      (x.step !== 5 || x.index + 1 < x.parts.length),
  );
export type Lesson = z.infer<typeof lessonSchema>;
export const lessons = z.record(
  z.string().regex(/^\d{1,2}:\d{1,2}@[a-f0-9]{64}@\d+$/),
  lessonSchema,
);
