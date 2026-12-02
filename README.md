# Min Pokédex

En samlarapp för att bocka av ett kort av varje Pokémon (#1–1025). Statisk sida, sparar i telefonens webbläsare (localStorage), med en säkerhetskopia-kod.

- `index.html` + `app.js`: appen
- `collection.js`: samlingen (sparande, säkerhetskopia, milstolpar); testas med `node --test`
- `pokemon.js` och `sprites/`: genereras av `tools/fetch-data.sh` (PokeAPI)
- ikoner: `python3 tools/make-icons.py .`

Lokalt: `python3 -m http.server`

Kontroll (körs även i CI före varje publicering): `tools/check.sh`
