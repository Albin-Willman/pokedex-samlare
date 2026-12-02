// Browser smoke test: drives headless Chrome over the DevTools protocol (no dependencies).
// Usage: node tests/smoke.mjs <base-url>   (tools/check.sh serves the repo and runs it)
// Gotchas when adding steps: element ids like `name` clash with window globals, so look
// elements up with $("id"); top-level const persists between evaluations, so the $ helper
// is defined once in setup().
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const BASE = process.argv[2] || "http://localhost:8765/";
const PORT = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "pokedex-smoke-"));
const chrome = spawn(process.env.CHROME || "google-chrome", [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });

const wait = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0;
const pending = {}, errors = [];

async function connect() {
  for (let t = 0; t < 50; t++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = tabs.find(x => x.type === "page");
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
        ws.onmessage = m => {
          const d = JSON.parse(m.data);
          if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description);
          if (pending[d.id]) { pending[d.id](d); delete pending[d.id]; }
        };
        return;
      }
    } catch (e) { /* Chrome still starting */ }
    await wait(200);
  }
  throw new Error("Chrome did not start");
}
const cmd = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
async function ev(expression) {
  const d = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (d.result?.exceptionDetails) throw new Error(`${expression}\n${d.result.exceptionDetails.exception?.description}`);
  return d.result?.result?.value;
}
async function load(fresh) {
  if (fresh) await ev("localStorage.clear()");
  await cmd("Page.navigate", { url: BASE });
  for (let t = 0; t < 50; t++) {
    await wait(100);
    if (await ev("document.querySelectorAll('.c').length === 1025 && document.getElementById('gens').children.length === 10").catch(() => false)) break;
  }
  await ev(`window.$ = id => document.getElementById(id);
    window.visible = () => [...document.querySelectorAll('.c')].filter(c => !c.hidden).map(c => +c.dataset.n);
    window.tap = n => document.querySelector('.c[data-n="' + n + '"]').click();
    window.search = q => { $("q").value = q; $("q").dispatchEvent(new Event("input")); };`);
}
const steps = [];
const step = (name, fn) => steps.push([name, fn]);

// ---- steps -------------------------------------------------------------
step("loads all 1025 with sprites", async () => {
  await cmd("Runtime.enable");
  await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cmd("Page.navigate", { url: BASE }); await wait(300);
  await load(true);
  assert.equal(await ev("document.querySelectorAll('.c').length"), 1025);
  const widths = await ev(`Promise.all([1, 151, 906, 1025].map(n => new Promise(res => {
    const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = "sprites/" + n + ".png"; })))`);
  assert.deepEqual(widths, [96, 96, 96, 96]);
});

step("a collection saved by earlier versions loads unchanged", async () => {
  await ev(`localStorage.setItem("pokedex-samling-v1", "[1,2,133,134]")`);
  await load(false);
  assert.equal(await ev(`$("have").textContent`), "4");
  assert.equal(await ev(`$("left").textContent`), "1021");
});

step("fast mode: tap toggles, toast, undo", async () => {
  await ev("tap(25)");
  assert.equal(await ev(`$("have").textContent`), "5");
  assert.equal(await ev(`$("toastText").textContent`), "Pikachu tillagd!");
  assert.equal(await ev(`$("pct").textContent`), "0,5%");
  await ev(`tap(25); $("undo").click()`);
  assert.equal(await ev(`$("have").textContent`), "5");
});

step("filters and search", async () => {
  await ev(`document.querySelector('[data-show=has]').click()`);
  assert.deepEqual(await ev("visible()"), [1, 2, 25, 133, 134]);
  await ev(`document.querySelector('[data-show=all]').click(); search("pika")`);
  assert.deepEqual(await ev("visible()"), [25]);
  await ev(`search("flabebe")`);
  assert.deepEqual(await ev("visible()"), [669]);
  await ev(`search("#25")`);
  assert.equal(await ev("visible().length"), 11);
  await ev(`$("clear").click(); document.querySelector('[data-gen="1"]').click()`);
  assert.equal(await ev("visible().length"), 151);
  assert.equal(await ev(`document.querySelector('[data-gen="1"] i').textContent`), "5/151");
  await ev(`document.querySelector('[data-gen="0"]').click()`);
});

step("settings: name and mode persist", async () => {
  await ev(`$("gear").click(); $("name").value = "Theo"; $("name").dispatchEvent(new Event("input"));
    document.querySelector('[data-mode=info]').click()`);
  assert.equal(await ev(`$("title").textContent`), "Theos Pokédex");
  await ev(`$("name").value = "Elias"; $("name").dispatchEvent(new Event("input")); $("dlg").close()`);
  await load(false);
  assert.equal(await ev(`$("title").textContent`), "Elias Pokédex");
});

step("info mode: card, evolution line, toggle from card", async () => {
  await ev("tap(133)");
  assert.equal(await ev(`$("info").open`), true);
  assert.equal(await ev(`$("have").textContent`), "5", "tap in info mode must not toggle");
  assert.equal(await ev(`document.querySelectorAll('#info .ev').length`), 9);
  await ev(`document.querySelector('[data-go="136"]').click()`);
  assert.equal(await ev(`$("iName").textContent`), "Flareon");
  await ev(`document.querySelector('[data-toggle]').click()`);
  assert.equal(await ev(`$("have").textContent`), "6");
  assert.equal(await ev(`$("iMsg").textContent`), "Flareon tillagd!");
  await ev(`$("info").close(); tap(6)`);
  const facts = await ev(`[...document.querySelectorAll('#info dd')].map(d => d.textContent).join(", ")`);
  assert.equal(facts, "Kanto, 1, 1,7 m, 90,5 kg, Eld / Flyg, Saknas");
  await ev(`$("info").close(); tap(150)`);
  assert.equal(await ev(`document.querySelector('#info .flag').textContent`), "Legendarisk");
  await ev(`$("info").close()`);
});

step("backup code restores into an empty collection", async () => {
  await ev(`$("gear").click()`);
  const code = await ev(`$("code").value`);
  assert.match(code, /^PKD1-/);
  await load(true);
  assert.equal(await ev(`$("have").textContent`), "0");
  await ev(`$("gear").click(); $("code").value = ${JSON.stringify(code)}; $("restore").click()`);
  assert.match(await ev(`$("msg").textContent`), /innehåller 6 Pokémon/);
  await ev(`$("restore").click()`);
  assert.equal(await ev(`$("have").textContent`), "6");
});

// ---- run ----------------------------------------------------------------
let failed = 0;
try {
  await connect();
  for (const [name, fn] of steps) {
    try { await fn(); console.log(`✔ ${name}`); }
    catch (e) { failed++; console.log(`✖ ${name}\n  ${e.message.split("\n").join("\n  ")}`); break; }
  }
  if (errors.length) { failed++; console.log("✖ page script errors:\n  " + errors.join("\n  ")); }
} finally {
  ws?.close(); chrome.kill();
  await wait(200);
  rmSync(profile, { recursive: true, force: true });
}
console.log(failed ? "smoke: FAILED" : "smoke: ok");
process.exit(failed ? 1 : 0);
