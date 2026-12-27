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
  return <em className="mask-note">천천히 떠올려 보세요</em>;
}
