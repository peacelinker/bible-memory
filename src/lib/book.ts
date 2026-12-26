import type { Verse } from "../engine";
import report from "../../data/verification-report.json";
import manifest from "../../data/manifest.json";
declare const __APPROVED__: string;
export { report, manifest };
export const approved =
  !!__APPROVED__ &&
  report.sha256 === __APPROVED__ &&
  report.verified === 404 &&
  !report.conflicts;
export async function loadBook(): Promise<Verse[]> {
  if (!approved) return [];
  const raw = (await import("../../data/verified/revelation.krv.json?raw"))
    .default;
  const sha = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)),
  );
  if (
    Array.from(sha, (b) => b.toString(16).padStart(2, "0")).join("") !==
    __APPROVED__
  )
    throw Error("본문 무결성 오류");
  return JSON.parse(raw);
}
