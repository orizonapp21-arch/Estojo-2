// Armazenamento local: preferências (localStorage) e temas/histórico (IndexedDB).

export const PRESETS = {
  portrait34: { label: "Retrato 3:4", w: 3, h: 4 },
  square: { label: "Quadrado 1:1", w: 1, h: 1 },
  landscape43: { label: "Paisagem 4:3", w: 4, h: 3 },
  tall916: { label: "Alto 9:16", w: 9, h: 16 },
};

const PREFS_KEY = "a9.prefs.v1";
const DEFAULTS = {
  preset: "portrait34",
  activeThemeId: null,
  reduceMotion: false,
  haptics: true,
  autoSavePhotos: true,
  timer: 3,
  installedApps: [],
};

let memory = null;
function readPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") };
  } catch {
    return { ...DEFAULTS, ...(memory || {}) };
  }
}

export const prefs = Object.assign(new EventTarget(), {
  get() {
    return readPrefs();
  },
  set(patch) {
    const next = { ...readPrefs(), ...patch };
    memory = next;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      /* sem armazenamento: mantém só em memória */
    }
    this.dispatchEvent(new CustomEvent("change", { detail: next }));
    return next;
  },
  reset() {
    memory = null;
    try { localStorage.removeItem(PREFS_KEY); } catch { /* ignora */ }
    this.dispatchEvent(new CustomEvent("change", { detail: readPrefs() }));
  },
});

// ---------- IndexedDB ----------
let dbPromise;
function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("a9-smart-control", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("themes", { keyPath: "id" });
      db.createObjectStore("history", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function collection(name) {
  return {
    all: async () => ((await run(name, "readonly", (s) => s.getAll())) || []).sort((a, b) => b.createdAt - a.createdAt),
    get: (id) => run(name, "readonly", (s) => s.get(id)),
    put: (item) => run(name, "readwrite", (s) => s.put(item)),
    remove: (id) => run(name, "readwrite", (s) => s.delete(id)),
    clear: () => run(name, "readwrite", (s) => s.clear()),
  };
}

export const themes = collection("themes");
export const history = collection("history");

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
