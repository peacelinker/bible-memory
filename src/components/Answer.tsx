import { useRef, useState, useLayoutEffect, useMemo } from "react";
import { liveErrors } from "../engine";
type Props = {
  truth: string;
  value: string;
  live: boolean;
  whole: boolean;
  line?: number;
  set: (v: string) => void;
  compose: (v: boolean) => void;
  composing: boolean;
  chunk?: { number: number; matched: boolean };
};
export function Answer({
  truth,
  value,
  live,
  whole,
  line,
  set,
  compose,
  composing,
  chunk,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const lastLine = useRef(line);
  useLayoutEffect(() => {
    if (line === undefined || line === lastLine.current) return;
    lastLine.current = line;
    const el = ref.current!;
    const offset = el.value
      .split("\n")
      .slice(0, line)
      .reduce((n, row) => n + row.length + 1, 0);
    el.focus({ preventScroll: true });
    el.setSelectionRange(offset, offset);
  }, [line]);
  const [focused, setFocused] = useState(false);
  const [top, scroll] = useState(0);
  const [width, resize] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => resize(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const enabled = live && !composing && !!value;
  const unfinished = chunk && !chunk.matched && !focused;
  const errors = useMemo(
    () => (enabled ? liveErrors(truth, value) : []),
    [enabled, truth, value],
  );
  const wrong = new Set(
    errors.filter((e) => e.type !== "delete").map((e) => e.actualIndex),
  );
  const gaps = new Set(
    errors.filter((e) => e.type === "delete").map((e) => e.actualIndex),
  );
  useLayoutEffect(() => {
    if (chunk) {
      const el = ref.current!;
      el.style.height = "auto";
      el.style.height = el.scrollHeight + 2 + "px";
    }
    scroll(ref.current?.scrollTop || 0);
  }, [value, enabled, width, chunk?.number]);
  return (
    <div>
      <div className="answer-wrap">
        <textarea
          ref={ref}
          className={enabled ? "mirrored" : ""}
          aria-label={chunk ? chunk.number + "구간 암송 답안" : "암송 답안"}
          autoComplete="off"
          spellCheck={false}
          value={value}
          rows={chunk ? 1 : whole ? 12 : 5}
          enterKeyHint={chunk ? "next" : undefined}
          maxLength={whole ? 6500 : 650}
          placeholder={
            chunk
              ? chunk.number + "구간 입력"
              : "기억나는 대로 전체를 입력하세요."
          }
          onScroll={(e) => scroll(e.currentTarget.scrollTop)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onCompositionStart={() => compose(true)}
          onCompositionEnd={(e) => {
            set(e.currentTarget.value);
            compose(false);
          }}
          onChange={(e) => set(e.target.value)}
        />
        {enabled && (
          <div aria-hidden="true" className="ink" style={{ width }}>
            <div style={{ transform: "translateY(-" + top + "px)" }}>
              {Array.from(value.normalize("NFC")).map((c, i) =>
                wrong.has(i) || gaps.has(i) ? (
                  <span className={wrong.has(i) ? "bad" : "gap"} key={i}>
                    {c}
                  </span>
                ) : (
                  c
                ),
              )}
              {"\u200b"}
            </div>
          </div>
        )}
      </div>
      {enabled && (
        <small
          role="status"
          className={
            errors.length || unfinished ? "bad" : chunk?.matched ? "ok" : ""
          }
        >
          {errors.length
            ? "입력한 부분에서 " +
              errors.length +
              "자 차이" +
              (gaps.size ? " · 세로선은 빠진 글자예요." : "")
            : chunk
              ? chunk.matched
                ? "✓ 일치"
                : unfinished
                  ? "끝부분 미입력"
                  : "입력 중"
              : "입력한 부분이 일치합니다."}
        </small>
      )}
    </div>
  );
}
