# Deck Lab card tools — handoff

Where the work is: adding more Magic cards the Deck Lab engine can play by itself.

## Files
- `scripts/mtg/deck-lab-match.mjs` — the engine. Card text is read in `readTextInner` / `permanentLine` / `effects`;
  game actions are in `apply`, `cast`, `resolve`, `entered`, `land`. It is a `String.raw` source, so backslashes stay literal.
- `scripts/mtg/deck-lab-server-engine.mjs` — generated copy. **Rebuild after every engine change:**
  `node scripts/mtg/deck-lab-tools/gen-server-engine.mjs`
- `scripts/mtg/deck-lab-battlefield.mjs` — the page's buttons (cast options, kicker/bargain/gift, prepared copies).
- Newest card tests: `tests/deck-lab-chosen-equip.test.mjs`.

## Loop
1. Run `node scripts/mtg/deck-lab-tools/fetch-cards.mjs all` to refresh both legal card lists from one Scryfall Oracle snapshot. The lists are saved in `.deck-lab-cards/`.
2. Run `node scripts/mtg/deck-lab-tools/clusters.mjs commander 40` or switch to `standard` to find cards one line away.
3. Teach the engine that line, check with `card.mjs "Card Name"`, add a test, rebuild the server engine.
4. Run every `tests/deck-lab-*.test.mjs`, `tests/mtg-full-game.test.mjs`, `tests/mtg-play-lessons.test.mjs`.
   Known failures that also fail on main: `deck-lab-rooms-runtime` (needs esbuild), `tests/deck-lab.test.js` (beta link).

## Rules
- No random chance (no Math.random); games use a fixed seed.
- Only `gh api` REST works in Claude sessions; merge only when the owner says "merge".

## Measuring coverage

- Run `node scripts/mtg/deck-lab-tools/coverage.mjs standard quiet` and `node scripts/mtg/deck-lab-tools/coverage.mjs commander quiet`.
- Run `node scripts/mtg/deck-lab-tools/coverage-delta.mjs <revision>` to compare their union against an earlier engine. A card in both formats is counted once.
- Pass `standard top1000` after the revision to reproduce the earlier sample comparison.

- `reading-diff.mjs [rev]`: after a broad (generic) reader change, lists already-automatic cards whose reading changed against a git revision (default HEAD). Expect 0 changed unless the change was meant to fix them.
