# AE

A Nunchuck Studios party pack made from the nunchuck-kit template: TV hosts and shows the game, up to 7 phones are the controllers. Read README.md first.

- `src/kit/` is the shared kit; fixes to it also go back to the nunchuck-kit repo. The shell is `src/game.js`, AE code is in `src/ae/`, each mini game is `src/ae/games/<id>.js`. A new game also gets one line in `src/ae/catalog.js` (games load only when picked; keep them out of static imports).
- Use `three/addons/...` imports (three r187 is ES modules only). Build with `npm run build`; never commit `dist/`.
- Host-authoritative: the TV runs every game; phones only send sticks, buttons and picks, and show the screen the TV sends them.
- Every game must also work with bots and the keyboard seat (`?bots=N`, `K` on the TV), so it can be tested without phones.
- Keep it smooth: judge speed by draw calls (headless Chromium uses SwiftShader). Characters are baked; aim under 150 draw calls per game.
- Titles and menus use Oxanium, ember #FF6A2B on dark green #0E1512. Each game gets its own HUD look.
- Run `npm test` (TV + 7 phones) before pushing. Pushes go straight to main (the owner said yes); each push deploys to GitHub Pages when the test passes.
- Assets: CC0 or listed in assets/LICENSES.md, in the same commit.
- No personal information in files or commits.
