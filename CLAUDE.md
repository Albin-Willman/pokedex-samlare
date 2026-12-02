Pushing to main deploys to his phone: run `tools/check.sh` first (CI runs it too and blocks a failing deploy).
Collection storage and backup-code rules: see GLOSSARY.md ("Collection", "Backup code").

## Agent skills

### Issue tracker

Issues are local markdown files under `.scratch/<feature>/`, which is gitignored. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default role names, recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, created only when needed. See `docs/agents/domain.md`.
