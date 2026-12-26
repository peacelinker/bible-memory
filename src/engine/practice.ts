import { grade, oralText, type Verse } from "./grade.ts";

export function chunks(text: string, size = 18) {
  const chars = Array.from(text),
    parts: string[] = [];
  const width = Math.max(1, Math.floor(size) || 18);
  for (let start = 0; start < chars.length;) {
    let end = Math.min(chars.length, start + width);
    if (end < chars.length) {
      let space = 0;
      for (let i = end; i > start + width / 3; i--) {
        if (
          /[,.!?;，。]/u.test(chars[i - 1]) ||
          (/[\s]/u.test(chars[i - 1]) && /[며고니라]/u.test(chars[i - 2]))
        ) {
          space = i;
          break;
        }
        if (!space && /\s/u.test(chars[i - 1])) space = i;
      }
      end = space || end;
    }
    parts.push(chars.slice(start, end).join(""));
    start = end;
  }
  return parts;
}

export function initials(text: string) {
  return text
    .normalize("NFC")
    .replace(
      /[가-힣]/gu,
      (c) =>
        "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[
          Math.floor((c.charCodeAt(0) - 44032) / 588)
        ],
    );
}
export function cloze(text: string, ratio = 0.3, seed = 1) {
  const words = /[\p{L}\p{N}]+/gu;
  const order = Array.from(text.matchAll(words), (m) => m.index);
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    const swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }
  const count =
    ratio > 0 ? Math.max(1, Math.round(Math.min(1, ratio) * order.length)) : 0;
  const hidden = new Set(order.slice(0, count));
  return text.replace(words, (word, index) =>
    hidden.has(index) ? "□".repeat(Array.from(word).length) : word,
  );
}

export function cues(text: string) {
  const particles: string[] = [],
    endings: string[] = [];
  for (const word of text.normalize("NFC").match(/[가-힣]+/gu) ?? []) {
    const ending = word.match(
      /(?:하였더라|하더라|이로다|이니라|하느니라|하리라|하였다|더라|느니라|하니|니라|한다|하다|된다|었다|았다|했다|으며|하고|이고|로다|리라|다)$/u,
    );
    const particle = word.match(
      /(?:으로부터|에게서|께서|에게|에서|으로|까지|부터|처럼|보다|은|는|이|가|을|를|의|에|와|과|로|도|만|께)$/u,
    );
    if (ending) endings.push(ending[0]);
    else if (particle && particle[0] !== word) particles.push(particle[0]);
  }
  return { particles, endings };
}
function grams(seq: string[], width: number) {
  const out = new Set<string>();
  for (let i = 0; i <= seq.length - width; i++)
    out.add(seq.slice(i, i + width).join(" "));
  return out;
}
function dice(a: Set<string>, b: Set<string>) {
  let shared = 0;
  for (const item of a) if (b.has(item)) shared++;
  return (shared * 2) / Math.max(1, a.size + b.size);
}
function features(text: string) {
  const chars = Array.from(oralText(text));
  const words = text.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
  return {
    chars,
    pairs: grams(chars, 2),
    triples: grams(chars, 3),
    words: grams(words, 1),
    phrases: grams(words, 2),
  };
}
function spans(a: string[], b: string[]) {
  let best = 0,
    end = 0,
    start = 0,
    tail = 0;
  const row = new Uint32Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = b.length; j > 0; j--) {
      row[j] = a[i - 1] === b[j - 1] ? row[j - 1] + 1 : 0;
      if (row[j] > best) {
        best = row[j];
        end = i;
      }
    }
  }
  const max = Math.min(a.length, b.length);
  while (start < max && a[start] === b[start]) start++;
  while (tail < max && a[a.length - 1 - tail] === b[b.length - 1 - tail])
    tail++;
  return {
    common: a.slice(end - best, end).join(""),
    prefix: a.slice(0, start).join(""),
    suffix: a.slice(a.length - tail).join(""),
    best,
    start,
    tail,
  };
}

export function similar(
  verse: Verse,
  verses: Verse[],
  confusions: Record<string, number> = {},
  limit = 5,
) {
  const a = features(verse.text);
  return verses
    .filter((v) => v.id !== verse.id && v.text.trim())
    .map(({ id, text }) => {
      const b = features(text);
      const { common, prefix, suffix, best, start, tail } = spans(
        a.chars,
        b.chars,
      );
      const diffs = grade(verse.text, text).oralErrors;
      const n = Math.max(1, a.chars.length, b.chars.length);
      const score =
        0.16 * dice(a.pairs, b.pairs) +
        0.12 * dice(a.triples, b.triples) +
        0.12 * dice(a.words, b.words) +
        0.1 * dice(a.phrases, b.phrases) +
        0.25 * (1 - diffs.length / n) +
        (0.15 * best + 0.05 * (start + tail)) / n;
      return { id, score, common, prefix, suffix, diffs };
    })
    .sort(
      (a, b) =>
        (confusions[b.id] ?? 0) - (confusions[a.id] ?? 0) || b.score - a.score,
    )
    .slice(0, Math.max(0, limit));
}
