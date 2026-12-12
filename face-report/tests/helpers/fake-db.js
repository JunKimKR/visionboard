// 테스트용 가짜 db. 실제 db 기능(런타임 계약 0.2.110)의 모양을 따른다.
// 브라우저 테스트(가짜 window.claude)에서도 쓰므로 Node 전용 API를 쓰지 않는다.
// 지원 범위: doc/collection, where("=="), orderBy(하나), limit, get, set, delete, add, doc().collection()

const SEGMENT = /^[A-Za-z0-9_\-.~:@+]+$/;
const MAX_BODY_BYTES = 256 * 1024;
const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// 실제 db처럼 잘못된 경로는 TypeError를 바로 던진다. parity 0 = 문서(짝수), 1 = 컬렉션(홀수).
function checkPath(path, parity) {
  if (typeof path !== "string" || !path) throw new TypeError("path must be a non-empty string");
  const segs = path.split("/");
  if (segs.length > 16 || path.length > 1000) throw new TypeError("path is too long");
  for (const s of segs) {
    if (!SEGMENT.test(s) || s === "." || s === ".." || s.length > 200) throw new TypeError(`bad path segment "${s}"`);
  }
  if (segs.length % 2 !== parity) {
    throw new TypeError(`${parity ? "collection" : "document"} path needs an ${parity ? "odd" : "even"} number of segments, got ${segs.length}`);
  }
}

function autoId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => ID_CHARS[b % ID_CHARS.length]).join("");
}

function deepFreeze(v) {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const x of Object.values(v)) deepFreeze(x);
  }
  return v;
}

const lastSegment = (path) => path.slice(path.lastIndexOf("/") + 1);
const dbError = (code, message) => ({ code, message });

// writeDelayMs: 쓰기(set/delete)를 늦춰 실제 db 왕복 시간을 흉내 낸다(연타 테스트용).
export function createFakeDb({ hangReads = false, writeDelayMs = 0 } = {}) {
  const docs = new Map(); // 문서 경로 -> 본문(postMessage처럼 structuredClone으로 보관)
  const never = () => new Promise(() => {});
  const writeDelay = () => (writeDelayMs > 0 ? new Promise((r) => setTimeout(r, writeDelayMs)) : null);
  const metadata = () => ({ fromCache: false, hasPendingWrites: false });

  function snapshot(path) {
    const body = docs.get(path);
    const data = body === undefined ? undefined : deepFreeze(structuredClone(body));
    return Object.freeze({ id: lastSegment(path), exists: body !== undefined, data: () => data, metadata: metadata() });
  }

  function docRef(path) {
    checkPath(path, 0);
    return {
      id: lastSegment(path),
      path,
      async get() {
        if (hangReads) return never();
        return snapshot(path);
      },
      async set(data) {
        await writeDelay();
        if (!data || typeof data !== "object" || Array.isArray(data)) throw dbError("invalid_argument", "body must be an object");
        if (new TextEncoder().encode(JSON.stringify(data)).length > MAX_BODY_BYTES) throw dbError("invalid_argument", "body is over 256 KiB");
        docs.set(path, structuredClone(data));
      },
      async delete() {
        await writeDelay();
        docs.delete(path);
      },
      collection: (sub) => colRef(`${path}/${sub}`),
    };
  }

  function query(colPath, state) {
    const next = (patch) => query(colPath, { ...state, ...patch });
    return {
      where(field, op, value) {
        if (op !== "==") throw new Error(`fake db supports only "==" filters (got ${op})`);
        return next({ filters: [...state.filters, { field, value }] });
      },
      orderBy: (field, dir = "asc") => next({ orders: [...state.orders, { field, dir }] }),
      limit: (n) => next({ limit: n }),
      async get() {
        if (hangReads) return never();
        const { filters, orders, limit } = state;
        if (filters.length > 10 || orders.length > 1) throw dbError("invalid_argument", "too many filters or orderBy");
        if (limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= 1000)) throw dbError("invalid_argument", "limit must be 1-1000");
        const depth = colPath.split("/").length + 1;
        let paths = [...docs.keys()]
          .filter((p) => p.startsWith(`${colPath}/`) && p.split("/").length === depth)
          .filter((p) => filters.every((f) => docs.get(p)[f.field] === f.value))
          .sort((a, b) => (lastSegment(a) < lastSegment(b) ? -1 : lastSegment(a) > lastSegment(b) ? 1 : 0));
        if (orders.length) {
          const { field, dir } = orders[0];
          paths.sort((p, q) => {
            const a = docs.get(p)[field];
            const b = docs.get(q)[field];
            if (a === undefined || b === undefined) return (a === undefined) - (b === undefined); // 필드가 없으면 맨 뒤
            const c = a < b ? -1 : a > b ? 1 : 0;
            return dir === "desc" ? -c : c;
          });
        }
        if (limit !== null) paths = paths.slice(0, limit);
        const list = paths.map(snapshot);
        return Object.freeze({ docs: list, size: list.length, empty: list.length === 0, metadata: metadata() });
      },
    };
  }

  function colRef(path) {
    checkPath(path, 1);
    return {
      ...query(path, { filters: [], orders: [], limit: null }),
      path,
      doc: (id) => docRef(`${path}/${id === undefined ? autoId() : id}`),
      async add(data) {
        const ref = docRef(`${path}/${autoId()}`);
        await ref.set(data);
        return ref;
      },
    };
  }

  return {
    db: { doc: docRef, collection: colRef },
    dump: () => Object.fromEntries([...docs].map(([p, body]) => [p, structuredClone(body)])),
  };
}
