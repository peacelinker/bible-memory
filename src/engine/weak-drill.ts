import type { Segment } from "./segments";
import { targetRange } from "./coach";
import { oralText } from "./grade";

type Range = Pick<Segment, "start" | "end">;
export type Technique = "blank" | "bridge" | "reverse";
export type WeakTarget = Range & {
  technique: Technique;
  kind: string;
  reason: string;
};
export function drillRanges(
  text: string,
  parts: Segment[],
  target: Range & { kind?: string },
  technique: Technique,
): Range[] {
  const { start, end } = target;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end > text.length ||
    end < start ||
    !parts.length
  )
    return [];
  let focus: Range = { start, end };
  if (!oralText(text.slice(start, end))) {
    // Insertions have no corresponding reference character. Practice the word
    // at the boundary without labelling the correct neighbour as an error.
    const words = [...text.matchAll(/\S+/gu)].filter((m) => oralText(m[0]));
    // Oral alignment skips spaces, so an added plural marker can be
    // anchored to the next token even though it belongs to the prior noun.
    const host =
      target.kind === "복수 표지 추가"
        ? words.findLast((m) => m.index < start)
        : undefined;
    const word =
      host ??
      words.find((m) => m.index <= start && start <= m.index + m[0].length) ??
      words.find((m) => m.index > start) ??
      words.at(-1);
    if (!word) return [];
    focus = { start: word.index, end: word.index + word[0].length };
  }
  if (parts.length === 1 || technique === "blank") return [focus];
  if (technique === "reverse") {
    // Leave the complete verse for a new hidden test, not a practice score.
    return parts
      .slice(1)
      .reverse()
      .map((_, i) => targetRange(parts, 4, parts.length - 1 - i));
  }
  const first = parts.findIndex((p) => p.end > focus.start);
  const last = parts.findLastIndex((p) => p.start < focus.end);
  if (first < 0 || last < first) return [];
  const bridge = targetRange(parts, 5, Math.max(0, first - 1));
  const region = { start: parts[first].start, end: parts[last].end };
  return bridge.start === region.start && bridge.end === region.end
    ? [bridge]
    : [bridge, region];
}
