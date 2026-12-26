import { get, set, del } from "idb-keyval";
import { api } from "./api";
import { empty, parseState, type State } from "./state";
type Snapshot = { state: State; version: number; dirty: boolean };
const key = (id: string) => "cheonguk:v4:" + id;
export async function start(id: string) {
  const remote = await api("load");
  const cached = await get<Snapshot>(key(id));
  if (cached?.dirty) return { ...cached, state: parseState(cached.state) };
  const snap = {
    version: remote.version,
    state: remote.state ? parseState(remote.state) : empty(),
    dirty: false,
  };
  await set(key(id), snap);
  return snap;
}
export function queue(
  id: string,
  version: number,
  status: (s: string) => void,
  expired: () => void,
) {
  let chain = Promise.resolve(),
    closed = false,
    current: State | undefined;
  function save(state: State) {
    current = state;
    status("저장 대기");
    chain = chain
      .then(async () => {
        if (closed) return;
        await set(key(id), { state, version, dirty: true });
        if (!navigator.onLine) {
          status("오프라인 · 저장 대기");
          return;
        }
        if (state !== current) return;
        const res = await api("save", { state, version });
        version = res.version;
        if (closed) return;
        await set(key(id), { state, version, dirty: false });
        if (current === state) {
          current = undefined;
          status("동기화 완료");
        }
      })
      .catch((e) => {
        if (e.status === 401 || e.status === 403) {
          closed = true;
          expired();
          return;
        }
        status(e.status === 409 ? "기기 간 변경 충돌" : "저장 대기 · 재시도");
      });
  }
  return {
    save,
    retry: () => {
      if (current) save(current);
    },
    stop: async (clear = false) => {
      closed = true;
      await chain;
      if (clear) await del(key(id));
    },
  };
}
export const clearLocal = (id: string) => del(key(id));
