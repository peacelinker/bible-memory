import index from "../../data/analysis/expressions-v1.json";
import { CLASS_VERSION } from "./trial";
export { CLASS_VERSION };
export type Kind =
  | "조사"
  | "어미"
  | "복수 표지"
  | "수 표현"
  | "접속 표현"
  | "수량"
  | "명칭"
  | "기타"
  | "판단 보류"
  | "구간 누락"
  | "복수 표지 추가";
export type Span = { start: number; end: number; kind: Kind };
type Passage = {
  id: string;
  text: string;
  checksum?: string;
  verificationStatus?: string;
};

// Append-only order of the codes stored in expressions-v1.json.
// No automatic recognizer is permitted to add locations to this index.
const kinds: readonly Kind[] = [
  "조사",
  "어미",
  "복수 표지",
  "수 표현",
  "접속 표현",
  "수량",
  "명칭",
  "복수 표지 추가",
];
const locations: Record<string, (number | string | number[][])[]> =
  index.byVerse;

// loadBook checks the SHA-256 of the entire file before admitting its verses.
// The additional per-verse checksum ties these offsets to exactly that edition.
export function expressions(verse: Passage): Span[] {
  if (
    index.version !== CLASS_VERSION ||
    index.status !== "CONTEXT_REVIEWED" ||
    verse.verificationStatus !== "VERIFIED" ||
    !Object.hasOwn(locations, verse.id)
  )
    return [];
  const [checksum, length, marks] = locations[verse.id];
  if (
    verse.checksum !== checksum ||
    verse.text.length !== length ||
    !Array.isArray(marks)
  )
    return [];
  const result: Span[] = [];
  let cursor = 0;
  for (const [start, end, code] of marks) {
    const kind = kinds[code];
    if (
      !kind ||
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < cursor ||
      start > end ||
      end > length ||
      (kind === "복수 표지 추가") !== (start === end) ||
      (kind === "복수 표지" && verse.text.slice(start, end) !== "들")
    )
      return [];
    result.push({ start, end, kind });
    cursor = end;
  }
  return result;
}
