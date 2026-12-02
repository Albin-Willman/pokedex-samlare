#!/usr/bin/env bash
# One-off: downloads names, types, evolutions, sizes and sprites for #1–1025 from PokeAPI,
# writes ../pokemon.js and ../sprites/{n}.png. Run from anywhere.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

BASE=https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv
for f in pokemon_species_names pokemon_species pokemon_types pokemon; do
  curl -sSfL -o "$TMP/$f.csv" "$BASE/$f.csv"
done

python3 -I - "$TMP" "$ROOT/pokemon.js" <<'PY'
import csv, json, sys
d, out_path = sys.argv[1], sys.argv[2]
def rows(name):
    with open(f"{d}/{name}.csv", encoding="utf-8") as f:
        return list(csv.DictReader(f))
names = {int(r["pokemon_species_id"]): r["name"] for r in rows("pokemon_species_names") if r["local_language_id"] == "9"}
species = {int(r["id"]): r for r in rows("pokemon_species")}
types = {}
for r in rows("pokemon_types"):
    types.setdefault(int(r["pokemon_id"]), []).append((int(r["slot"]), int(r["type_id"])))
size = {int(r["id"]): (int(r["height"]), int(r["weight"])) for r in rows("pokemon")}
out = []
for n in range(1, 1026):
    sp = species[n]
    frm = int(sp["evolves_from_species_id"] or 0)
    flag = 2 if sp["is_mythical"] == "1" else 1 if sp["is_legendary"] == "1" else 0
    h, w = size[n]  # pokemon id == species id for the default forms 1..1025
    out.append([n, names[n], int(sp["generation_id"]), [t for _, t in sorted(types[n])], frm, h, w, flag])
assert len(out) == 1025
with open(out_path, "w", encoding="utf-8") as f:
    f.write("// [nummer, namn, generation, [typ-id], utvecklas från, längd dm, vikt hg, 1=legendarisk 2=mytisk]\n")
    f.write("// genererad av tools/fetch-data.sh från PokeAPI\n")
    f.write("const POKEMON = [\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in out) + "\n];\n")
PY

mkdir -p "$ROOT/sprites"
seq 1 1025 | xargs -P 16 -I{} sh -c '
  f="$1/sprites/{}.png"
  [ -s "$f" ] || curl -sSfL -o "$f" "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/{}.png" || echo "saknas: {}"
' _ "$ROOT"
echo "klart: $(ls "$ROOT/sprites" | wc -l) sprites"
