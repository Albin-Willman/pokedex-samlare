#!/usr/bin/env bash
# One-off: downloads English species names and sprites for #1–1025 from PokeAPI,
# writes ../pokemon.js and ../sprites/{n}.png. Run from anywhere.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

curl -sSfL -o "$TMP/names.csv" \
  https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv

python3 -I - "$TMP/names.csv" "$ROOT/pokemon.js" <<'PY'
import csv, json, sys
ends = [151, 251, 386, 493, 649, 721, 809, 905, 1025]
rows = {}
with open(sys.argv[1], encoding="utf-8") as f:
    for r in csv.DictReader(f):
        n = int(r["pokemon_species_id"])
        if r["local_language_id"] == "9" and n <= 1025:
            rows[n] = r["name"]
assert len(rows) == 1025, len(rows)
out = []
for n in range(1, 1026):
    gen = next(i + 1 for i, e in enumerate(ends) if n <= e)
    out.append([n, rows[n], gen])
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("// [nummer, namn, generation] – genererad av tools/fetch-data.sh\n")
    f.write("const POKEMON = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
PY

mkdir -p "$ROOT/sprites"
seq 1 1025 | xargs -P 16 -I{} sh -c '
  f="$1/sprites/{}.png"
  [ -s "$f" ] || curl -sSfL -o "$f" "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/{}.png" || echo "saknas: {}"
' _ "$ROOT"
echo "klart: $(ls "$ROOT/sprites" | wc -l) sprites"
