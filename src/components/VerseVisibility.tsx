import { Eye, EyeOff } from "lucide-react";
export function VerseVisibility({
  hidden,
  toggle,
}: {
  hidden: boolean;
  toggle: () => void;
}) {
  return (
    <button onClick={toggle} aria-pressed={hidden}>
      {hidden ? <Eye size={18} /> : <EyeOff size={18} />}
      {hidden ? "성구 다시 보기" : "성구 전체 가리기"}
    </button>
  );
}
export function HiddenVerse() {
  return (
    <p role="status" className="mask-note">
      성구가 가려졌습니다. 기억나는 내용을 소리 내어 암송하거나 아래에 입력해
      보세요.
    </p>
  );
}
