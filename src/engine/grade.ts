export type Verse = { id: string; text: string };
export type Mode = "strict" | "oral";
export type Diff = {
  type: "insert" | "delete" | "replace";
  expected: string;
  actual: string;
  expectedIndex: number;
  actualIndex: number;
};
export type Grade = {
  accuracy: number;
  pass: boolean;
  distance: number;
  errors: Diff[];
  strictErrors: Diff[];
  oralErrors: Diff[];
};

const formatting = /[\s.,!?;:…。，、！？“”‘’"'「」『』()（）〈〉《》·—–-]/u;
function tokenize(value: string, oral: boolean) {
  const chars: string[] = [],
    positions: number[] = [];
  const original = Array.from(value.normalize("NFC"));
  original.forEach((c, i) => {
    if (!oral || !formatting.test(c)) {
      chars.push(c);
      positions.push(i);
    }
  });
  positions.push(original.length);
  return { chars, positions, original };
}
export const oralText = (text: string) => tokenize(text, true).chars.join("");
type Tokens = ReturnType<typeof tokenize>;

function windowOf(t: Tokens, start: number, end = t.chars.length): Tokens {
  return {
    chars: t.chars.slice(start, end),
    positions: t.positions.slice(start, end + 1),
    original: t.original,
  };
}

function costs(a: string[], b: string[]) {
  const row = Uint32Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const sub = diag + Number(a[i - 1] !== b[j - 1]);
      diag = row[j];
      row[j] = Math.min(sub, diag + 1, row[j - 1] + 1);
    }
  }
  return row;
}

// Split long alignments at the lowest combined forward/backward cost.
// This bounds the direction table even for a large pasted chapter.
function align(a: Tokens, b: Tokens): Diff[] {
  let m = a.chars.length,
    n = b.chars.length;
  let start = 0;
  while (start < m && start < n && a.chars[start] === b.chars[start]) start++;
  while (m > start && n > start && a.chars[m - 1] === b.chars[n - 1]) {
    m--;
    n--;
  }
  if (start === m && start === n) return [];
  if (start || m < a.chars.length || n < b.chars.length)
    return align(windowOf(a, start, m), windowOf(b, start, n));
  if (m * n <= 1000000 || m <= 1 || n <= 1) return traceback(a, b);
  const mid = Math.floor(m / 2);
  const left = costs(a.chars.slice(0, mid), b.chars);
  const right = costs(a.chars.slice(mid).reverse(), b.chars.slice().reverse());
  let cut = 0;
  for (let j = 1; j <= n; j++) {
    if (left[j] + right[n - j] < left[cut] + right[n - cut]) cut = j;
  }
  return align(windowOf(a, 0, mid), windowOf(b, 0, cut)).concat(
    align(windowOf(a, mid), windowOf(b, cut)),
  );
}

// One cost row and one direction byte per cell. Prefer diagonal moves on ties.
function traceback(a: Tokens, b: Tokens) {
  const m = a.chars.length,
    n = b.chars.length;
  const row = Uint32Array.from({ length: n + 1 }, (_, j) => j);
  const moves = new Uint8Array(m * n);
  for (let i = 1; i <= m; i++) {
    let diag = i - 1;
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const sub = diag + Number(a.chars[i - 1] !== b.chars[j - 1]);
      const del = row[j] + 1;
      diag = row[j];
      const best = Math.min(sub, del, row[j - 1] + 1);
      row[j] = best;
      moves[(i - 1) * n + j - 1] = best === sub ? 0 : best === del ? 1 : 2;
    }
  }
  const result: Diff[] = [];
  let i = m,
    j = n;
  while (i || j) {
    const move = !i ? 2 : !j ? 1 : moves[(i - 1) * n + j - 1];
    if (move !== 2) i--;
    if (move !== 1) j--;
    if (move === 0 && a.chars[i] === b.chars[j]) continue;
    result.push({
      type: move === 1 ? "delete" : move === 2 ? "insert" : "replace",
      expectedIndex: a.positions[i],
      actualIndex: b.positions[j],
      expected: move === 2 ? "" : a.chars[i],
      actual: move === 1 ? "" : b.chars[j],
    });
  }
  return result.reverse();
}
export function grade(
  truth: string,
  actual: string,
  mode: Mode = "oral",
): Grade {
  const a = tokenize(truth, true);
  const oralErrors = align(a, tokenize(actual, true));
  const strictErrors = align(tokenize(truth, false), tokenize(actual, false));
  const errors = mode === "oral" ? oralErrors : strictErrors;
  const len = mode === "oral" ? a.chars.length : a.original.length;
  const distance = errors.length;
  return {
    errors,
    oralErrors,
    strictErrors,
    distance,
    pass: len > 0 && !distance,
    accuracy: len ? Math.max(0, 1 - distance / len) * 100 : 0,
  };
}

