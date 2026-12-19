# AE

A Nunchuck Studios party pack made from the nunchuck-kit template: TV hosts and shows the game, up to 7 phones are the controllers. Read README.md first.

- `src/kit/` is the shared kit; fixes to it also go back to the nunchuck-kit repo. The shell is `src/game.js`, AE code is in `src/ae/`, each mini game is `src/ae/games/<id>.js`. A new game also gets one line in `src/ae/catalog.js` (games load only when picked; keep them out of static imports).
- Use `three/addons/...` imports (three r187 is ES modules only). Build with `npm run build`; never commit `dist/`.
- Host-authoritative: the TV runs every game; phones only send sticks, buttons and picks, and show the screen the TV sends them.
- Every game must also work with bots and the keyboard seat (`?bots=N`, `K` on the TV), so it can be tested without phones.
- A phone can drop at any moment and come back (its seat's `on` goes false, then `seats` says `back`). A game must still end with a seat that never answers, and must not hand that seat a win for doing nothing. `tests/net.mjs` plays the connection going wrong (dead links, reloads, the join service out of reach) and runs in `npm test`: keep it green when `src/kit/net.js`, `src/kit/couch.js`, `src/ae/seats.js` or `src/pad.js` change.
- A phone that says nothing for a second reads as sticks at rest and no button held, but only time the TV's page was listening counts (`STALE` and `EAR` in `src/kit/couch.js`): the TV's own freeze is not the phones' silence, or a held button lets go and presses again by itself. `tests/logic.test.mjs` holds that rule on a clock moved by hand.
- The TV's picture can stop while the phones go on (its window is hidden or covered, which happens in a screen share). The shell then stops calling a running game's `update` and every phone says PAUSED (`setDark` in `src/game.js`, `couch.hold`), so a game counts time only by the `dt` it is handed: no `performance.now()` and no timers for anything that decides the game. Menus, the story card and the drinks card carry on by the clock. A headless page is never hidden: `tests/net.mjs` plays the browser's rules by hand (`__sight`).
- The shell's screens (line-up, menu, story card, drinks card) are laid out for 16:9 and shrunk to fit a wider window (`--fit` and `body.wide`, set in `src/main.js`, used in `src/ae/ae.css`); a touch device under 1280 wide lays the TV page out 1280 wide (`src/shell.html`). A game's HUD is not scaled: it must fit the window it gets.
- Keep it smooth: judge speed by draw calls (headless Chromium uses SwiftShader). Characters are baked; aim under 150 draw calls per game.
- Titles and menus use Oxanium, ember #FF6A2B on dark green #0E1512. Each game gets its own HUD look.
- Run `npm test` (TV + 7 phones) before pushing. Pushes go straight to main (the owner said yes); each push deploys to GitHub Pages when the test passes.
- Assets: CC0 or listed in assets/LICENSES.md, in the same commit.
- No personal information in files or commits.
