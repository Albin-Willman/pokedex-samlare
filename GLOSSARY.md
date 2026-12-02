# Glossary

**Pokédex number** (`n`): a Pokémon's national number, 1–1025. The one identifier for a Pokémon across modules. It is never the position in the `POKEMON` list, which is `n - 1` and stays inside the code that reads that list.

**Collection**: the set of Pokédex numbers he owns a card of. Lives in `collection.js`, which also owns how it is saved on the phone. The storage key `pokedex-samling-v1` and its format (a JSON array of numbers) must never change, or his saved collection is lost.

**Milestone**: something worth celebrating when a Pokémon is added: all 1025 owned, a generation complete, or every 50th Pokémon (in that priority). The Collection reports it as data; the page picks the Swedish wording.

**Backup code**: a text code (`PKD1-…`, one bit per Pokédex number, base64) that restores a Collection on any phone. Codes made by earlier versions must keep restoring.
