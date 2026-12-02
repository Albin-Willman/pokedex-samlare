// The page: grid, filters, info card, settings. Collection logic lives in collection.js.
import { createCollection } from "./collection.js";
{
const REG = ["Kanto","Johto","Hoenn","Sinnoh","Unova","Kalos","Alola","Galar","Paldea"];
const TOTAL = POKEMON.length;
const $ = id => document.getElementById(id);
const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// localStorage kan saknas eller kasta (t.ex. privat läge); då sparas inget.
let storage;
try { storage = localStorage; storage.getItem("x"); } catch (e) { storage = { getItem: () => null, setItem() {} }; }
const col = createCollection({ storage, dex: POKEMON.map(([n, , g]) => [n, g]) });

const view = { show: "all", gen: 0, q: "" };

const SKEY = "pokedex-installningar-v1";
let prefs = { name: "", mode: "fast" };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(SKEY) || "{}")); } catch (e) {}
const savePrefs = () => { try { localStorage.setItem(SKEY, JSON.stringify(prefs)); } catch (e) {} };

// [namn, färg, ljus bakgrund]
const TYPES = [null, ["Normal","#9fa19f",1], ["Kamp","#ff8000"], ["Flyg","#81b9ef",1], ["Gift","#9141cb"], ["Mark","#915121"],
  ["Sten","#afa981",1], ["Insekt","#91a119"], ["Spöke","#704170"], ["Stål","#60a1b8"], ["Eld","#e62829"], ["Vatten","#2980ef"],
  ["Gräs","#3fa129"], ["Elektrisk","#fac000",1], ["Psykisk","#ef4179"], ["Is","#3dcef3",1], ["Drake","#5060e1"], ["Mörker","#624d4e"], ["Fe","#ef70ef"]];
const kids = {};
for (const p of POKEMON) if (p[4]) (kids[p[4]] = kids[p[4]] || []).push(p[0]);
const dec = x => (x / 10).toLocaleString("sv-SE", { maximumFractionDigits: 1 });
const pad = n => "#" + String(n).padStart(4, "0");

// Rutnätet byggs en gång; filter döljer bara kort.
const grid = $("grid");
grid.innerHTML = POKEMON.map(([n, name]) =>
  `<button class="c" data-n="${n}" aria-pressed="false"><img src="sprites/${n}.png" alt="" loading="lazy" width="72" height="72"><span class="no">${pad(n)}</span><span class="nm">${name}</span></button>`
).join("");
const cards = [...grid.children];
const search = POKEMON.map(([, name]) => norm(name));

function renderGens() {
  const p = col.progress();
  $("gens").innerHTML = `<button data-gen="0" aria-pressed="${view.gen === 0}" aria-label="Alla generationer"><b>Alla</b><i>${p.owned}/${p.total}</i></button>` +
    p.gens.map(({ gen: g, owned, size }) => {
      const r = REG[g - 1];
      return `<button data-gen="${g}" aria-pressed="${view.gen === g}" class="${owned === size ? "done" : ""}" aria-label="Generation ${g}, ${r}" title="${r}"><b>Gen ${g}</b><i>${owned}/${size}</i></button>`;
    }).join("");
}

function renderTop() {
  const h = col.progress().owned, r = h / TOTAL * 100;
  const p = r > 0 && r < 10 ? r.toFixed(1).replace(".", ",") : Math.floor(r);
  $("have").textContent = h;
  $("left").textContent = TOTAL - h;
  $("pct").textContent = p + "%";
  $("ring").setAttribute("stroke-dasharray", `${h / TOTAL * 100} 100`);
  $("ring").style.opacity = h ? 1 : 0;
}

