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
1. `node scripts/mtg/deck-lab-tools/fetch-cards.mjs standard` and `... top1000` (once; saved in `.deck-lab-cards/`, not committed).
2. `node scripts/mtg/deck-lab-tools/clusters.mjs standard 40` — pick a group of cards one line away.
3. Teach the engine that line, check with `card.mjs "Card Name"`, add a test, rebuild the server engine.
4. Run every `tests/deck-lab-*.test.mjs`, `tests/mtg-full-game.test.mjs`, `tests/mtg-play-lessons.test.mjs`.
   Known failures that also fail on main: `deck-lab-rooms-runtime` (needs esbuild), `tests/deck-lab.test.js` (beta link).

## Rules
- No random chance (no Math.random); games use a fixed seed.
- Only `gh api` REST works in Claude sessions; merge only when the owner says "merge".

## Where it stands (2026-12-10)
Standard 1,099 of 5,460 automated (20.1%). Commander top 1000: 51.2%.
Next ideas from `clusters.mjs`: Rooms (split layout "Enchantment — Room"), Teamwork, Warp, Sneak, Plot, Tiered,
"Choose up to five {P} worth of modes", Gift cards whose bonus line isn't read yet.
