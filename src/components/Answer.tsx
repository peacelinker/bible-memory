import { useRef, useState, useLayoutEffect, useMemo } from "react";
import { liveErrors } from "../engine";
type Props = {
  truth: string;
  value: string;
  live: boolean;
  whole: boolean;
  guess: boolean;
  set: (v: string) => void;
  compose: (v: boolean) => void;
  composing: boolean;
};
export function Answer({
  truth,
  value,
  live,
  whole,
  guess,
  set,
  compose,
  composing,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [top, scroll] = useState(0);
  const [width, resize] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => resize(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const enabled = live && !composing && !!value;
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
    scroll(ref.current?.scrollTop || 0);
  }, [value, enabled]);
  return (
    <div>
      <div className="answer-wrap">
        <textarea
          ref={ref}
          className={enabled ? "mirrored" : ""}
          aria-label="암송 답안"
          autoComplete="off"
          spellCheck={false}
          value={value}
          rows={whole ? 12 : 5}
          maxLength={whole ? 6500 : 650}
          placeholder={
            guess
              ? "장:절 형식으로 입력하세요"
              : "기억나는 대로 전체를 입력하세요."
          }
          onScroll={(e) => scroll(e.currentTarget.scrollTop)}
          onCompositionStart={() => compose(true)}
          onCompositionEnd={(e) => {
            set(e.currentTarget.value);
            compose(false);
          }}
          onChange={(e) => set(e.target.value)}
        />
        {enabled && (
          <div
            aria-hidden="true"
            className="ink"
            style={{ width }}
          >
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
        <small role="status" className={errors.length ? "bad" : ""}>
          {errors.length
            ? "입력한 부분에서 " +
              errors.length +
              "자 차이" +
              (gaps.size ? " · 세로선은 빠진 글자예요." : "")
            : "입력한 부분이 일치합니다."}
        </small>
      )}
    </div>
  );
}