export function gradeChapter(
  verses: Verse[],
  actual: string,
  mode: Mode = "oral",
) {
  const expected = verses.map((v) => v.text.normalize("NFC"));
  const result = grade(expected.join("\n"), actual, mode);
  const stream = tokenize(actual, true);
  const patterns = expected.map((t) => Array.from(oralText(t)));
  const hits = verses.map(() => [] as number[]);
  const seen: number[] = [];
  let ambiguous = false;
  // Match complete passages before estimating boundaries for internal edits.
  for (let p = 0; p < stream.chars.length;) {
    const matches = patterns
      .map((_, i) => i)
      .filter(
        (i) =>
          patterns[i].length &&
          patterns[i].every((c, j) => stream.chars[p + j] === c),
      );
    if (!matches.length) {
      p++;
      continue;
    }
    if (matches.length > 1) ambiguous = true;
    const best = matches.sort(
      (a, b) =>
        patterns[b].length - patterns[a].length ||
        hits[a].length - hits[b].length,
    )[0];
    if (!hits[best].length) seen.push(best);
    hits[best].push(p);
    p += patterns[best].length;
  }
  const ids = (test: (i: number) => boolean) =>
    verses.filter((_, i) => test(i)).map((v) => v.id);
  const duplicates = ids((i) => hits[i].length > 1);
  const outOfOrder = ids(
    (i) =>
      seen.includes(i) &&
      seen.some((x, j) => (x - i) * (j - seen.indexOf(i)) < 0),
  );
  const lines = actual.normalize("NFC").split("\n");
  if (!result.oralErrors.length) {
    const rows = verses.map(({ id }, i) => {
      const answer =
        lines.length === verses.length
          ? lines[i]
          : stream.original
              .slice(
                stream.positions[hits[i][0]],
                stream.positions[hits[i][0] + patterns[i].length],
              )
              .join("")
              .trim();
      return { id, actual: answer, result: grade(expected[i], answer, mode) };
    });
    return {
      ...result,
      missing: [],
      duplicates: [],
      outOfOrder: [],
      ambiguous: false,
      rows,
    };
  }
  let offset = 0,
    shift = 0,
    error = 0,
    start = 0;
  const missing: string[] = [];
  const rows = verses.map(({ id }, i) => {
    offset += Array.from(expected[i]).length;
    while (
      error < result.oralErrors.length &&
      result.oralErrors[error].expectedIndex < offset
    ) {
      const e = result.oralErrors[error++];
      shift += Number(e.type === "insert") - Number(e.type === "delete");
    }
    const end =
      i === verses.length - 1
        ? stream.chars.length
        : start + patterns[i].length + shift;
    const hit = hits[i][0];
    if (
      hit !== undefined &&
      !duplicates.length &&
      !outOfOrder.length &&
      (start !== hit || end !== hit + patterns[i].length)
    )
      ambiguous = true;
    const begin = hit ?? start,
      stop = hit === undefined ? end : hit + patterns[i].length;
    let answer = stream.original
      .slice(stream.positions[begin], stream.positions[stop])
      .join("")
      .trim();
    if (
      lines.length === verses.length &&
      !duplicates.length &&
      !outOfOrder.length
    )
      answer = lines[i];
    else if (hit !== undefined)
      answer =
        lines.find((l) => oralText(l) === patterns[i].join("")) ?? answer;
    start = end;
    shift = 0;
    offset++;
    if (!oralText(answer)) missing.push(id);
    const score = grade(expected[i], answer, mode);
    if (
      hit === undefined &&
      oralText(answer) &&
      (score.accuracy < 50 ||
        (!hits[i + 1]?.length &&
          i + 1 < verses.length &&
          lines.length !== verses.length))
    )
      ambiguous = true;
    return { id, actual: answer, result: score };
  });
  return { ...result, missing, duplicates, outOfOrder, ambiguous, rows };
}
// 입력 중에는 남은 정답을 누락으로 처리하지 않도록 가장 가까운 접두사에 정렬한다.
export function liveErrors(truth: string, actual: string): Diff[] {
  const a = tokenize(truth, true),
    b = tokenize(actual, true);
  if (!b.chars.length) return [];
  const row = costs(b.chars, a.chars);
  let best = Math.min(b.chars.length, a.chars.length);
  for (let j = 0; j < row.length; j++)
    if (
      row[j] < row[best] ||
      (row[j] === row[best] &&
        Math.abs(j - b.chars.length) < Math.abs(best - b.chars.length))
    )
      best = j;
  return align(windowOf(a, 0, best), b);
}
