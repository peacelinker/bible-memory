const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY;
const slot = "heaven.session." + url;
export const hasSession = () => !!sessionStorage.getItem(slot);
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api(
  action: string,
  body: Record<string, unknown> = {},
): Promise<any> {
  if (!key || !url) throw new ApiError("서버 연결 설정을 확인해 주세요.", 503);
  const token = sessionStorage.getItem(slot) || "";
  const response = await fetch(url + "/functions/v1/gateway", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ ...body, action }),
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
    credentials: "omit",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result == null) {
    if (response.status === 401 && sessionStorage.getItem(slot) === token)
      sessionStorage.removeItem(slot);
    throw new ApiError(
      result?.message || "서버에서 요청을 처리하지 못했습니다.",
      response.status,
    );
  }
  if (result.token) {
    sessionStorage.setItem(slot, result.token);
    delete result.token;
  }
  return result;
}
export async function logout() {
  const token = sessionStorage.getItem(slot);
  const done = token ? api("logout").catch(() => {}) : null;
  sessionStorage.removeItem(slot);
  await done;
}
