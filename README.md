# AE

A Nunchuck Studios drinking party pack for up to **7 friends in one room**. The **TV is the screen** and hosts the room; **phones are the controllers**. Everyone builds a goofy body (head, arms, legs, colour, name), then the night runs through short story mini games. Losers drink, winners hand out sips. A no-drinks switch turns it into points only.

Made from the [nunchuck-kit](https://github.com/ethanlittlefield3-tech/nunchuck-kit) template. Live at https://ethanlittlefield3-tech.github.io/ae/ (every push to `main` deploys once the test passes).

## How a night goes

1. Open the link on the TV (or a laptop on the TV). Phones scan the QR code and open `pad.html`.
2. Each phone builds its body and presses **READY**. The first phone in is the captain and presses **START**.
3. The picker (the thirstiest player, the captain at first) chooses a game on their phone. A story card plays, then the game. The picker can **START** it; everyone else has **I'M READY**, the TV lights their name, and once all are lit it starts by itself (or when the card's 16 seconds are up). A game the crew has played tonight says so on its card (SECOND TIME TONIGHT) and its card is short.
4. The drinks card: who drinks, and winners hand out their sips from their phones. Everyone but the picker has **DRANK IT** (or **READY FOR MORE** when dry): once all have pressed it, back to the menu without waiting for the picker's **NEXT**. After a game picked off the menu the picker also has **SAME AGAIN**, straight to that game's card.

The menu also has **GAUNTLET** (every game back to back, or a set the picker builds; most wins takes the crown) and **RANDOM**: game after game, drawn for the crew, with no menu in between and no end. Each story card starts by itself, each drinks card moves on by itself, and no game comes twice before all have been played. Every phone has **VOTE TO STOP** on the story card and the drinks card. A vote stays until it is taken back, and the run stops when every phone that is awake has voted: at once on a story card, after the card on a drinks card, and with a crown for whoever won most. Bots have no vote and a sleeping phone is not waited for. Before the first game the picker can still go **BACK**.

TV keys: **F** fullscreen, **M** mute, **K** a keyboard seat (WASD, Space, E; digits pick, 1 to 7, R and Enter in the builder), **B** add a bot, **N** remove a bot, **L** copies the join link, **Esc** pauses a game and asks: keep playing, or exit to the menu (between games it offers the menu, in the menu the line-up; in full screen Chrome and Edge pass it on, other browsers leave full screen and ask at the same press), **Q** twice stops the game that is running (no drinks card) or, between games, a RANDOM run (for a room of bots, or a phone left awake on the table that will never vote), **G** steps the graphics through Auto, Low, Medium, High, **F3** shows frames a second and the picture's size.

## When the connection misbehaves

What the TV and the phones do by themselves (`tests/net.mjs` plays each of these):

| What happens | What you see |
| --- | --- |
| The join service (the PeerJS broker that introduces a phone to the TV) is slow or out of reach | The line-up comes up anyway, says "Opening the room…", then why phones can't join. It keeps trying, and the code goes up by itself. Phones already in keep playing: they talk to the TV directly. |
| The relay lookup (the TURN list, for phones on mobile data) is slow or hangs | Nothing waits on it for more than 3 s. The room opens without it, and the list is used and kept once it does arrive. |
| The TV's page is busy for seconds (a slow TV building a game) | Nobody hangs up: a phone tells a busy TV from a dead link by the browser's own check of the path. A button or a stick that a thumb is holding stays held: the TV counts a phone as quiet only for the time the TV itself was listening. |
| A phone's wifi blinks or it falls asleep | Its character lets go of the stick within a second. The phone notices a dead link in about 6 s and joins again by itself, into its own seat. The TV calls a drop only when a phone stays away. |
| The same phone opens the link again (a reload, a second tab) | The new page takes the seat at once, full house or not. The old page says so and offers "Play on this page". |
| The TV's page is reloaded, or the browser restores it | Same room code, and every seat is kept for this tab (names, bodies, sips, wins, no-drinks mode). The phones find the room again by themselves; a seat whose phone never comes back leaves the line-up after a minute and a half. A game that was running is lost. |
| The TV dims or sleeps | The TV's page asks the browser to keep the screen awake while it is in front. |
| A phone's page zooms in (a button tapped twice is a double tap to its browser, two thumbs moving apart are a pinch) | It does not: the page refuses those gestures itself, because an iPhone ignores what a page says about zooming (`src/kit/nozoom.js`). Every tap still counts once. If a page is zoomed anyway, a bar across the top says so: a pinch zooms back out, and a tap on the bar opens the page afresh, which always resets the zoom and puts the phone back in its seat. |
| A game will not end | **Q** twice on the TV. |
| A game breaks (an error in its own code) | The TV survives one bad frame. Three in a row, twenty in one game, or an error while the game starts or ends, and the TV stops that game by itself, says which one it was, and goes back to the menu, or on to the next game of a gauntlet or a random run. Nobody drinks for it. What broke is kept in the TV's browser (`ae-broke` in localStorage, the last ten) for whoever looks into it. |

