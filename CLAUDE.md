# Penny-Pig (repo)

This project's notes, decisions, and rules live in my Obsidian vault. Read these before working. Claude Code loads them automatically; other tools should open them.

@C:/ObsidianVault/CLAUDE.md
@C:/ObsidianVault/10-Projects/Apps/CLAUDE.md
@C:/ObsidianVault/10-Projects/Apps/Penny-Pig/CLAUDE.md

Inside this repo, the vault's folder and naming rules don't apply, but its safety rules and my preferences do. Record decisions in `C:/ObsidianVault/10-Projects/Apps/Penny-Pig/Penny-Pig-Log.md`.

## Repo specifics
- Language / framework: React + TypeScript + Vite. Installable PWA (hand-written `sw.js`). Live at https://marloche.github.io/Penny-Pig/
- Install: `npm install`
- Run: `npm run dev` (no service worker in dev); `npm run build && npm run preview` for the real thing
- Test: `npm test` (Vitest; money math and parsers in `src/logic/` are pure and unit-tested). Offline only works with the service worker, which the Claude browser pane blocks, so test it on the iPhone.
- Check card rules: `npm run check-cards` every three months. It compares `src/logic/cardFacts.ts` with the card issuers' pages. Fix what changed, then set `CARDS_CHECKED_ON`.
- Lint / format: none yet; `tsc --noEmit` runs as part of `npm run build`
- Release / deploy: push to `main` triggers a GitHub Pages workflow

## Conventions
- Code style: rules and money math are pure functions in `src/logic/`; storage in `src/storage/`; UI in `src/ui/`.
- Amounts are integer cents everywhere. No floats, no `parseFloat` on money.
- All IndexedDB access goes through the wrapper in `src/storage/`; database name `penny-pig`. Every record has `workspace_id`.
- Nothing leaves the device. No network calls besides loading the app itself.
- Branches and commits: `main` only for now.

<!-- Setup: this assumes the vault is at C:/ObsidianVault. If it moves,
     update the paths above to match.
     The first time Claude Code sees these imports, it asks you to approve them. -->