function filter() {
  const q = norm(view.q.trim().replace(/^#/, ""));
  const num = /^\d+$/.test(q) ? +q : 0;
  let shown = 0;
  POKEMON.forEach(([n, , g], i) => {
    const has = col.has(n);
    const ok = (view.show === "all" || (view.show === "has") === has) &&
      (!view.gen || g === view.gen) &&
      (!q || (num ? n === num || String(n).startsWith(q) : search[i].includes(q)));
    cards[i].hidden = !ok;
    if (ok) shown++;
  });
  const e = $("empty");
  e.hidden = shown > 0;
  if (!shown) e.textContent = view.show === "miss" && !q ? "Du har alla här. Snyggt jobbat!" : view.show === "has" && !q ? "Inga här än. Tryck på en Pokémon när du har kortet." : "Ingen Pokémon hittades.";
}

function paint(i) {
  const n = POKEMON[i][0], c = cards[i], has = col.has(n);
  c.classList.toggle("has", has);
  c.setAttribute("aria-pressed", has);
}

function refresh() { renderTop(); renderGens(); filter(); }

// Toast med ångra
let last = null, tTimer = 0;
function toast(text, undo) {
  last = undo;
  $("toastText").textContent = text;
  $("undo").hidden = !undo;
  $("toast").classList.add("show");
  clearTimeout(tTimer);
  tTimer = setTimeout(() => $("toast").classList.remove("show"), 4000);
}

// Allt som ändrar samlingen ritas om härifrån. Omfiltrering väljer varje anropare själv.
col.onChange(({ n }) => {
  if (n) paint(n - 1); else cards.forEach((_, i) => paint(i));
  renderTop(); renderGens();
});

function cheer(i, has, ms) {
  const name = POKEMON[i][1];
  if (!has) return `${name} borttagen`;
  if (ms?.kind === "all") return "WOW! Du har alla 1025!";
  if (ms?.kind === "gen") return `Gen ${ms.gen} ${REG[ms.gen - 1]} är klar!`;
  if (ms?.kind === "fifty") return `${name} – nu har du ${ms.count}!`;
  return `${name} tillagd!`;
}
// Växlar en Pokémon och returnerar texten att visa.
function toggle(i) {
  const n = POKEMON[i][0], has = !col.has(n);
  const ms = col.set(n, has);
  if (has) {
    const c = cards[i];
    c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");
    try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
  }
  return { has, text: cheer(i, has, ms) };
}

grid.addEventListener("click", e => {
  const c = e.target.closest(".c"); if (!c) return;
  const i = +c.dataset.n - 1;
  if (prefs.mode === "info") { showInfo(i); return; }
  // Behåll kortet synligt tills nästa filtrering, så det inte hoppar iväg under fingret.
  const { has, text } = toggle(i);
  toast(text, () => { col.set(POKEMON[i][0], !has); filter(); });
});

// Tryck utanför en dialog stänger den.
function outside(d, e) {
  if (e.target !== d) return false;
  const r = d.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}

// Infokort
const info = $("info");
function evoLine(n) {
  let root = n;
  while (POKEMON[root - 1][4]) root = POKEMON[root - 1][4];
  const stages = [[root]];
  while (true) {
    const next = stages[stages.length - 1].flatMap(m => kids[m] || []);
    if (!next.length) break;
    stages.push(next);
  }
  if (stages.length === 1) return '<p class="none">Den här Pokémon utvecklas inte.</p>';
  const stacked = stages.some(st => st.length > 2);
  return `<div class="evo${stacked ? " col" : ""}">` + stages.map(st => '<div class="st">' + st.map(m =>
    `<button class="ev${col.has(m) ? " has" : ""}${m === n ? " cur" : ""}" data-go="${m}" aria-label="${POKEMON[m - 1][1]}"><img src="sprites/${m}.png" alt=""><span>${POKEMON[m - 1][1]}</span></button>`
  ).join("") + "</div>").join('<span class="ar" aria-hidden="true">›</span>') + "</div>";
}
function showInfo(i, msg = "") {
  const [n, name, g, types, , h, w, flag] = POKEMON[i];
  const has = col.has(n);
  $("infoBody").innerHTML = `
    <button class="x" data-close aria-label="Stäng">×</button>
    <div class="ihead">
      <img src="sprites/${n}.png" alt="">
      <div>
        <span class="no">${pad(n)}</span>
        <h2 id="iName">${name}</h2>
        ${flag ? `<span class="flag">${flag === 2 ? "Mytisk" : "Legendarisk"}</span>` : ""}
        <div class="types">${types.map(t => `<span class="ty${TYPES[t][2] ? " lt" : ""}" style="background:${TYPES[t][1]}">${TYPES[t][0]}</span>`).join("")}</div>
      </div>
    </div>
    <div class="ibody">
      <dl class="facts">
        <div><dt>Kommer från</dt><dd>${REG[g - 1]}</dd></div>
        <div><dt>Generation</dt><dd>${g}</dd></div>
        <div><dt>Längd</dt><dd>${dec(h)} m</dd></div>
        <div><dt>Vikt</dt><dd>${dec(w)} kg</dd></div>
        <div><dt>Typ</dt><dd>${types.map(t => TYPES[t][0]).join(" / ")}</dd></div>
        <div><dt>Samling</dt><dd>${has ? "Har den" : "Saknas"}</dd></div>
      </dl>
      <h3>Utveckling</h3>
      ${evoLine(n)}
      <button class="have${has ? " on" : ""}" data-toggle="${i}">${has ? "Ta bort från samlingen" : "Jag har den!"}</button>
      <div class="msg" id="iMsg">${msg}</div>
    </div>`;
  if (!info.open) info.showModal();
  info.scrollTop = 0;
}
info.addEventListener("click", e => {
  if (outside(info, e) || e.target.closest("[data-close]")) { info.close(); return; }
  const go = e.target.closest("[data-go]");
  if (go) { showInfo(+go.dataset.go - 1); return; }
  const t = e.target.closest("[data-toggle]");
  if (t) { const i = +t.dataset.toggle; showInfo(i, toggle(i).text); }
});
info.addEventListener("close", filter);

$("undo").addEventListener("click", () => {
  if (last) last();
  last = null;
  $("toast").classList.remove("show");
});

document.querySelector(".seg").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  view.show = b.dataset.show;
  document.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-pressed", x === b));
  filter(); window.scrollTo({ top: 0 });
});

