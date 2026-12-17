# AE

A Nunchuck Studios drinking party pack for up to **7 friends in one room**. The **TV is the screen** and hosts the room; **phones are the controllers**. Everyone builds a goofy body (head, arms, legs, colour, name), then the night runs through short story mini games. Losers drink, winners hand out sips. A no-drinks switch turns it into points only.

Made from the [nunchuck-kit](https://github.com/ethanlittlefield3-tech/nunchuck-kit) template. Live at https://ethanlittlefield3-tech.github.io/ae/ (every push to `main` deploys once the test passes).

## How a night goes

1. Open the link on the TV (or a laptop on the TV). Phones scan the QR code and open `pad.html`.
2. Each phone builds its body and presses **READY**. The first phone in is the captain and presses **START**.
3. The picker (the thirstiest player, the captain at first) chooses a game on their phone. A story card plays, then the game.
4. The drinks card: who drinks, and winners hand out their sips from their phones. Then back to the menu.

TV keys: **F** fullscreen, **M** mute, **K** a keyboard seat (WASD, Space, E; digits pick, 1 to 7, R and Enter in the builder), **B** add a bot, **N** remove a bot.

## Games (batch 1)

| Game | View | Phone | Drinks |
| --- | --- | --- | --- |
| BLUE LIGHTS | side-scroller chase, cop scanner HUD | stick (flick up or down to change lane) + JUMP and DUCK; busted players get the police dog button | busted drink 1, the one who got away hands out 2 |
| THE WILL | black-and-white funeral parlour, top-down | stick + SWING | longest hold hands out 2, shortest drinks 2 |
| CUT THE RED ONE | first person at the bomb | cutter picks wires; readers get the manual scraps | BANG: everyone 1, cutter 2; defuse hands out 1 |
| CRACK HEAD ALLEY | chopper cam behind the pack, live news HUD | stick steers left and right + HOP; boost arrows, baggies, ramps, oil and burning trash on the road; blown-up players get THROW OIL | every explosion is a sip, sprint winner hands out 3 |
| BEAR CAMP | high top-down night forest, camcorder HUD | stick + SHOVE; eaten players become raccoons with TRIP | first eaten drinks 1, survivors hand out 2 |
| DYNAMITE FISHING | side cutaway of the lake, postcard HUD | one HOLD button: hold to light, let go to throw | heaviest catch hands out 2, lightest drinks 2, a blast in your hand is a sip |
| BLACK FRIDAY | tabletop view of a whole superstore, price-tag HUD; a horde of up to 300 shoppers (3 instanced meshes, flow field) | two sticks: walk, aim; the weapon fires by itself; crates give power-ups; stand next to a downed friend to revive | every down is a sip; top stopper hands out 1, or 3 when the crew lasts to closing or beats its best time |
| THE FLOOR IS QUESO | dollhouse cutaway of the house, rising cheese, measuring-stick HUD | stick + JUMP; stairs and doors fit one; run into people to shove; in the cheese you are a bubble that POPs | the cheese costs a sip; last one dry each climb hands out 2 |
| FIELD SOBRIETY | a traffic stop on the bodycam of the player who is the cop (a new cop each stop) | cop: pick the tests, stick aims the flashlight, HEY! startles; suspects: stick and the test's button (LEG UP, TOUCH, BLOW), EXCUSE does nothing | a sip per failed test; the cop hands out 1 per booking, books nobody and drinks 1 |

## Layout

| Path | What it is |
| --- | --- |
| `src/game.js` | The AE shell: line-up, menu, story card, game, drinks card, who picks next |
| `src/ae/seats.js` | Seats for phones, bots and the keyboard seat; each seat's body, phone screen and controls |
| `src/ae/chars.js` | The body builder: 12 heads, 8 arms, 8 legs, baked into a few meshes each; `makeChar` with its moves |
| `src/ae/drinks.js` | The drinks card: who takes, who gives, handing out, leftovers, next picker |
| `src/ae/playground.js` | The lobby playground: ready players walk the stage, GRAB/THROW props and SMACK each other. Rapier physics (`src/kit/physics.js`), TV only |
| `src/ae/games/*.js` | One file per game (logic that can be tested without a browser goes in its own `*-logic.js`) |
| `src/ae/catalog.js` | The menu: one line per game (id, title, colour, tagline, tags, `load`). Game files and the lobby physics are split out by the build and load only when needed; the logic tests check each line against its game file |
| `src/ae/ae.css` | Menus and each game's own HUD (Oxanium, ember on dark green) |
| `src/pad.html`, `src/pad.js` | The phone page: body builder, stick, buttons, picks, text pages |
| `src/kit/` | The shared kit (fixes go back to nunchuck-kit) |

### A game module

```js
export default { id, title, color, phoneBg, music, tagline, tags, story, how, phone, drinks, wins,
  create(ctx) { return { scene, camera, update(dt), dispose(), done, results, headline, onPick, resize, onQuality }; } };
```

`ctx` gives `THREE`, `renderer`, `players` (seats), `ctl(seat)` (stick and buttons), `screen(seat, ui)` (what the phone shows), `status`, `vibrate`, `banner`, `sfx`/`tone`/`noise`/`sound`, `lib` (library models), `makeChar`, `nameTag`, `opt(key, default)` (number from the address), `test` and `drinksOn`. When the game ends, set `done` and fill `results` with `{ id, take, give, win, note }` per player.

Phone screens (`ui.kind`): `stick`, `two`, `one`, `pick` (options, pages), `text`, `form`, `wait`.

## Commands

```bash
npm install
npm run dev     # http://localhost:8080, rebuilds on save; add ?net=local to play across tabs with no internet
npm run build   # dist/index.html (TV), dist/pad.html (phone), dist/assets/
npm test        # logic tests, build, then a whole night: TV + 7 phones on a local broker (64 checks)
```

## Test switches (add to the address)

`?nosplash=1` · `?net=local` · `?test=1` light mode · `?mute=1` · `?bots=N` · `?kb` keyboard seat · `?game=bluelights|will|redone|alley|bear|fishing|blackfriday|queso|sobriety&autostart=N` straight into a game · `?drinks=off` · `?seed=N` · `?code=XXXXX` room code · BLUE LIGHTS `?runs=N` · THE WILL `?round=S` · CUT THE RED ONE `?bombs=N&fuse=S` · CRACK HEAD ALLEY `?wins=N&sprints=N&len=N&time=S` · BEAR CAMP `?rounds=N&round=S` · DYNAMITE FISHING `?casts=N` · BLACK FRIDAY `?close=S&horde=X&cap=N` · QUESO `?climbs=N&rise=X` · FIELD SOBRIETY `?wobble=X&sobstops=N&sobtests=N`

## Rules

- Assets are CC0 or listed in [assets/LICENSES.md](assets/LICENSES.md). Music credit: Abstraction (CC0).
- No accounts, ads or trackers. No personal information in files or commits.