## The controller on a phone

The stick stands still in the middle of its half of the page, as big as fits; a thumb anywhere in that half steers from that middle (`zone` and `fitSticks` in `src/pad.js`). **TURN** in the top bar lays the page sideways on a phone whose rotation is locked. **GET THE APP** in the line-up (and a button under the body builder) says how to put the controller on the Home Screen, where it opens full screen and sideways: Android installs it (`pad.webmanifest`, written by the build), an iPhone adds it by its share sheet and keeps its seat and body. The app remembers tonight's room; on another night it asks for the code on the TV.

Any phone in the line-up has **INVITE**: its own share sheet (a text, a group chat) with the join link, or a copied link where the browser has no sheet.

## Sharing the TV's picture

AE runs on any screen with a browser, and the picture can go on from there: AirPlay or a cast to the living room TV, a screen share in a FaceTime or Discord call. What AE does about it:

| What happens | What AE does |
| --- | --- |
| Friends watch over a screen share and cannot scan the code (it is on the phone in their hand, or too small in their window) | **L** on the TV copies the join link, to paste in the chat of the call. A click on the code card does the same; on a tablet or phone it opens the share sheet. **INVITE** on any phone that is in passes it on too. |
| The AE window gets minimised or covered (the call's own window on top of it, another tab) | Browsers stop drawing a window nobody can see, so a screen share shows a frozen picture. A game that is running waits (it used to play on blind), every phone says PAUSED and why, and the TV says so when it is back. Menus and the drinks card carry on: they are worked from the phones. Keep the AE window in front, on its own screen or beside the call. |
| The window is not 16:9 (a shared window, a tablet, a phone on its side) | The line-up, the menu, the story card and the drinks card fit the window they get: a window wider than 16:9 for its height shows them at the size a 16:9 screen of that height would. A phone or a small tablet lays the page out 1280 wide and shrinks it onto its screen, so it looks as it does on a TV. A story card whose rules are too long for the window (a laptop at 150% on a TV is 1280 x 720) sets them smaller until they fit. Games draw their own HUDs for the window as it is. |
| A phone or tablet is the big screen (AirPlay from an iPhone or iPad) | Add the page to the Home Screen first: it opens without the browser's bars. Held upright it asks to be turned. Sound plays with the ring switch on silent too (iOS 17 and later), and the screen stays awake. |

A share adds its own delay between a thumb and the picture (a tenth of a second and up, more to another house), and most send 30 pictures a second at 720p or 1080p. Nothing in the page can take that out: a wire to the TV, or the TV's own browser, is the quickest picture.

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
| THE FLOOR IS QUESO | dollhouse cutaway of the house, rising cheese, measuring-stick HUD | stick + JUMP; stairs and doors fit one; run into people to shove, land on a head to bounce off it; in the cheese you are a bubble that POPs | the cheese costs a sip; last one dry each climb hands out 2 |
| FIELD SOBRIETY | a traffic stop on the bodycam of the player who is the cop (a new cop each stop) | cop: pick the tests, stick aims the flashlight, HEY! startles; suspects: stick and the test's button (LEG UP, TOUCH, BLOW), EXCUSE does nothing | a sip per failed test; the cop hands out 1 per booking, books nobody and drinks 1 |

## Layout

| Path | What it is |
| --- | --- |
| `src/game.js` | The AE shell: line-up, menu, story card, game, drinks card, who picks next |
| `src/ae/seats.js` | Seats for phones, bots and the keyboard seat; each seat's body, phone screen and controls |
| `src/ae/chars.js` | The body builder: 13 heads (the last is the player's own drawing on a paper plate), 14 arms, 14 legs, baked into a few meshes each; `makeChar` with its moves |
| `src/ae/face.js` | A face drawn on the phone (DRAW YOUR FACE): strokes as a short string, `cleanFace` checks it, `drawFace` paints it; the phone keeps it with the rest of its body (`nk-me`) and puts that body back the next time it joins |
| `src/ae/drinks.js` | The drinks card: who takes, who gives, handing out, leftovers, next picker |
| `src/ae/playground.js` | The lobby playground: ready players walk the stage, GRAB/THROW props and SMACK each other. Rapier physics (`src/kit/physics.js`), TV only |
| `src/ae/games/*.js` | One file per game (logic that can be tested without a browser goes in its own `*-logic.js`) |
| `src/ae/catalog.js` | The menu: one line per game (id, title, colour, tagline, tags, `load`). Game files and the lobby physics are split out by the build and load only when needed; the logic tests check each line against its game file |
| `src/ae/kinds.js` | The menu's order and settings: each game's kind (the phone lists them under a heading per kind, the wall marks where each starts) and about how many minutes it runs; QUICK ONES offers only games of 2.5 minutes or less; LENGTH (NORMAL, SHORT, LONG) sets switches the game already reads (`LEN`, through `ctx.opt`; a switch in the TV's address still wins). HIDE GAMES takes games out of the menu, RANDOM and gauntlets. The TV keeps all three in its own browser (`ae-quick`, `ae-len`, `ae-hidden`); `?length=short` sets the length for one visit. |
| `src/ae/ae.css` | Menus and each game's own HUD (Oxanium, ember on dark green) |
| `src/pad.html`, `src/pad.js` | The phone page: body builder, stick, buttons, picks, text pages |
| `src/ae/sight.js` | Is the TV's picture showing? Counts the time the page's clock ran without a frame, so a busy TV is not taken for a covered window |
| `src/kit/` | The shared kit (fixes go back to nunchuck-kit). `net.js` is the room (broker, relays, reconnecting, dead links), `couch.js` the phones as controllers, `quality.js` and `autoq.js` the picture's size and the auto quality rules |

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
npm test        # logic tests, build, the connection test (tests/net.mjs), then a whole night: TV + 7 phones on a local broker
AE_ONLY=mower,orbit node tests/ae.mjs   # only those sections of the night (after a build): for the game being worked on
AE_SHARD=2/6 node tests/ae.mjs          # the second sixth of the night: GitHub plays the six sixths side by side
npm run soak    # a whole night with six bots: RANDOM through every game at real length, then twelve again, in fast-forward (about 70 min); fails on any error, a stall, or leftovers growing on the second lap. SOAK_ONLY=id,id plays only those games (a quick look at one game's leftovers)
npm run test:net   # build, then only the connection test: about three minutes
```

## Test switches (add to the address)

`?nosplash=1` · `?net=local` · `?test=1` light mode · `?mute=1` · `?bots=N` · `?kb` keyboard seat · `?game=bluelights|will|redone|alley|bear|fishing|blackfriday|queso|sobriety&autostart=N` straight into a game · `?drinks=off` · `?seed=N` · `?code=XXXXX` room code · `?hold=MS` how long a kept seat waits for its phone after a TV reload · `?grace=MS` how long a seat waits before a closed phone counts as dropped (4000) · `?stats=1` the frame meter · BLUE LIGHTS `?runs=N` · THE WILL `?round=S` · CUT THE RED ONE `?bombs=N&fuse=S` · CRACK HEAD ALLEY `?wins=N&sprints=N&len=N&time=S` · BEAR CAMP `?rounds=N&round=S` · DYNAMITE FISHING `?casts=N` · BLACK FRIDAY `?close=S&horde=X&cap=N` · QUESO `?climbs=N&rise=X` · FIELD SOBRIETY `?wobble=X&sobstops=N&sobtests=N` · BAD TRIP `?bttrips=N&bttime=S&btshift=S` (trips, seconds a trip, seconds between the walls moving)

## Rules

- Assets are CC0 or listed in [assets/LICENSES.md](assets/LICENSES.md). Music credit: Abstraction (CC0).
- No accounts, ads or trackers. No personal information in files or commits.