$("gens").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  view.gen = +b.dataset.gen;
  renderGens(); filter(); window.scrollTo({ top: 0 });
});

$("q").addEventListener("input", e => {
  view.q = e.target.value;
  $("clear").hidden = !view.q;
  filter();
});
$("q").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
$("clear").addEventListener("click", () => {
  $("q").value = ""; view.q = ""; $("clear").hidden = true; filter(); $("q").focus();
});

const dlg = $("dlg");
function applyPrefs() {
  const nm = prefs.name.trim();
  $("title").textContent = nm ? nm + (/[sxz]$/i.test(nm) ? "" : "s") + " Pokédex" : "Min Pokédex";
  document.querySelectorAll(".modes button").forEach(b => b.setAttribute("aria-checked", b.dataset.mode === prefs.mode));
}
$("gear").addEventListener("click", () => {
  $("code").value = col.code(); $("msg").textContent = "";
  $("name").value = prefs.name;
  dlg.showModal();
});
dlg.addEventListener("click", e => { if (outside(dlg, e) || e.target.closest("[data-close]")) dlg.close(); });
$("name").addEventListener("input", e => { prefs.name = e.target.value; savePrefs(); applyPrefs(); });
$("name").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
document.querySelector(".modes").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  prefs.mode = b.dataset.mode; savePrefs(); applyPrefs();
});
$("copy").addEventListener("click", async () => {
  $("code").value = col.code();
  try { await navigator.clipboard.writeText($("code").value); $("msg").textContent = "Koden är kopierad!"; }
  catch (e) { $("code").select(); $("msg").textContent = "Markera koden och kopiera den själv."; }
});
let confirmRestore = false;
$("restore").addEventListener("click", () => {
  const code = $("code").value, count = col.checkCode(code);
  if (count === null) { $("msg").textContent = "Koden fungerar inte. Klistra in hela koden (den börjar med PKD1-)."; return; }
  if (!confirmRestore) {
    confirmRestore = true;
    $("restore").textContent = `Ja, ersätt med ${count} st`;
    $("msg").textContent = `Koden innehåller ${count} Pokémon. Din nuvarande samling (${col.progress().owned} st) ersätts.`;
    return;
  }
  col.restore(code); filter();
  confirmRestore = false; $("restore").textContent = "Läs in kod";
  $("msg").textContent = `Klart! Du har nu ${col.progress().owned} Pokémon.`;
});
dlg.addEventListener("close", () => { confirmRestore = false; $("restore").textContent = "Läs in kod"; });

cards.forEach((_, i) => paint(i));
applyPrefs();
refresh();
}
