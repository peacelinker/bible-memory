import type { Grade } from "../engine";
export const shown = (x: string) =>
  x === " " ? "␣" : x === "\n" ? "↵" : x || "∅";
const names = { insert: "＋ 추가", delete: "− 누락", replace: "↔ 치환" };
export function Result({ g, hint }: { g: Grade; hint: boolean }) {
  return (
    <div className="stack">
      <b className={g.pass ? "ok" : "bad"}>
        {g.pass ? (hint ? "✓ 단서 사용 일치" : "✓ 완전 일치") : "✗ 불일치"} ·{" "}
        {g.accuracy.toFixed(2)}% · 오류 {g.distance}개
      </b>
      {g.errors.slice(0, 80).map((e, i) => (
        <div key={i}>
          {e.expectedIndex + 1}번째 {names[e.type]}　
          <del className="bad">{shown(e.actual)}</del> →{" "}
          <strong className="ok">{shown(e.expected)}</strong>
        </div>
      ))}
      {g.errors.length > 80 && <small>처음 80개 오류 표시</small>}
    </div>
  );
}
export function speak(set: (s: string) => void) {
  const w = window as any,
    Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Speech)
    return alert(
      "이 브라우저는 음성 인식을 지원하지 않습니다. 직접 입력해 주세요.",
    );
  if (
    !confirm(
      "브라우저가 음성을 외부 서버로 전송할 수 있습니다. 앱은 녹음을 저장하지 않습니다. 조사와 어미 인식 오류를 확인한 뒤 채점하세요.",
    )
  )
    return;
  const r = new Speech();
  r.lang = "ko-KR";
  r.onresult = (e: any) => set(e.results[0][0].transcript);
  r.onerror = () =>
    alert("인식하지 못했습니다. 직접 입력하거나 다시 시도하세요.");
  r.start();
}
