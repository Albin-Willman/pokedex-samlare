// Collection: the Pokédex numbers he owns a card of. See GLOSSARY.md.
// Owns saving/loading, the backup code and milestone detection.

// Changing the key or the stored format would lose his saved collection.
const KEY = "pokedex-samling-v1";
const PREFIX = "PKD1-";

/**
 * @param {{ storage: { getItem(k: string): string | null, setItem(k: string, v: string): void },
 *           dex: Array<[number, number]> }} deps  dex = [[pokédex number, generation], …]
 */
export function createCollection({ storage, dex }) {
  const total = dex.length;
  const genOf = new Map(dex);
  const genSize = new Map();
  for (const [, g] of dex) genSize.set(g, (genSize.get(g) || 0) + 1);
  const valid = n => Number.isInteger(n) && genOf.has(n);

  let owned = load();
  const listeners = [];

  function load() {
    try {
      const raw = JSON.parse(storage.getItem(KEY) || "[]");
      return new Set(Array.isArray(raw) ? raw.filter(valid) : []);
    } catch (e) {
      return new Set();
    }
  }
  function save() {
    try { storage.setItem(KEY, JSON.stringify([...owned])); } catch (e) {}
  }
  const emit = change => listeners.forEach(fn => fn(change));

  function milestone(n) {
    if (owned.size === total) return { kind: "all" };
    const g = genOf.get(n);
    let inGen = 0;
    for (const m of owned) if (genOf.get(m) === g) inGen++;
    if (inGen === genSize.get(g)) return { kind: "gen", gen: g };
    if (owned.size % 50 === 0) return { kind: "fifty", count: owned.size };
    return null;
  }

  function decode(code) {
    const m = String(code).trim().match(/^PKD1-([A-Za-z0-9+/=\s]+)$/);
    if (!m) return null;
    let bin;
    try { bin = atob(m[1].replace(/\s/g, "")); } catch (e) { return null; }
    const set = new Set();
    for (const [n] of dex) if (bin.charCodeAt((n - 1) >> 3) & (1 << ((n - 1) & 7))) set.add(n);
    return set;
  }

  return {
    has: n => owned.has(n),

    set(n, on) {
      if (!valid(n) || owned.has(n) === on) return null;
      on ? owned.add(n) : owned.delete(n);
      save();
      emit({ n, on });
      return on ? milestone(n) : null;
    },

    progress() {
      const counts = new Map();
      for (const n of owned) counts.set(genOf.get(n), (counts.get(genOf.get(n)) || 0) + 1);
      const gens = [...genSize].sort((a, b) => a[0] - b[0])
        .map(([gen, size]) => ({ gen, owned: counts.get(gen) || 0, size }));
      return { owned: owned.size, total, gens };
    },

    code() {
      const max = Math.max(0, ...dex.map(([n]) => n));
      const bytes = new Uint8Array(Math.ceil(max / 8));
      for (const n of owned) bytes[(n - 1) >> 3] |= 1 << ((n - 1) & 7);
      return PREFIX + btoa(String.fromCharCode(...bytes));
    },

    checkCode(code) {
      const set = decode(code);
      return set ? set.size : null;
    },

    restore(code) {
      const set = decode(code);
      if (!set) return false;
      owned = set;
      save();
      emit({ n: null });
      return true;
    },

    onChange(fn) { listeners.push(fn); },
  };
}
