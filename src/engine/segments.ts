export type Segment = { start: number; end: number; text: string };
// UTF-16 offsets of the first word in each following segment. Bump when rules or overrides change.
export const boundaryVersion = 1;
const reviewed: Record<string, number[]> = { "1:1": [13, 28, 40, 53, 68] };
export function segments(
  text: string,
  id = "",
  cuts = reviewed[id],
  width = 17,
): Segment[] {
  if (!text) return [];
  const words = [...text.matchAll(/\S+/gu)];
  const offsets = words.map((w) => w.index);
  if (
    cuts &&
    cuts.some((pos, i) => pos <= (cuts[i - 1] ?? 0) || !offsets.includes(pos))
  )
    throw Error("잘못된 청킹 경계");
  if (!cuts) {
    // Minimize the cost of the complete partition, including an overly short tail.
    const n = words.length,
      cost = Array(n + 1).fill(Infinity),
      next: number[] = [];
    cost[n] = 0;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j <= n; j++) {
        const a = words[j - 1][0],
          b = words[j]?.[0] ?? "";
        const len = offsets[j - 1] + a.length - offsets[i];
        const breakCost =
          j === n
            ? 0
            : /[,.!?;:。]$/u.test(a)
              ? -6
              : /^(그|이|저|각|내|네|한|두|세|모든|또|곧|및|그러나|그리고|반드시|속히|또한|이에|이는|다시|오직|만일|어떤|새|다른|여러|큰|작은|많은|하지|못하|아니)$|의$/.test(
                    a,
                  )
                ? 50
                : /^(것|자들|수|때|바|후에|중에|같이|같은|위에|아래|가운데|앞에|뒤에|대로|함께)([은는을를가이도에]|이라)?$/.test(
                      b,
                    )
                  ? 20
                  : /(?:하니|하되|는데|하며|므로|더라|하라|니라|하고|으며|거늘|하매|되니|하여|이요|이라|도다|으니|시니|하사|리니|이르되|하더니)$/.test(
                        a,
                      )
                    ? -5
                    : /^(또|그러나|이에|그러므로|그런즉|만일|이는|그리고)$/.test(
                          b,
                        )
                      ? -4
                      : /[한던운된을는]/.test(a.at(-1)!)
                        ? 5
                        : /[며고니라]$/.test(a)
                          ? -2
                          : 1;
        const score =
          cost[j] +
          breakCost +
          ((len - width) / (width * 0.34)) ** 2 +
          (len < 6 ? 6 : 0) +
          2;
        if (score < cost[i]) {
          cost[i] = score;
          next[i] = j;
        }
      }
    }
    cuts = [];
    for (let j = next[0]; j < n; j = next[j]) cuts.push(offsets[j]);
  }
  return [...cuts, text.length].map((end, i) => {
    const start = cuts[i - 1] ?? 0;
    return { start, end, text: text.slice(start, end) };
  });
}
export function chunks(text: string, size?: number) {
  // Legacy fixed-width utility for unspaced strings. Verse practice always uses segments.
  if (size !== undefined && !/\s/.test(text)) {
    const chars = Array.from(text),
      w = Math.max(1, Math.floor(size) || 18);
    return Array.from({ length: Math.ceil(chars.length / w) }, (_, i) =>
      chars.slice(i * w, (i + 1) * w).join(""),
    );
  }
  return segments(text, "", undefined, size).map((s) => s.text);
}
