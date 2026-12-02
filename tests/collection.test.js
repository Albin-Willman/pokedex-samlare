import { test } from "node:test";
import assert from "node:assert/strict";
import { createCollection } from "../collection.js";

// The real Pokédex shape: 1025 numbers over 9 generations.
const ENDS = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
const dex = Array.from({ length: 1025 }, (_, i) => [i + 1, ENDS.findIndex(e => i + 1 <= e) + 1]);

function memory(initial = {}) {
  const data = { ...initial };
  return {
    data,
    writes: 0,
    getItem(k) { return k in data ? data[k] : null; },
    setItem(k, v) { this.writes++; data[k] = String(v); },
  };
}
const make = (storage = memory()) => ({ storage, c: createCollection({ storage, dex }) });

test("loads today's stored format", () => {
  const { c } = make(memory({ "pokedex-samling-v1": "[1,4,7,25]" }));
  assert.equal(c.progress().owned, 4);
  assert.ok(c.has(25));
  assert.ok(!c.has(26));
});

test("saves in the same format under the same key", () => {
  const { c, storage } = make();
  c.set(25, true);
  c.set(1, true);
  assert.deepEqual(JSON.parse(storage.data["pokedex-samling-v1"]).sort((a, b) => a - b), [1, 25]);
});

test("corrupt or out-of-range saved data loads what it can and writes nothing", () => {
  for (const raw of ["not json", '{"a":1}', "[0, 1026, -3, 2.5, \"7\", 12]"]) {
    const s = memory({ "pokedex-samling-v1": raw });
    const { c } = make(s);
    assert.equal(s.writes, 0);
    assert.equal(s.data["pokedex-samling-v1"], raw);
    assert.deepEqual(c.progress().owned, raw.includes("12") ? 1 : 0);
  }
});

test("storage that throws never breaks the collection", () => {
  const storage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  const c = createCollection({ storage, dex });
  c.set(1, true);
  assert.ok(c.has(1));
});

test("set without a change does nothing", () => {
  const { c, storage } = make();
  let events = 0;
  c.onChange(() => events++);
  assert.equal(c.set(5, false), null);
  c.set(5, true);
  assert.equal(c.set(5, true), null);
  assert.equal(c.set(9999, true), null);
  assert.equal(events, 1);
  assert.equal(storage.writes, 1);
});

test("milestones: generation complete", () => {
  const { c } = make();
  for (let n = 152; n < 251; n++) assert.notEqual(c.set(n, true)?.kind, "gen");
  assert.deepEqual(c.set(251, true), { kind: "gen", gen: 2 });
});

test("milestones: every 50th, and removal never counts", () => {
  const { c } = make();
  for (let n = 1; n < 50; n++) c.set(n, true);
  assert.deepEqual(c.set(50, true), { kind: "fifty", count: 50 });
  assert.equal(c.set(50, false), null);
  assert.deepEqual(c.set(50, true), { kind: "fifty", count: 50 });
});

test("milestones: generation beats every-50th, all beats generation", () => {
  const { c } = make();
  for (let n = 252; n <= 300; n++) c.set(n, true); // 49 owned in gen 3
  for (let n = 1; n < 151; n++) c.set(n, true);    // 199 owned
  assert.deepEqual(c.set(151, true), { kind: "gen", gen: 1 }); // 200th, but gen wins
  const { c: full } = make();
  for (let n = 1; n < 1025; n++) full.set(n, true);
  assert.deepEqual(full.set(1025, true), { kind: "all" });
});

test("progress per generation", () => {
  const { c } = make();
  c.set(1, true); c.set(152, true); c.set(1025, true);
  const p = c.progress();
  assert.equal(p.owned, 3);
  assert.equal(p.total, 1025);
  assert.equal(p.gens.length, 9);
  assert.deepEqual(p.gens[0], { gen: 1, owned: 1, size: 151 });
  assert.deepEqual(p.gens[8], { gen: 9, owned: 1, size: 120 });
});

test("backup code round-trips: empty, mixed, all", () => {
  for (const nums of [[], [1, 8, 9, 25, 133, 1024, 1025], dex.map(([n]) => n)]) {
    const { c } = make();
    nums.forEach(n => c.set(n, true));
    const { c: other } = make();
    assert.ok(other.restore(c.code()));
    assert.equal(other.progress().owned, nums.length);
    nums.forEach(n => assert.ok(other.has(n)));
  }
});

test("codes from the first shipped app still restore, and are produced identically", () => {
  // Made by the encoder in commit 2f65e27 with #1, #2, #25, #133 and #134 owned.
  const SHIPPED = "PKD1-AwAAAQAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const { c } = make();
  assert.equal(c.checkCode(SHIPPED), 5);
  assert.ok(c.restore(SHIPPED));
  for (const n of [1, 2, 25, 133, 134]) assert.ok(c.has(n));
  assert.equal(c.code(), SHIPPED);
});

test("checkCode reads without changing anything; bad codes are rejected", () => {
  const { c: src } = make();
  src.set(7, true);
  const { c, storage } = make();
  let events = 0;
  c.onChange(() => events++);
  assert.equal(c.checkCode(src.code()), 1);
  assert.equal(c.progress().owned, 0);
  assert.equal(storage.writes, 0);
  for (const bad of ["", "hej", "PKD1-", "PKD1-!!!", "PKD2-AAAA"]) {
    assert.equal(c.checkCode(bad), null);
    assert.equal(c.restore(bad), false);
  }
  assert.equal(events, 0);
});

test("restore accepts surrounding whitespace and line breaks", () => {
  const { c: src } = make();
  src.set(3, true);
  const code = src.code();
  const { c } = make();
  assert.ok(c.restore(`  ${code.slice(0, 40)}\n${code.slice(40)}  `));
  assert.ok(c.has(3));
});

test("onChange payloads", () => {
  const { c: src } = make();
  src.set(2, true);
  const { c } = make();
  const seen = [];
  c.onChange(e => seen.push(e));
  c.set(10, true);
  c.set(10, false);
  c.restore(src.code());
  assert.deepEqual(seen, [{ n: 10, on: true }, { n: 10, on: false }, { n: null }]);
});
