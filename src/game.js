// ---------- AE: the TV side. A line-up, a game menu, a story card, a mini game, a drinks card, and round again ----------
// The TV hosts the room and plays nothing itself: every player is a phone (kit/couch.js), a seat in ae/seats.js.
// A mini game is a module in ae/games/ (see ae/games/README in the repo's README): the shell here gives it the
// players and draws its scene; the game says when it is done and who drinks.
import * as THREE from 'three';
import { CONFIG, QS, TEST } from './kit/config.js';
import { qrSvg } from './kit/qr.js';
import { sfx, music, tone, noise, libSound, hasSound } from './kit/audio.js';
import { lib, libUrl } from './kit/assets.js';
import { makeChar, COLORS, HEADS, ARMS, LEGS, FACE_HEAD, nameTag } from './ae/chars.js';
import { createSeats } from './ae/seats.js';
import { CATALOG } from './ae/catalog.js';
import { KINDS, KIND, LENGTHS, LENGTH_NAME, QUICK, lenOpt, minsOf, isQuick, byKind, hasLength, capOf } from './ae/kinds.js';
import { openCard, give, finish, nextPicker } from './ae/drinks.js';

export const GAMES = CATALOG; // menu entries; each game's code loads when it is picked
const defs = new Map();
const loadGame = g => defs.has(g.id) ? Promise.resolve(defs.get(g.id)) : g.load().then(m => { defs.set(g.id, m.default); return m.default; });
const SOON = [];
const MUSIC = n => libUrl(`audio/music/${n}.ogg`);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = id => document.getElementById(id);
const lerp = (a, b, k) => a + (b - a) * k;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function createGame({ renderer, net, couch, quality }) {
  const seats = createSeats({ net, couch, max: CONFIG.maxPlayers - 1, canFree: () => state !== 'game', staleMs: +(QS.get('stale') || 45000), graceMs: QS.has('grace') ? +QS.get('grace') : 4000 }); // between games a full house frees a seat that has been asleep a while
  const ui = $('ae-ui'), hud = $('ae-hud'), tags = $('ae-tags'), canvas = renderer.domElement;
  let state = 'boot', t = 0, game = null, def = null, picker = null, card = null, storyT = 0, drinksOn = QS.get('drinks') !== 'off', W = innerWidth, H = innerHeight, netErr = '', shownCode = '', downT = 0, quitAt = 0;
  const auto = { game: QS.get('game'), need: +(QS.get('autostart') || 0), done: false };
  // GAUNTLET: games back to back with no menu in between (all of them shuffled, or a set the picker builds); most wins takes the crown.
  // RANDOM is a gauntlet with no list and no end: each game is drawn when its turn comes, and it stops when every phone
  // that is awake has voted to stop (gaunt.random; votes: the uids that want out; seen: drawn this lap; played: games finished).
  let gaunt = null, build = null; // gaunt = { ids, i, base: uid -> { w, s } at the start }; build = the ids picked so far
  // A game that breaks: an error in a game's own code is caught here, so the night goes on. fails: bad frames in a row,
  // failsAll: in this game, threw: every error caught (the tests fail on any they did not make themselves), broke: the
  // games that were stopped (also kept in this browser, for whoever looks into it later).
  // What the menu offers: games hidden on this TV, QUICK ONES, and LENGTH (SHORT and LONG set switches the game reads, src/ae/kinds.js). The TV keeps all three.
  const keep = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
  const hidden = new Set([].concat(keep.get('ae-hidden', [])).filter(id => GAMES.some(g => g.id === id))); let quick = keep.get('ae-quick', false) === true, hiding = false;
  let length = LENGTHS.includes(QS.get('length')) ? QS.get('length') : LENGTHS.includes(keep.get('ae-len', 'normal')) ? keep.get('ae-len', 'normal') : 'normal';
  const shown = () => { const all = byKind(GAMES).filter(g => !hidden.has(g.id)), q = all.filter(g => isQuick(g.id, length)); return quick && q.length ? q : all; }; // (never none: QUICK ONES with no quick game left shows them all)
  const pool = () => shown().map(g => g.id); // what RANDOM and GAUNTLET: ALL draw from
  const canHide = () => GAMES.length - hidden.size > 3; // three games always stay
  const minsTxt = id => String(minsOf(id, length));
  let fails = 0, failsAll = 0, ran = 0, limit = 0, stay = false; const threw = [], broke = [], BROKE = 'ae-broke', RND = '#3FC6FF'; // (stay: the story card and the drinks card do not count down, for the tests)
  // READY on the story card, DONE on the drinks card: every phone has a button for it, and once everyone but the picker
  // has pressed it the night moves on, instead of waiting for the picker's START or NEXT or for the clock (rdy: their
  // uids; rdyAll: everyone is, the card is on its way out). played: how often each game was finished tonight; a game
  // the crew has played already gets a short story card.
  // How long a card with rules stays is worked out from its words (readFor): slow enough for somebody reading them out to a
  // loud room. Nobody has to sit it out: START, everyone's READY, or Enter on the host computer ends it at once.
  let rdy = new Set(), rdyAll = false, storyT0 = 16; const played = new Map();
  const wordsIn = (...a) => a.flat(9).join(' ').split(/\s+/).filter(w => /[a-z0-9]/i.test(w)).length;
  const readFor = (n, base, least, most) => Math.max(least, Math.min(most, base + n / 2.4));

  // ================= the stage: a curtain, a floor, and everyone in a row =================
  const stage = new THREE.Scene(); stage.background = new THREE.Color(0x0b110e); stage.fog = new THREE.Fog(0x0b110e, 14, 30);
  const cam = new THREE.PerspectiveCamera(34, W / H, 0.1, 60); const view = { x: 0, y: 0, z: 8.4, ty: 1.05, cy: 1.7 }, want = { ...view };
  stage.add(new THREE.HemisphereLight(0xeaf5ee, 0x1a2a20, 1.15));
  const key = new THREE.DirectionalLight(0xfff0e0, 2.1); key.position.set(3.5, 7, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 5, bottom: -2, near: 1, far: 20 }); key.shadow.bias = -0.0004; stage.add(key);
  const rim = new THREE.PointLight(0xff6a2b, 30, 14); rim.position.set(0, 3.2, -2.6); stage.add(rim);
  {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#15211b' : '#101a15'; x.fillRect(i * 32, j * 32, 32, 32); }
    const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(5, 5); tx.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(11, 40), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; stage.add(floor);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.05, 6, 64), new THREE.MeshBasicMaterial({ color: 0xff6a2b })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; stage.add(ring);
    const cc = document.createElement('canvas'); cc.width = 256; cc.height = 8; const y = cc.getContext('2d');
    for (let i = 0; i < 16; i++) { y.fillStyle = i % 2 ? '#17261e' : '#0f1914'; y.fillRect(i * 16, 0, 16, 8); }
    const ct = new THREE.CanvasTexture(cc); ct.wrapS = THREE.RepeatWrapping; ct.repeat.set(3, 1); ct.colorSpace = THREE.SRGBColorSpace;
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 9, 40, 1, true, Math.PI * 0.5, Math.PI), new THREE.MeshStandardMaterial({ map: ct, side: THREE.BackSide, roughness: 1 })); curtain.position.y = 4.5; stage.add(curtain);
  }
  // the lobby playground (physics): ready players walk around, grab, throw and smack. Loads in the background.
  let pg = null;
  const pgOn = () => pg && state === 'lobby';
  import('./ae/playground.js').then(m => m.createPlayground({ stage, sfx, tone, vibrate: (s, ms) => seats.vibrate(s, ms), onHold: s => { if (state === 'lobby' && s.ready) lobbyScreen(s); } }))
    .then(p => { pg = p; if (state === 'lobby') { pg.show(true); for (const s of seats.list) if (s.ready) lobbyScreen(s); } }).catch(e => console.warn('playground', e));
  function body(s) { // (re)build a seat's character on the stage
    const old = s.ch; if (old) { stage.remove(old.root); old.dispose(); }
    s.ch = makeChar(s.spec, { shadows: true }); if (old) s.ch.root.position.copy(old.root.position); else s.ch.root.position.set(8, 0, 0);
    stage.add(s.ch.root); s._spec = JSON.stringify(s.spec);
  }
  function chip(s) { if (!s.tag) { s.tag = document.createElement('div'); s.tag.className = 'ae-chip'; tags.appendChild(s.tag); } return s.tag; }
  function unseat(s) { if (s.ch) { stage.remove(s.ch.root); s.ch.dispose(); s.ch = null; } if (s.tag) { s.tag.remove(); s.tag = null; } }
  const v3 = new THREE.Vector3();
  function stageFrame(dt) {
    const n = seats.list.length, gap = Math.min(1.3, 7.6 / Math.max(1, n));
    seats.list.forEach((s, i) => {
      if (!s.ch || s._spec !== JSON.stringify(s.spec)) { const free = pg && pg.has(s); if (free) pg.leave(s); body(s); if (free) pg.join(s); }
      const row = card && card.rows.find(r => r.id === s.uid);
      if (pgOn() && s.ready && !pg.has(s)) pg.join(s);
      if (pgOn() && pg.has(s)) { s.ch.update(t, dt); return; } // the playground moves this one
      const x = (i - (n - 1) / 2) * gap, p = s.ch.root.position; p.x = lerp(p.x, x, Math.min(1, dt * 6)); p.z = lerp(p.z, state === 'lobby' && !s.ready ? (pg ? -3.9 : -0.5) : 0, Math.min(1, dt * 6));
      s.ch.st.move = !s.on ? 'sulk' : state === 'drinks' && row ? (drinksOn && row.take + row.got > 0 ? 'drink' : row.give > 0 || row.win ? 'cheer' : 'stand') : state === 'lobby' ? (s.ready ? 'dance' : 'stand') : state === 'menu' && s === picker ? 'cheer' : 'stand';
      s.ch.update(t, dt);
    });
    if (state === 'lobby') { want.z = pg ? 11.2 * Math.pow(Math.max(1, 1.78 / (W / H)), 0.6) : 8.4 + Math.max(0, n - 3) * 0.95; want.cy = pg ? 4.2 : 1.7; want.ty = pg ? 0.55 : 1.05; } else { want.cy = 1.7; } // the playground needs a higher camera
    for (const k of ['x', 'y', 'z', 'ty', 'cy']) view[k] = lerp(view[k], want[k], Math.min(1, dt * 4));
    cam.position.set(0, view.cy, view.z); cam.lookAt(0, view.ty, 0);
    cam.setViewOffset(W, H, -view.x * W, -view.y * H, W, H);
    renderer.render(stage, cam);
    // the chips over their heads
    const show = state === 'lobby' || state === 'drinks' || state === 'menu';
    // on the drinks card: each player's notes fit between their neighbours, and a tall body never pushes its chip into the headline
    let roof = 0; if (state === 'drinks') { const g = Math.min(1.3, 7.6 / Math.max(1, n)); v3.set(0, 1.6, 0).project(cam); const a = v3.x; v3.set(g, 1.6, 0).project(cam); tags.style.setProperty('--gapw', Math.max(70, (v3.x - a) * 0.5 * W - 8).toFixed(0) + 'px'); const d = $('ae-dline'); roof = d && d.textContent ? d.getBoundingClientRect().bottom + 6 : 0; }
    const lay = state === 'lobby' ? [] : null; // in the playground a crowd's chips would pile on one another: they stack upwards instead
    for (const s of seats.list) {
      const el = chip(s); if (!show || !s.ch) { el.style.opacity = 0; continue; }
      v3.set(s.ch.root.position.x, s.ch.height + 0.22, s.ch.root.position.z).project(cam);
      const html = chipHtml(s); if (el._h !== html) { el._h = html; el.innerHTML = html; el.className = 'ae-chip' + (state === 'drinks' ? ' dr' : ''); el.style.setProperty('--mine', seats.color(s)); el._hh = 0; el._w = 0; }
      let y = (0.5 - v3.y * 0.5) * H; if (roof) { if (!el._hh) el._hh = el.offsetHeight; y = Math.max(y, roof + el._hh); }
      const x = (v3.x * 0.5 + 0.5) * W;
      if (lay) { if (!el._w) { el._w = el.offsetWidth; el._hh = el.offsetHeight; } lay.push({ el, x, y }); }
      el.style.opacity = 1; el.style.left = x.toFixed(1) + 'px'; if (!lay) el.style.top = y.toFixed(1) + 'px';
    }
    if (lay) {
      lay.sort((a, b) => b.y - a.y); const done = [], k = Math.min(1, dt * 10);
      for (const r of lay) {
        const w = r.el._w, h = r.el._hh; let cy = r.y;
        for (let i = 0; i < 6 && done.some(p => Math.abs(p.x - r.x) < (p.w + w) / 2 + 4 && Math.abs(p.y - cy) < (p.h + h) / 2 + 2); i++) cy -= h + 4;
        done.push({ x: r.x, y: cy, w, h }); r.el._oy = (r.el._oy || 0) + (cy - r.y - (r.el._oy || 0)) * k;
        r.el.style.top = (r.y + r.el._oy).toFixed(1) + 'px';
      }
    }
  }
  function chipHtml(s) {
    const nm = `<span class="nm">${esc(s.name)}</span>${s.on ? '' : `<span class="off">${held(s) ? 'JOINING AGAIN' : 'PHONE ASLEEP'}</span>`}`;
    if (state === 'lobby') return (s.ready && !pg ? '<span class="rd">READY</span>' : !s.ready && pg ? '<span class="rd">DRESSING</span>' : '') + nm;
    if (state === 'drinks' && card) {
      const r = card.rows.find(r => r.id === s.uid); if (!r) return nm;
      const note = r.note ? `<span class="note">${esc(r.note)}</span>` : '';
      if (!drinksOn) return `${note}${r.win ? '<span class="big give">WINNER</span>' : ''}${nm}<span class="tot">${s.wins} WIN${s.wins === 1 ? '' : 'S'}</span>`;
      const sips = r.take + r.got, big = card.phase === 'give'
        ? (r.left > 0 ? `<span class="big give"><i>GIVES</i>${r.left}</span>` : '') + (sips > 0 ? `<span class="big take"><i>DRINKS</i>${sips}</span>` : r.left > 0 ? '' : '<span class="big dry">DRY</span>')
        : (sips > 0 ? `<span class="big take"><i>DRINKS</i>${sips}</span>` : r.give > 0 ? `<span class="big give"><i>GAVE</i>${r.give}</span>` : '<span class="big dry">DRY</span>');
      return `${note}${big}${nm}<span class="tot">${s.sips} TONIGHT</span>`;
    }
    return nm;
  }

  // ================= the TV's pages =================
  ui.innerHTML = `
  <section id="ae-lobby"><div class="left">
      <div class="ae-name"><span class="ae-logo">AE</span><span class="pk">THE PARTY<b>PACK</b></span></div>
      <div class="ae-tag">One TV · <b>up to 7 phones</b> · bad decisions</div>
      <div class="ae-qr" id="ae-join" title="Copy the join link"><div class="q" id="ae-q"></div><div><h3>SCAN TO PLAY</h3><div class="code" id="ae-code">·····</div><small id="ae-link"></small></div></div>
      <div class="err" id="ae-err"></div><div class="ae-quiet" id="ae-quiet">Press any key on this screen to turn the sound on</div>
      <div class="ae-steps"><span><b>1</b>Scan the code</span><span><b>2</b>Build your body</span><span><b>3</b>Hit READY</span><span><b>4</b>Mess around</span></div>
      <div class="ae-keys">On this screen: <b>F</b> full screen · <b>M</b> mute · <b>K</b> play from this keyboard · <b>B</b> add a bot · <b>L</b> copy the join link · <b>Esc</b> pause or leave a game · <b>G</b> graphics: <span id="ae-gfx"></span></div>
    </div><div class="ae-sticker">NO APP<br>NO SIGN-UP<br>NO SHAME</div><div class="who" id="ae-who"></div></section>
  <section id="ae-menu"><div class="head"><h1 class="ae-h1">Pick your <em>poison</em></h1><div class="ae-sub" id="ae-picker"></div></div>
    <div class="ae-cards" id="ae-cards"></div>
    ${GAMES.length > 9 ? '' : `<div class="ae-soon"><b>STILL BREWING</b>${SOON.map(n => `<span>${n}</span>`).join('')}</div>`}
    <div class="ae-flag hide" id="ae-dry">NO-DRINKS MODE: PLAYING FOR WINS</div><div class="ae-flag len hide" id="ae-len"></div><div class="ae-room">JOIN ANY TIME · ROOM <b id="ae-code2"></b></div></section>
  <section id="ae-story"><div class="card"><div><div class="kick"><span id="ae-kick"></span><span class="again hide" id="ae-again"></span></div><h1 id="ae-title"></h1><div class="tale" id="ae-tale"></div></div>
      <div class="how"><h3>HOW TO PLAY</h3><ul id="ae-how"></ul><div class="dr" id="ae-win"></div><div class="dr" id="ae-dr"></div></div></div>
    <div class="sfoot"><div class="go" id="ae-go"></div><div class="ae-rdy" id="ae-rdy"></div></div><div class="bar"><i id="ae-bar"></i></div></section>
  <section id="ae-drinks"><div class="ae-gboard hide" id="ae-gboard"></div><div class="head"><h1 class="ae-h1" id="ae-dh">Bottoms <em>up</em></h1><div class="line" id="ae-dline"></div></div><div class="foot" id="ae-dfoot"></div></section>`;
  // the menu: three big cards, rows of three for a few more, a dense wall of tiles once the pack is big (the full list is on the picker's phone).
  // The wall goes by kind (a tab on the first game of each kind) and shows only what is offered; while the picker hides games it shows them all, the hidden ones dimmed.
  const NG = GAMES.length; let lots = NG > 9, cardEls = [], wallKey = '', spotT = 1.2, spotOn = null;
  function paintWall() {
    const f = [length !== 'normal' && `${LENGTH_NAME[length]} GAMES`, quick && 'QUICK ONES ONLY', hidden.size && `${hidden.size} HIDDEN`].filter(Boolean); $('ae-len').textContent = f.join(' · '); $('ae-len').classList.toggle('hide', !f.length); // (what is set, under the wall)
    const list = hiding ? byKind(GAMES) : shown(), key = [hiding, ...list.map(g => g.id), ...hidden].join(' '); if (key === wallKey) return; wallKey = key;
    const n = list.length; lots = n > 9; const cols = n > 47 ? 8 : n > 30 ? 7 : n > 25 ? 6 : n > 16 ? 5 : 4; // past 30 games: 7 across, so every row clears the crowd on the stage; past 47 (49 tiles with RANDOM and GAUNTLET): 8 across, or an eighth row would come
    $('ae-cards').classList.toggle('many', n > 3); $('ae-cards').classList.toggle('lots', lots); $('ae-cards').style.setProperty('--cols', cols);
    $('ae-menu').classList.toggle('lots', lots);
    let kind = null;
    $('ae-cards').innerHTML = (n > 3 ? `<div class="ae-card gaunt rand" data-g="_random" style="--kc:${RND}"><div class="noclip"><div class="no">?</div></div><h2>RANDOM</h2><p>Game after game, picked for you. It stops when everyone votes to stop.</p><div class="tags"><span>No menu</span><span>Running score</span></div></div><div class="ae-card gaunt" data-g="_gauntlet" style="--kc:#FF6A2B"><div class="noclip"><div class="no">★</div></div><h2>GAUNTLET</h2><p>All ${pool().length} back to back, or build your own set. Most wins takes the crown.</p><div class="tags"><span>Every game</span><span>Running score</span></div></div>` : '') + list.map((g, i) => { const k = KINDS.find(k => k.id === KIND[g.id]), flag = k && KIND[g.id] !== kind ? `<i class="kflag" style="--fc:${k.color}">${esc(k.short)}</i>` : ''; kind = KIND[g.id]; return `<div class="ae-card${hidden.has(g.id) ? ' off' : ''}" data-g="${g.id}" style="--kc:${g.color};--tilt:${lots ? (((i * 7) % 5) - 2) * 0.45 : ''}deg;animation-delay:${lots ? (i * 0.022).toFixed(3) : ''}s">${flag}<div class="noclip"><div class="no">${i + 1}</div></div><h2${g.title.length > 16 ? ' class="long"' : ''}>${esc(g.title)}</h2><p>${esc(g.tagline)}</p><div class="tags">${g.tags.map(x => `<span>${esc(x)}</span>`).join('')}</div></div>`; }).join('').replace(/--tilt:deg;animation-delay:s/g, '');
    cardEls = [...$('ae-cards').querySelectorAll('.ae-card')]; spotOn = null;
  }
  paintWall();
  function spotlight(dt) { // while somebody picks, the wall keeps nudging a random game forward
    if (build && spotOn) { spotOn.classList.remove('spot'); spotOn = null; } if (!lots || build || (spotT -= dt) > 0) return; spotT = 1.6 + Math.random() * 0.8;
    if (spotOn) spotOn.classList.remove('spot'); if (!cardEls.length || hiding) return; let c; do c = cardEls[Math.floor(Math.random() * cardEls.length)]; while (c === spotOn && cardEls.length > 1); spotOn = c; c.classList.add('spot');
  }
  // The code goes up once the room is really open (a phone that scans it before then finds nothing). Once up it stays:
  // the room keeps its code while the TV gets the join service back.
  const GFX = { auto: 'AUTO', low: 'LOW', med: 'MEDIUM', high: 'HIGH' }; function gfx() { $('ae-gfx').textContent = GFX[quality.pick] || 'AUTO'; } gfx();
  function showRoom() {
    if (!net.code || !net.online || (!net.brokerUp && shownCode !== net.code)) { shownCode = ''; $('ae-q').innerHTML = ''; $('ae-code').textContent = '·····'; $('ae-code2').textContent = '·····'; $('ae-link').textContent = 'Opening the room…'; return; }
    if (shownCode === net.code) return; shownCode = net.code; const link = net.padLink();
    $('ae-q').innerHTML = qrSvg(link); $('ae-code').textContent = net.code; $('ae-code2').textContent = net.code; $('ae-link').textContent = link.replace(/^https?:\/\//, '').replace(/\?.*$/, '') + ' · code ' + net.code;
  }
  // The join service (it introduces a phone to this TV) comes and goes. Phones already in play on without it, so the
  // line-up only says so, after a moment: a blink of a second or two is nobody's business.
  function roomNews() {
    clearTimeout(downT);
    if (net.brokerUp) netErr = '';
    else downT = setTimeout(() => { netErr = 'Can\'t reach the join service, so new phones can\'t join right now. Still trying… (K adds a keyboard seat.)'; who(); }, shownCode ? 4000 : 6000);
    showRoom(); who();
  }

  // ================= states =================
  // who picks the next game: the thirstiest player. While the table is dry it is the captain. A bot picks only when nobody else can.
  function whoPicks() { const live = seats.list.filter(s => s.on && !s.late), people = live.filter(s => !s.bot), from = people.length ? people : live; return from.some(s => s.sips > 0) ? seats.byUid(nextPicker(from)) : (seats.captain && seats.captain.on && !seats.captain.late ? seats.captain : from[0]) || null; }
  function set(s) { endBrief(true); if (state === 'lobby' && s !== 'lobby' && pg) { pg.reset(); pg.show(false); } for (const c of [...document.body.classList]) if (c.startsWith('st-')) document.body.classList.remove(c); document.body.classList.add('st-' + s); state = s; rdy = new Set(); rdyAll = false; leaving(false); }
  const NAMEROWS = [{ id: 'head', label: 'Head', options: HEADS.map(h => h.name) }, { id: 'arms', label: 'Arms', options: ARMS.map(h => h.name) }, { id: 'legs', label: 'Legs', options: LEGS.map(h => h.name) }];
  function lobbyScreen(s, fresh) {
    seats.status(s, { name: s.name, color: seats.color(s), msg: '' });
    if (pg && state === 'lobby') { if (s.ready) pg.join(s); else pg.leave(s); }
    if (!s.ready) { if (fresh || !s.ui || s.ui.kind !== 'form') seats.screen(s, { kind: 'form', title: 'Build your body', name: true, rows: NAMEROWS, colors: COLORS, draw: 'DRAW YOUR FACE', drawHead: FACE_HEAD, random: 'SURPRISE ME', submit: 'READY', submitted: 'READY!', values: { name: s.name, ...s.spec }, sub: 'Looks only. Nobody is faster for having chicken legs.' }); return; }
    const cap = seats.captain, mine = cap === s, links = [...(mine ? [{ id: 'start', label: 'START THE NIGHT' }] : []), { id: '_edit', label: 'CHANGE MY BODY' }, ...(s.kb || s.bot ? [] : [{ id: '_invite', label: 'INVITE', share: true }, { id: '_app', label: 'GET THE APP', app: true }])]; // INVITE: the phone's own share sheet with the join link. GET THE APP: how to put the controller on the Home Screen; a phone that already runs it from there leaves the button out (both: see kit/couch.js)
    if (!pg) { seats.screen(s, { kind: 'pick', title: `You're in, ${s.name}`, body: mine ? 'You are the captain. Start when the line-up looks right.' : `${cap ? cap.name : 'The captain'} starts the night.`, options: links, keep: true }); return; }
    const held = pg.holding(s); // on the stage: walk around, pick stuff up, smack people
    seats.screen(s, { kind: 'stick', hint: 'Walk around', buttons: [held ? { label: 'THROW', sub: held } : { label: 'GRAB', sub: 'pick stuff up' }, { label: 'SMACK', sub: 'hit whoever is in front' }], links });
  }
  function goLobby() {
    for (const s of seats.list) s.late = false; set('lobby'); want.x = 0.21; want.y = 0.03; want.ty = 1.05; music(MUSIC('menu'), 0.45); card = null; if (pg) pg.show(true);
    { const now = performance.now(), keep = +(QS.get('hold') || 90000); for (const s of seats.list) if (!s.on) s.hold = Math.max(s.hold || 0, now + keep); } // (back here in the middle of a night: a phone asleep for 20 seconds lost its seat, its sips and its wins on the first frame, under a card that says everyone keeps them)
    for (const s of seats.list) lobbyScreen(s, true); who();
  }
  function who() {
    const n = seats.list.length, r = seats.list.filter(s => s.ready).length, cap = seats.captain, away = seats.list.filter(held).length;
    $('ae-who').innerHTML = !n ? '<span class="wait">Waiting for the first phone…</span>' : away ? `Picking up where you left off <span class="wait">· ${away} phone${away === 1 ? '' : 's'} joining again</span>` : r < n ? `${r} of ${n} ready <span class="wait">· still dressing</span>` : `Everybody's in. <b>${esc(cap.name)}</b>, ${cap.kb ? 'press 1 (START THE NIGHT)' : 'press START on your phone'}`;
    $('ae-err').textContent = netErr;
  }
  function goMenu() {
    for (const s of seats.list) if (!dressing(s)) { s.late = false; s.ready = true; } // a late joiner still building a body keeps building
    set('menu'); want.x = 0; want.y = NG > 30 ? 0.4 : lots ? 0.36 : 0.31; want.z = NG > 30 ? 15.5 : 12.5; want.ty = 1.0; for (const c of cardEls) c.classList.remove('hot'); gaunt = null; build = null; hiding = false; paintWall(); music(MUSIC('menu'), 0.45); card = null;
    picker = whoPicks();
    menuScreens();
  }
  function menuScreens() {
    const nb = build ? build.length : 0;
    $('ae-picker').innerHTML = !picker ? '' : build ? `<b>${esc(picker.name)}</b> is building a gauntlet: ${nb} game${nb === 1 ? '' : 's'}.<br>Tap games on the phone, then START.` : hiding ? `<b>${esc(picker.name)}</b> is hiding games: ${hidden.size} hidden.<br>Tap games on the phone, then DONE.` : `<b>${esc(picker.name)}</b> picks${picker.sips > 0 ? ' (thirstiest so far)' : ''}.<br>The menu is on their phone.`;
    const grouped = (list, opt) => { const out = []; let cur = null; for (const g of list) { if (KIND[g.id] !== cur) { cur = KIND[g.id]; const k = KINDS.find(k => k.id === cur); if (k) out.push({ id: '_k:' + k.id, head: true, off: true, label: k.name, sub: k.sub || '', color: k.color }); } out.push(opt(g)); } return out; }; // a heading before each kind (a phone shows it as a heading, not a button)
    const offer = shown();
    $('ae-dry').classList.toggle('hide', drinksOn);
    for (const c of cardEls) { const k = build ? build.indexOf(c.dataset.g) : -1; c.classList.toggle('pick', k >= 0); c.dataset.n = k >= 0 ? k + 1 : ''; }
    $('ae-cards').classList.toggle('building', !!build);
    for (const s of seats.list) {
      if (s.late) continue;
      if (s === picker) seats.screen(s, build
        ? { kind: 'pick', title: `Gauntlet: ${nb} picked`, body: 'Tap games to add them (they play in that order). Tap again to take one out.', cols: 2, keep: true, stay: true, sels: build.map(id => 'gb:' + id),
          options: [{ id: '_ggo', label: nb >= 2 ? `START · ${nb} GAMES` : 'PICK 2 OR MORE', off: nb < 2, color: '#FF6A2B' }, { id: '_grand', label: 'ADD 5 RANDOM', sub: 'feeling lucky' }, ...grouped(offer, g => ({ id: 'gb:' + g.id, label: g.title, sub: minsTxt(g.id) + ' min', color: g.color })), { id: '_gback', label: 'BACK', sub: 'to the menu' }] }
        : hiding ? { kind: 'pick', title: `Hide games: ${hidden.size} hidden`, body: 'Tap a game to take it out of the menu, RANDOM and gauntlets. Tap it again to bring it back. This TV remembers.', cols: 2, keep: true, stay: true, sels: [...hidden].map(id => 'hd:' + id),
          options: [{ id: '_hdone', label: 'DONE', color: '#FF6A2B' }, { id: '_hnone', label: 'SHOW ALL', sub: 'bring every game back', off: !hidden.size }, ...grouped(byKind(GAMES), g => ({ id: 'hd:' + g.id, label: g.title, sub: hidden.has(g.id) ? 'hidden' : '', color: g.color, off: !hidden.has(g.id) && !canHide() }))] }
        : { kind: 'pick', title: 'Pick the game', cols: GAMES.length > 8 ? 2 : 1, keep: true, options: [...(GAMES.length > 3 ? [{ id: '_random', label: 'RANDOM', sub: 'game after game, until everyone votes to stop', color: RND }, { id: '_gall', label: `GAUNTLET: ALL ${offer.length}`, sub: 'every game back to back, shuffled', color: '#FF6A2B' }, { id: '_gbuild', label: 'BUILD A GAUNTLET', sub: 'pick the games you want', color: '#FF6A2B' },
          { id: '_quick', label: `QUICK ONES: ${quick ? 'ON' : 'OFF'}`, sub: `only games of ${QUICK} minutes or less` }, { id: '_len', label: `LENGTH: ${LENGTH_NAME[length]}`, sub: 'more or fewer rounds · tap to change' }, { id: '_hide', label: 'HIDE GAMES', sub: hidden.size ? `${hidden.size} hidden on this TV` : 'take games out of the menu' }] : []), ...grouped(offer, g => ({ id: g.id, label: g.title, sub: `${minsTxt(g.id)} min · ${g.tagline}`, color: g.color })), { id: '_drinks', label: drinksOn ? 'DRINKS: ON' : 'DRINKS: OFF', sub: 'tap to switch' }, { id: '_lobby', label: 'BACK TO THE LINE-UP', sub: 'change bodies, add a friend' }] });
      else seats.screen(s, { kind: 'wait', title: `${picker ? picker.name : 'Somebody'} is ${build ? 'building a gauntlet' : hiding ? 'hiding games' : 'picking'}`, body: 'Heckle them.' });
    }
  }
  function hideTap(id) {
    if (hidden.has(id)) hidden.delete(id); else if (GAMES.some(g => g.id === id) && canHide()) hidden.add(id); else return;
    keep.set('ae-hidden', [...hidden]); sfx('click', 0.5); paintWall(); if (state === 'menu') menuScreens();
  }
  function startGauntlet(ids) {
    gaunt = { ids: ids.slice(), i: 0, base: new Map() }; build = null; for (const s of seats.list) gaunt.base.set(s.uid, { w: s.wins, s: s.sips });
    sfx('ding', 0.8); gauntNext();
  }
  function startRandom(ids = []) { // (ids: the first games of the run, for the tests; after them the draw decides)
    ids = ids.filter(id => GAMES.some(g => g.id === id));
    gaunt = { ids, i: 0, base: new Map(), random: true, votes: new Set(), seen: new Set(ids), played: 0, lost: 0 }; build = null; for (const s of seats.list) gaunt.base.set(s.uid, { w: s.wins, s: s.sips });
    sfx('ding', 0.8); gauntNext();
  }
  function drawGame() { // a game this lap has not had yet. When all have been played they are all in again, but never the same game twice running
    const all = pool(), last = gaunt.ids[gaunt.ids.length - 1];
    let left = all.filter(id => !gaunt.seen.has(id)); if (!left.length) { gaunt.seen.clear(); left = all.filter(id => id !== last); if (!left.length) left = all; }
    const id = left[Math.floor(Math.random() * left.length)]; gaunt.seen.add(id); return id;
  }
  function gauntNext() { // the next game of the gauntlet, straight to its story card
    if (!gaunt) { goMenu(); return; }
    if (gaunt.random && gaunt.i >= gaunt.ids.length) gaunt.ids.push(drawGame());
    if (gaunt.i >= gaunt.ids.length) { gauntEnd(); return; }
    const g = GAMES.find(g => g.id === gaunt.ids[gaunt.i]); if (!g) { gaunt.i++; gauntNext(); return; }
    const run = gaunt;
    loadGame(g).then(d => { if (gaunt !== run) return; run.lost = 0; if (state !== 'game' && state !== 'lobby') goStory(d); }).catch(e => {
      console.warn('game', g.id, e); if (gaunt !== run) return;
      if (run.random && ++run.lost >= 3) { gaunt = null; goMenu(); toast('The next game would not load, so <b>RANDOM</b> stopped. Is this screen still online?'); return; } // (a run with no end must not spin on a dead line)
      run.i++; gauntNext();
    });
  }
  // RANDOM's vote: everyone whose phone is awake has to want out. Bots have no say, and a phone that is asleep is not waited for.
  const voters = () => seats.list.filter(s => s.on && !s.late && !s.bot);
  function votes() { const v = gaunt && gaunt.random ? voters() : []; return { n: v.filter(s => gaunt.votes.has(s.uid)).length, of: v.length }; }
  const allOut = () => { const v = votes(); return v.of > 0 && v.n >= v.of; };
  const voteLine = () => { const v = votes(); return `<i>${v.n} of ${v.of}</i> voted to stop RANDOM <small>(it takes everyone)</small>`; };
  const voteOpt = s => { const v = votes(), mine = gaunt.votes.has(s.uid); return { id: '_stop', label: mine ? 'I VOTED TO STOP' : 'VOTE TO STOP', sub: mine ? `tap to take it back · ${v.n} of ${v.of}` : `${v.n} of ${v.of} want out · it takes everyone`, color: RND }; };
  const voting = () => !!gaunt && !!gaunt.random && (state === 'story' || (state === 'drinks' && !!card && card.phase === 'tally' && !card.crown));
  function counted() { // a vote came in or was taken back, or a phone came or went: stop when everyone wants out, else show the new count
    if (!voting()) return; const v = votes();
    if (state === 'story') { if (v.of > 0 && v.n >= v.of) endRandom(); else storyScreens(); }
    else tallyScreens(); // a drinks card is never cut short: it says the crown is next, and there is still time to take a vote back
  }
  function endRandom() { if (!gaunt) return; if (gaunt.played < 1) { gaunt = null; goMenu(); toast('<b>RANDOM</b> stopped'); } else gauntEnd(); }
  // READY (story card) and DONE (drinks card): the crew is everyone but the picker whose phone is awake (bots and late
  // joiners have no say). Once all of them have pressed it the card goes, after a moment to see it on the TV. The picker
  // can still start at once, and with nobody else to ask (the picker alone with bots) only the picker or the clock moves it.
  const crew = () => voters().filter(s => s !== picker);
  const tallying = () => state === 'drinks' && !!card && card.phase === 'tally';
  function readyCheck() { // somebody pressed it, or a phone came or went
    if (brief) { briefCheck(); return; }
    if (state !== 'story' && !tallying()) return;
    const c = crew(), all = c.length > 0 && c.every(s => rdy.has(s.uid));
    const el = state === 'story' ? $('ae-rdy') : $('ae-dfoot').querySelector('.ae-rdy');
    if (el) el.innerHTML = !c.length ? '' : all ? `<em>${state === 'story' ? 'EVERYONE\'S READY' : 'EVERYONE\'S DONE'}</em>` : `<i>${state === 'story' ? 'READY' : 'DONE'}</i>` + c.map(s => `<span class="${rdy.has(s.uid) ? 'on' : ''}" style="--pc:${seats.color(s)}">${esc(s.name)}</span>`).join('');
    if (!all || rdyAll) return;
    rdyAll = true; sfx('ding', 0.6);
    if (state === 'story') storyT = Math.min(storyT, 1.2); else card.t = Math.min(card.t, 1.2);
  }
  function standing() { // gauntlet wins and sips since it started, best first
    return seats.list.map(s => { if (!gaunt.base.has(s.uid)) gaunt.base.set(s.uid, { w: s.wins, s: s.sips }); const b = gaunt.base.get(s.uid); return { s, w: s.wins - b.w, sips: s.sips - b.s }; }).sort((a, b) => b.w - a.w || a.sips - b.sips);
  }
  function gauntEnd() { // the crown: most wins hands out 3, fewest wins drinks 2
    const g = gaunt; if (!g) { goMenu(); return; } const st = standing(), played = g.played || 0; gaunt = null; // (the games that were played to their end: END THE GAUNTLET after the first one said "1 of 0")
    const top = Math.max(...st.map(x => x.w)), low = Math.min(...st.map(x => x.w)), champs = st.filter(x => x.w === top && top > 0), last = st.length > 1 && low < top ? st.filter(x => x.w === low) : [];
    const results = st.map(x => ({ id: x.s.uid, give: champs.includes(x) ? 3 : 0, take: last.includes(x) ? 2 : 0, win: champs.includes(x), note: `${x.w} win${x.w === 1 ? '' : 's'}${drinksOn ? ` · ${x.sips} sips` : ''}` }));
    const games = `${played} game${played === 1 ? '' : 's'}`;
    if (g.random) goDrinks(results, champs.length ? `${champs.map(x => x.s.name).join(' & ')} won the random run: ${top} of ${games}` : `${games}, and nobody won a single one. Impressive.`, 'random');
    else goDrinks(results, champs.length ? `${champs.map(x => x.s.name).join(' & ')} won the gauntlet: ${top} of ${played}` : 'Nobody won a single game. Impressive.', true);
  }
  function gboard() {
    const el = $('ae-gboard'); if (!gaunt) { el.classList.add('hide'); return; }
    const nx = GAMES.find(g => g.id === gaunt.ids[gaunt.i + 1]);
    el.innerHTML = (gaunt.random ? `<h3>RANDOM · GAME <b>${Math.max(1, gaunt.played)}</b></h3>` : `<h3>GAUNTLET <b>${Math.min(gaunt.i + 1, gaunt.ids.length)}</b> / ${gaunt.ids.length}</h3>`) + standing().map((x, i) => `<div class="${i === 0 && x.w > 0 ? 'lead' : ''}" style="--pc:${seats.color(x.s)}"><i>${i + 1}</i><span>${esc(x.s.name)}</span><em>${x.w}</em></div>`).join('') + `<small>${gaunt.random ? 'NEXT: A SURPRISE' : nx ? `NEXT: ${esc(nx.title)}` : 'NEXT: THE CROWN'}</small>`;
    el.classList.remove('hide');
  }
  function advance() { // after the drinks card
    // Once for each card. The card stays up while the next game's file arrives, and its clock, already at nought, asked
    // again on every frame: a gauntlet skipped a game for each frame of the wait, a random run drew one. NEXT tapped twice did the same.
    if (card) { if (card.left) return; card.left = true; }
    if (!gaunt) { goMenu(); return; }
    if (gaunt.random && allOut()) { endRandom(); return; } // everyone voted on this card, or the last one who had not fell asleep during the game
    gaunt.i++; gauntNext();
  }
  function goStory(g) {
    const k = played.get(g.id) || 0; // a game the crew has played tonight already: they know it, so its card is short
    def = g; set('story'); storyT0 = storyT = TEST ? 8 : k ? 12 : readFor(wordsIn(g.story, g.how, g.wins, drinksOn ? g.drinks : ''), 6, 22, 45); music(MUSIC('menu'), 0.25);
    ui.style.setProperty('--kc', g.color); $('ae-kick').textContent = (!gaunt ? '' : gaunt.random ? `RANDOM · GAME ${gaunt.played + 1} · ` : `GAUNTLET · GAME ${gaunt.i + 1} OF ${gaunt.ids.length} · `) + g.tags.join(' · ').toUpperCase() + (length !== 'normal' && hasLength(g.id, length) ? ` · ${LENGTH_NAME[length]} VERSION` : ''); $('ae-title').textContent = g.title; $('ae-tale').textContent = g.story;
    const n = k + 1, nth = ['', '', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH'][n] || n + ((n % 100 > 10 && n % 100 < 14) ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');
    $('ae-again').textContent = k ? `${nth} TIME TONIGHT` : ''; $('ae-again').classList.toggle('hide', !k);
    $('ae-how').innerHTML = g.how.map(h => `<li>${esc(h)}</li>`).join(''); $('ae-win').innerHTML = `<b>TO WIN</b> ${esc(g.wins)}`; $('ae-dr').innerHTML = `<b>DRINKS</b> ${esc(g.drinks)}`; $('ae-dr').classList.toggle('hide', !drinksOn);
    fitStory(); storyScreens(); sfx('ding', 0.6);
  }
  // The longest rules must fit a 1280x720 window too (a laptop at 150% on a TV): each column's words shrink a step at a
  // time until it is no taller than the card (--sl: the story, --sh: HOW IT WORKS, which is tilted), never under 64%.
  // The card ends above the line with START and the READY lights, so neither runs into them.
  function fitStory() {
    const card = $('ae-story').querySelector('.card');
    for (const [el, v, tilt] of [[card.firstElementChild, '--sl', 0], [card.querySelector('.how'), '--sh', 0.025]]) {
      let f = 1; card.style.setProperty(v, '1');
      while (f > 0.66 && el.offsetHeight + el.offsetWidth * tilt > card.clientHeight) card.style.setProperty(v, (f -= 0.04).toFixed(2));
    }
  }
  function storyScreens() {
    const rnd = !!gaunt && !!gaunt.random;
    $('ae-go').innerHTML = rnd ? `It starts by itself · ${voteLine()}` : picker ? `<b>${esc(picker.name)}</b>: press START when everyone gets it (or Enter here)` : '';
    for (const s of seats.list) storyScreen(s);
    readyCheck();
  }
  // The picker has START (and BACK, SKIP, END THE GAUNTLET), everyone else READY: once they all are, it starts. In a
  // random run every phone has the vote too; before its first game the picker can still back out (a slip of the thumb).
  function storyScreen(s) {
    if (s.late) return; const g = def, rnd = !!gaunt && !!gaunt.random, mine = s === picker, ok = rdy.has(s.uid);
    const ready = [{ id: '_ready', label: ok ? 'READY ✓' : 'I\'M READY', sub: ok ? 'waiting for the others' : 'skips the wait once everyone is', color: g.color }];
    const options = rnd ? [...(mine ? [{ id: 'go', label: 'START', sub: 'skips the wait' }, { id: '_skip', label: 'SKIP THIS ONE' }] : ready), voteOpt(s), ...(mine && !gaunt.played ? [{ id: '_back', label: 'BACK', sub: 'to the menu' }] : [])]
      : !mine ? ready : gaunt ? [{ id: 'go', label: 'START', sub: 'skips the wait' }, { id: '_skip', label: 'SKIP THIS ONE' }, { id: '_gend', label: 'END THE GAUNTLET', sub: 'crown whoever leads' }] : [{ id: 'go', label: 'START', sub: 'skips the wait' }, { id: '_back', label: 'BACK' }];
    const sub = mine ? 'It also starts once everyone else is READY.' : picker && !picker.bot ? `${picker.name} can start it too. If nobody does, it starts by itself.` : 'If nobody taps, it starts by itself.';
    seats.screen(s, { kind: 'pick', card: true, title: g.title, body: g.phone, sub, options, keep: true, sel: ok ? '_ready' : '' });
  }
  // A model a game loads while it plays (a car pulling in, the buildings, the furniture) is handed over once its shaders are
  // made, on the side where the browser can: made on the frame it first showed, they held the picture up.
  const readied = m => { const g = game; if (!g || !g.scene || !g.camera) return m; try { return renderer.compileAsync(m, g.camera, g.scene).then(() => m, () => m); } catch (e) { return m; } };
  function banner(text, small, secs) { hud.querySelectorAll('.ae-banner').forEach(b => b.remove()); const b = document.createElement('div'); b.className = 'ae-banner'; b.innerHTML = esc(text) + (small ? `<small>${esc(small)}</small>` : ''); hud.appendChild(b); const w = hud.clientWidth * 0.94, sw = b.scrollWidth; if (w > 0 && sw > w) b.style.fontSize = Math.max(18, parseFloat(getComputedStyle(b).fontSize) * w / sw) + 'px'; setTimeout(() => b.remove(), secs * 1000); lastBanner = { a: [text, small, secs], at: performance.now() }; } // long names shrink to fit the screen instead of running off it
  // ----- a brief: a game that hands out a new job, a new role or a new button stops and says so first -----
  //   ctx.brief({ title, text, each: p => ({ title, body }) })
  // title and text stand on the TV; each says what one player's own phone reads (body: a line a control, 'Stick: run').
  // The game holds still (its update is not called) for as long as the words take to read, 14 s at most, or until every
  // phone that is awake has tapped READY, or Enter on the host computer. What the game sends to a phone meanwhile waits and
  // comes up after. Call it anywhere in the game's own code; that update still ends, so the scene behind the card is set.
  // The night test does not stop for them (?brief=1 there does, or AE.brief(true)).
  let brief = null, lastBanner = null, briefs = !TEST || QS.get('brief') === '1';
  function goBrief({ title = '', text = '', each = null } = {}, players = []) {
    if (!briefs || state !== 'game') return;
    const say = new Map(); let most = 0; for (const p of players) { let e = null; try { e = each && each(p); } catch (x) { console.warn('brief', x); } e = e || {}; const m = { title: e.title || title, body: e.body || text }; say.set(p, m); most = Math.max(most, wordsIn(m.title, m.body)); }
    const secs = readFor(Math.max(most, wordsIn(title, text)), 4, 6, 14), want = brief ? brief.want : new Map();
    const b = lastBanner && performance.now() - lastBanner.at < 250 ? lastBanner.a : null; if (b) hud.querySelectorAll('.ae-banner').forEach(x => x.remove());
    for (const p of players) if (!want.has(p)) want.set(p, p.ui);
    brief = { t: secs, t0: secs, say, want, players, wait: 1, banner: b, all: false }; rdy = new Set();
    let el = $('ae-brief'); if (!el) { el = document.createElement('div'); el.id = 'ae-brief'; ui.appendChild(el); }
    el.style.setProperty('--kc', def.color); el.innerHTML = `<div class="box"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="foot"><span>Tap READY on your phone, or press Enter here, to skip the wait</span><div class="ae-rdy"></div></div><div class="bar"><i></i></div></div>`;
    document.body.classList.add('briefing'); for (const p of players) briefScreen(p); briefCheck(); sfx('ding', 0.4);
  }
  function briefScreen(s) {
    if (!brief || !brief.say.has(s)) return; const m = brief.say.get(s), ok = rdy.has(s.uid);
    seats.screen(s, { kind: 'pick', card: true, title: m.title, body: m.body, options: [{ id: '_ready', label: ok ? 'READY ✓' : 'I\'M READY', sub: ok ? 'waiting for the others' : 'skips the wait once everyone is' }], keep: true, sel: ok ? '_ready' : '', theme: { acc: def.color, bg: def.phoneBg || '#0E1512' } });
  }
  function briefCheck() {
    if (!brief) return; const c = brief.players.filter(s => s.on && !s.bot && !s.late), all = c.every(s => rdy.has(s.uid)); // (bots alone wait for nobody)
    const el = $('ae-brief').querySelector('.ae-rdy'); el.innerHTML = c.map(s => `<span class="${rdy.has(s.uid) ? 'on' : ''}" style="--pc:${seats.color(s)}">${esc(s.name)}</span>`).join('');
    if (all && !brief.all) { brief.all = true; brief.t = Math.min(brief.t, 0.5); }
  }
  function endBrief(over) { // over: the game is being put away, so nothing it wanted on the phones matters any more
    if (!brief) return; const b = brief; brief = null; rdy = new Set(); document.body.classList.remove('briefing'); lastBanner = null; if (over) return;
    for (const [s, u] of b.want) if (u && seats.list.includes(s) && !s.late) seats.screen(s, u);
    if (b.banner) banner(...b.banner);
  }
  const ctxFor = (g, players) => ({
    THREE, renderer, canvas, hud, players, seats, test: TEST, quality, drinksOn,
    ctl: s => seats.ctl(s), screen: (s, u) => { u = { ...u, theme: { acc: g.color, bg: g.phoneBg || '#0E1512', ...(u.theme || {}) } }; if (brief && brief.say.has(s)) brief.want.set(s, u); else seats.screen(s, u); }, status: (s, st) => seats.status(s, st), vibrate: (s, ms) => seats.vibrate(s, ms),
    opt: (k, d) => { if (QS.get(k) != null && isFinite(+QS.get(k))) return +QS.get(k); const v = lenOpt(g.id, length, k, players.length); return v !== undefined ? v : d; }, // the TV's address wins, then SHORT or LONG (src/ae/kinds.js), then the game's own
    banner(text, small = '', secs = 1.8) { if (!TEST) secs = Math.max(secs, Math.min(4.5, 0.6 + wordsIn(text, small) / 3)); if (brief) brief.banner = [text, small, secs]; else banner(text, small, secs); }, // (never gone before it can be read; one called while a brief is up shows when the game goes on)
    brief: o => goBrief(o, players),
    // Something a game builds ahead to show later (the next scene's set in a movie game): its shaders, shadows too, made now,
    // on the side where the browser can. And a scene the game also draws another way (into a texture: a scope, a security
    // camera; or under other fog: a helmet cam) has that way made as the game comes up.
    ready: (obj, sc, cam) => { try { prime(obj); warmShadows(obj, sc, cam); return renderer.compileAsync(obj, cam, sc).catch(() => { }); } catch (e) { return Promise.resolve(); } },
    warmView: (sc, cam, target = null, fog = sc.fog) => { const was = sc.fog, rt = renderer.getRenderTarget(); try { prime(sc); sc.fog = fog; renderer.setRenderTarget(target); renderer.compile(sc, cam); } catch (e) { } finally { sc.fog = was; renderer.setRenderTarget(rt); } },
    color: s => seats.color(s), sfx, tone, noise, lib: (path, o) => lib(path, o).then(readied), hasSound, sound: (name, path) => TEST ? Promise.resolve() : libSound(name, path).catch(() => { }), nameTag: (name, color, o) => { const t = nameTag(name, color, o); if (players.some(p => p.name === name)) t.userData.aeTag = 1; return t; }, makeChar,
  });
  // ----- players' name tags that overlap on screen stack upwards instead of piling on one another (a crowd of seven was one unreadable smear).
  // Only tags that carry a player's name; a game with more than one view of its scene turns it off with game.declutter = false.
  // A tag is also never drawn smaller than TAG_MIN of the picture's height: its letters 14 px on a 720-line TV, what a friend on
  // the couch can still read (a far camera made them 4 to 10 px in some games). The game's own size for it is kept (tagB) and
  // only ever made bigger, so a game that sets its tags' size itself, once or every frame, still has the last word above that.
  const TV1 = new THREE.Vector3(), TV2 = new THREE.Vector3(), TUP = new THREE.Vector3(), placed = [], TAG_MIN = 14 / 0.6 / 720; let tagList = [], tagT = 0;
  function declutter(dt) {
    if (!game || game.declutter === false || !game.camera) return;
    if ((tagT -= dt) <= 0) { tagT = 0.5; tagList = []; game.scene.traverse(o => { if (o.isSprite && o.userData.aeTag) tagList.push(o); }); }
    if (!tagList.length) return;
    const cam = game.camera, k = Math.min(1, dt * 10), rows = []; placed.length = 0; TUP.setFromMatrixColumn(cam.matrixWorld, 1).normalize();
    for (const s of tagList) {
      let v = s.visible && !!s.parent; for (let p = s.parent; v && p; p = p.parent) v = p.visible;
      if (!v) { s.center.y = 0.5; continue; }
      s.getWorldPosition(TV1); s.getWorldScale(TV2); const hw = TV2.y, ww = TV2.x; TV2.copy(TV1).addScaledVector(TUP, hw); TV1.project(cam); TV2.project(cam);
      if (TV1.z > 1 || TV1.z < -1) continue;
      const u = s.userData, x = (TV1.x * 0.5 + 0.5) * W, y = (0.5 - TV1.y * 0.5) * H; let h = Math.abs(TV2.y - TV1.y) * 0.5 * H;
      if (s.scale.y > 0 && h > 0 && s.material.sizeAttenuation !== false) { // (a tag kept one size on the screen is its game's business: its scale is not metres)
        if (s.scale.y !== u.tagS) { u.tagB = s.scale.y; u.tagBx = s.scale.x; } // (the game set this size itself)
        const own = h * u.tagB / s.scale.y, f = Math.max(1, TAG_MIN * H / own);
        if (s.scale.y !== u.tagB * f) { s.scale.set(u.tagBx * f, u.tagB * f, s.scale.z); } u.tagS = s.scale.y; h = own * f;
      }
      const w = h * (ww / Math.max(1e-6, hw)) * (u.tw || 1);
      if (!(h > 0.5 && h < H)) continue; rows.push({ s, x, y, h, w });
    }
    if (rows.length < 2) return;
    rows.sort((a, b) => b.y - a.y); // from the bottom of the screen up: the lower tag keeps its place
    for (const r of rows) {
      const th = r.h * 0.62; let n = 0; // the words fill about 0.6 of the tag's height
      for (; n < 6; n++) { const cy = r.y - n * th; if (!placed.some(p => Math.abs(p.x - r.x) < (p.w + r.w) / 2 && Math.abs(p.y - cy) < (p.h + th) / 2)) break; }
      placed.push({ x: r.x, y: r.y - n * th, w: r.w, h: th });
      r.s.center.y += (0.5 - n * 0.62 - r.s.center.y) * k;
    }
  }
  function startGame(g) {
    def = g; set('game'); hud.className = 'hud-' + g.id; hud.innerHTML = ''; canvas.style.filter = '';
    for (const s of seats.list) { s.late = false; s.ready = true; seats.status(s, { name: s.name, color: seats.color(s), msg: g.title }); if (s.tag) s.tag.style.opacity = 0; }
    tagList = []; tagT = 0; fails = failsAll = 0; ran = 0; limit = 60 * capOf(g.id, length); // (ran: the seconds this game has been handed, limit: when it has run far past its time)
    try { game = g.create(ctxFor(g, seats.list.slice())); game.def = g; } catch (e) { game = null; failed(e, 'start'); return; }
    music(TEST ? null : MUSIC(g.music), g.musicVol ?? 0.4);
    resize(W, H); warm();
  }
  // The shaders for everything the game has built, hidden things too, are made now, while the game comes up. One made in
  // the middle of play (the first explosion, a scope that opens, a new kind of prop) froze the picture: a tenth of a second
  // to a whole second on a slow machine. Where the browser can, they are made in the background while the first frames draw.
  // A game that draws a second scene of its own (game.world: split screens, a map and a helmet cam) gets that one made too.
  // An instanced mesh given its first colour mid-game (sparks, flying bits) needed another shader at that moment, so each
  // gets its colours now, all white: what three gives it on the first colour, and white changes nothing on the screen.
  const prime = root => root.traverse(o => { if (o.isInstancedMesh && !o.instanceColor) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * 3).fill(1), 3); });
  function warm() {
    try {
      for (const sc of [game.scene, game.world]) if (sc && sc.isScene) { onePass(sc); prime(sc); renderer.compile(sc, game.camera); warmShadows(sc, sc, game.camera); }
    } catch (e) { }
  }
  // A see-through material shown from both sides is drawn twice by three, its back faces then its front, and marked changed
  // both times, so three works its shader out again on every draw of every frame (a big part of the TV's time in games full
  // of rings, glows and panels). One that writes no depth looks the same drawn once from both sides, so it is: when the game
  // comes up, and every second for things the game makes later (onePassT).
  const onePass = root => root.traverse(o => { const m = o.material; if (!m) return; for (const x of Array.isArray(m) ? m : [m]) if (x.transparent && x.side === THREE.DoubleSide && !x.depthWrite && !x.forceSinglePass) x.forceSinglePass = true; });
  let onePassT = 0;
  // Shadows: everything that casts one is drawn into the light's shadow map with three's own depth material, set the way the
  // thing's material is (its side, its texture, its alpha test), with no fog. compile() leaves those out, so the first shadow
  // of a kind (a movie game's first scene with things that cast one) made its shader mid-play. They are made here on stand-ins
  // that share the things' shapes. The stand-ins' materials are kept until the game is put away: freed sooner, their shaders
  // would go with them before the shadow pass took them up.
  const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  const shadowKeep = []; let shadowRT = null;
  function warmShadows(root, sc, cam) {
    const sm = renderer.shadowMap; if (!sm.enabled || !root || !sc || !sc.isScene || !cam) return;
    let depth = false, dist = false; // which of three's two depth materials the lights that are on will use
    sc.traverseVisible(o => { if (o.isLight && o.castShadow && o.shadow && o.layers.test(cam.layers)) { if (o.isPointLight) dist = true; else depth = true; } });
    if (!depth && !dist) return;
    const vsm = sm.type === THREE.VSMShadowMap, stand = new THREE.Scene(), seen = new Set();
    const add = (o, m, point) => {
      const g = o.geometry, own = point ? o.customDistanceMaterial : o.customDepthMaterial;
      const key = [point, (own || m).uuid, !!o.isInstancedMesh, !!o.instanceColor, !!o.morphTexture, !!o.isSkinnedMesh, !!g.attributes.normal, Object.keys(g.morphAttributes).map(k => k + g.morphAttributes[k].length).join('/')].join();
      if (seen.has(key)) return; seen.add(key);
      let d = own;
      if (!d) { // as three's shadow map sets its own (getDepthMaterial in WebGLShadowMap.js)
        d = point ? new THREE.MeshDistanceMaterial() : new THREE.MeshDepthMaterial(); shadowKeep.push(d);
        d.side = m.shadowSide !== null ? m.shadowSide : vsm ? m.side : SHADOW_SIDE[m.side];
        for (const k of ['map', 'alphaMap', 'clipShadows', 'clippingPlanes', 'clipIntersection', 'displacementMap', 'displacementScale', 'displacementBias', 'wireframe']) d[k] = m[k];
        d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest;
      }
      const p = o.isInstancedMesh ? new THREE.InstancedMesh(g, d, 1) : o.isSkinnedMesh ? new THREE.SkinnedMesh(g, d) : new THREE.Mesh(g, d);
      if (o.isInstancedMesh) { p.instanceColor = o.instanceColor; p.morphTexture = o.morphTexture; }
      stand.add(p);
    };
    root.traverse(o => {
      if (!o.isMesh || o.isBatchedMesh || !(o.castShadow || (vsm && o.receiveShadow))) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.visible) { if (depth) add(o, m, false); if (dist) add(o, m, true); }
    });
    if (!stand.children.length) return;
    // the shadow pass draws into a target of its own (no tone mapping, linear colour) and with no fog: the same here
    const fog = sc.fog, rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    try { shadowRT = shadowRT || new THREE.WebGLRenderTarget(1, 1); sc.fog = null; renderer.setRenderTarget(shadowRT); renderer.compile(stand, cam, sc); }
    finally { sc.fog = fog; renderer.setRenderTarget(rt, face, mip); }
  }
  function closeGame() {
    endBrief(true);
    const sc = game.scene; try { game.dispose(); } catch (e) { console.warn(e); }
    // (a draw of a game's own that threw half way left the renderer as that draw had set it: every later game drew over the last picture, or into one corner)
    try { renderer.autoClear = true; renderer.info.autoReset = true; renderer.setScissorTest(false); const sz = renderer.getSize(new THREE.Vector2()); renderer.setViewport(0, 0, sz.x, sz.y); } catch (e) { console.warn(e); }
    freeDrawn(sc); for (const m of shadowKeep.splice(0)) m.dispose(); game = null; tagList = []; hud.innerHTML = ''; hud.className = ''; canvas.style.filter = ''; renderer.setClearColor(0x000000, 1); // (tagList: the old game's name tags held its whole scene until the next game began)
    for (const s of seats.list) if (s.st && s.st.msg) seats.status(s, { name: s.name, color: seats.color(s), msg: '' }); // the top of each phone said what the game said last, all through the drinks card, the menu and the next story card
  }
  function endGame() {
    let res, line; try { res = game.results || []; line = game.headline || ''; } catch (e) { failed(e, 'end'); return; }
    const id = def && def.id; closeGame(); if (gaunt) gaunt.played = (gaunt.played || 0) + 1; if (id) played.set(id, (played.get(id) || 0) + 1); goDrinks(res, line);
  }
  // A game threw an error. One bad frame is survived (the next one may well be fine). Three in a row, twenty in one game,
  // or an error while it starts or ends, and the game is stopped: no drinks card, the TV says which game it was, and the
  // night goes on with the menu, or with the next game of a gauntlet or a random run. It used to freeze the TV on the
  // broken game until somebody found Q on its keyboard, and a game that broke while it started could not be left at all.
  function failed(e, where) {
    const g = def, rec = { t: Date.now(), game: g ? g.id : '', where, msg: String((e && e.message) || e).slice(0, 200), at: String((e && e.stack) || '').split('\n').slice(1, 3).map(l => l.trim()).join(' | ').slice(0, 300) };
    fails++; if (++failsAll === 1) console.error(`[ae] ${rec.game || 'a game'} threw (${where})`, e); if (threw.length < 50) threw.push(rec);
    if (fails < 3 && failsAll < 20 && where !== 'start' && where !== 'end') return;
    console.error(`[ae] ${rec.game} broke (${where}) and was stopped`, e);
    halt(rec, `<b>${esc(g ? g.title : 'That game')}</b> broke, so it was stopped. Nobody drinks for that one.`);
  }
  // A game still going far past its time (capOf in kinds.js: four times its minutes, fifteen at least) is stopped the same
  // way: one that never ends would hold the night on the TV until somebody found Q (the soak test once caught GETAWAY VAN
  // still going after 25 minutes). Only the time the game was handed counts, so the picture being away adds nothing.
  function overtime() {
    const g = def, rec = { t: Date.now(), game: g ? g.id : '', where: 'time', msg: `still going after ${(ran / 60).toFixed(1)} minutes`, at: '' };
    console.error(`[ae] ${rec.game} ran far past its time and was stopped`);
    halt(rec, `<b>${esc(g ? g.title : 'That game')}</b> ran far too long, so it was stopped. Nobody drinks for that one.`);
  }
  function halt(rec, line) { // (a game stopped for good: noted, put away, and the night goes on)
    broke.push(rec);
    try { localStorage.setItem(BROKE, JSON.stringify([...JSON.parse(localStorage.getItem(BROKE) || '[]'), rec].slice(-10))); } catch (x) { }
    if (game) closeGame(); else { hud.innerHTML = ''; hud.className = ''; canvas.style.filter = ''; renderer.setClearColor(0x000000, 1); }
    sfx('buzz', 0.6);
    if (gaunt) { gaunt.i++; set('menu'); gauntNext(); } else goMenu();
    toast(line);
  }
  // Q twice on the TV: a game that will not end (or that nobody likes) stops here. No drinks card; a gauntlet moves on to its next game.
  function stopGame() {
    if (state !== 'game' || !game) return; closeGame(); sfx('back', 0.6);
    if (gaunt) { gaunt.i++; set('menu'); gauntNext(); } else goMenu();
    toast('Game stopped');
  }
  // name tags, speech bubbles and painted labels are fresh canvases every game and few games free them: free what is left in the scene.
  // Same for the lights' shadow maps (a 2048 map is two big textures on the graphics card, every game played)
  function freeDrawn(sc) {
    if (!sc) return;
    try {
      sc.traverse(o => {
        if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
        const ms = !o.material ? [] : Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { let drawn = false; for (const k of ['map', 'alphaMap', 'emissiveMap']) if (m[k] && m[k].isCanvasTexture) { m[k].dispose(); drawn = true; } if (drawn && o.isSprite) m.dispose(); }
      });
    } catch (e) { console.warn(e); }
  }
  function goDrinks(results, line, crown = false) {
    set('drinks'); want.x = 0; want.y = 0.19; want.z = 10.4; want.ty = 1.25; music(MUSIC('drinks'), 0.45); // y: low enough that the tallest heads keep their sips under the headline
    card = { rows: openCard(results, seats.list.map(s => s.uid)), phase: 'give', t: TEST ? 9 : 18, line, applied: false, crown };
    for (const r of results) { const row = card.rows.find(x => x.id === r.id); if (row && r.win) row.win = true; }
    $('ae-dh').innerHTML = crown === 'random' ? 'Random <em>champion</em>' : crown ? 'Gauntlet <em>champion</em>' : drinksOn ? 'Bottoms <em>up</em>' : 'The <em>damage</em>'; $('ae-dline').textContent = line; gboard();
    if (!drinksOn || seats.list.length < 2 || !givers()) tally(); else { giveScreens(); sfx('ding', 0.7); }
  }
  // who the card still waits for: somebody with sips left to hand out whose phone is there to do it. A phone that is asleep
  // hands out nothing, and the card used to sit out its whole clock for it. (What it had left still goes round at random.)
  function givers() { return card.rows.some(r => { if (r.left <= 0) return false; const s = seats.byUid(r.id); return !!s && s.on && !s.late; }); }
  function giveScreens() {
    for (const s of seats.list) {
      if (s.late) continue; const r = card.rows.find(r => r.id === s.uid);
      if (r && r.left > 0) seats.screen(s, { kind: 'pick', title: `Hand out ${r.left} sip${r.left === 1 ? '' : 's'}`, body: 'One tap, one sip. Be cruel.', keep: true, options: seats.list.filter(o => o !== s).map(o => ({ id: 'to:' + o.uid, label: o.name, color: seats.color(o) })) });
      else seats.screen(s, { kind: 'wait', title: r && r.take + r.got > 0 ? `Drink ${r.take + r.got}` : 'Safe… so far', body: 'Sips are still being handed out.' });
    }
    $('ae-dfoot').innerHTML = `Handing out sips… <b>${Math.ceil(card.t)}</b>`;
  }
  function tally() {
    finish(card.rows); card.phase = 'tally'; card.t = gaunt && gaunt.random ? (TEST ? 5 : 14) : 45; rdy = new Set(); rdyAll = false; // a random run does not wait for NEXT: time to drink, to vote, and on
    if (!card.applied) { card.applied = true; for (const r of card.rows) { const s = seats.byUid(r.id); if (!s) continue; if (drinksOn) { s.sips += r.take + r.got; s.given += r.give; } if (r.win && !card.crown) s.wins++; } }
    picker = whoPicks(); gboard(); tallyScreens(true); sfx('ding');
  }
  function tallyScreens(buzz) {
    for (const s of seats.list) tallyScreen(s, buzz);
    $('ae-dfoot').innerHTML = (gaunt && gaunt.random ? (allOut() ? `${voteLine().replace(/ <small>.*/, '')} · the crown in <b>${Math.max(0, Math.ceil(card.t))}</b>` : `Next game in <b>${Math.max(0, Math.ceil(card.t))}</b> · ${voteLine()}`) : picker ? `<b>${esc(picker.name)}</b>: ${picker.kb ? 'press 1 (NEXT)' : 'press NEXT on your phone'}` : '') + '<div class="ae-rdy"></div>';
    readyCheck();
  }
  // The picker has NEXT (and, after a plain game, SAME AGAIN: straight to that game's card, a short one), everyone else
  // DONE: once they all are, on to the next. In a random run every phone has the vote.
  function tallyScreen(s, buzz) {
    if (s.late) return; const r = card.rows.find(r => r.id === s.uid) || { take: 0, got: 0, give: 0 }, n = r.take + r.got, ok = rdy.has(s.uid), mine = s === picker;
    const title = !drinksOn ? (r.win ? 'You won that one' : 'Not your game') : n > 0 ? `Drink ${n}` : 'Dry. Lucky you';
    const rnd = !!gaunt && !!gaunt.random, nx = gaunt && GAMES.find(g => g.id === gaunt.ids[gaunt.i + 1]), next = !gaunt ? 'NEXT GAME' : rnd ? 'NEXT GAME NOW' : nx ? `NEXT: ${nx.title}` : 'THE CROWN';
    const drank = drinksOn && n > 0, done = [{ id: '_ready', label: ok ? (drank ? 'DRANK IT ✓' : 'DONE ✓') : drank ? 'DRANK IT' : 'READY FOR MORE', sub: ok ? 'waiting for the others' : 'on we go once everyone is' }];
    if (rnd) seats.screen(s, { kind: 'pick', title, body: r.note || '', options: [...(mine ? [{ id: 'next', label: next }] : done), voteOpt(s)], sub: 'The next game comes by itself.', keep: true, sel: ok ? '_ready' : '' });
    else seats.screen(s, mine ? { kind: 'pick', title, body: r.note || '', options: [{ id: 'next', label: next }, ...(sameAgain() ? [{ id: '_again', label: 'SAME AGAIN', sub: def.title }] : []), ...(gaunt ? [{ id: '_gend', label: 'END THE GAUNTLET', sub: 'crown whoever leads' }] : [])], keep: true }
      : { kind: 'pick', title, body: r.note || '', options: done, sub: picker ? `${picker.name} picks the next game.` : '', keep: true, sel: ok ? '_ready' : '' });
    if (buzz && n > 0 && drinksOn) seats.vibrate(s, 200);
  }
  const sameAgain = () => !gaunt && !!card && !card.crown && !!def && GAMES.some(g => g.id === def.id); // SAME AGAIN: after a game picked off the menu

  // ----- what the phones say -----
  seats.on('join', s => {
    if (state === 'boot') return; // its phone found the room while the splash was still up: start() seats everyone
    body(s); sfx('ding', 0.5);
    if (state === 'lobby') { lobbyScreen(s, true); for (const o of seats.list) if (o !== s && o.ready) lobbyScreen(o); who(); }
    else { s.late = true; s.ready = false; seats.status(s, { name: s.name, color: seats.color(s) }); lateScreen(s); toast(`<b>${esc(s.name)}</b> joined · plays ${state === 'game' ? 'from the next game' : 'next'}`); if (state === 'menu') menuScreens(); }
  });
  // a late joiner (came in after the night started) builds a body while the others play, then waits for the next game
  const dressing = s => s.late && !s.ready;
  function lateScreen(s) {
    const now = state === 'game' && def ? `${def.title} is on right now.` : 'A game is about to start.';
    if (!s.ready) seats.screen(s, { kind: 'form', title: 'Build your body', name: true, rows: NAMEROWS, colors: COLORS, draw: 'DRAW YOUR FACE', drawHead: FACE_HEAD, random: 'SURPRISE ME', submit: 'READY', submitted: 'READY!', values: { name: s.name, ...s.spec }, sub: `${now} Build your body, you play from the next game.` });
    else seats.screen(s, { kind: 'pick', title: `You're in, ${s.name}`, body: `${now} You play from the next game.`, options: [{ id: '_edit', label: 'CHANGE MY BODY' }], keep: true });
  }
  const toastEl = document.createElement('div'); toastEl.id = 'ae-toast'; document.body.appendChild(toastEl); let toastT = 0;
  function toast(html) { toastEl.innerHTML = html; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 4500); }
  seats.on('back', (s, wasOn) => { // wasOn: the same phone came in on a new page before the old one was missed
    if (state === 'boot') return; if (state !== 'lobby' && !wasOn) toast(`<b>${esc(s.name)}</b> is back`); if (state === 'lobby') { lobbyScreen(s, true); for (const o of seats.list) if (o !== s && o.ready) lobbyScreen(o); who(); } else if (s.late) lateScreen(s); else if (state === 'menu') { if (!picker || !picker.on || picker.late || !seats.list.includes(picker)) picker = whoPicks(); menuScreens(); } // (every phone asleep at once left the menu with no picker: nobody got one back when they woke, and the menu has no clock)
    else if (voting()) counted(); // one more to ask
    readyCheck();
  });
  // the picker's phone slept or died: hand the pick to someone still here, so the night never stalls
  seats.on('gone', s => {
    if (state === 'lobby') { for (const o of seats.list) if (o !== s && o.ready) lobbyScreen(o); who(); return; } // (START goes to the next captain's phone with the TV's words, not 20 seconds later)
    toast(`<b>${esc(s.name)}</b>'s phone dropped · it joins again by itself`);
    if (s === picker && (state === 'menu' || state === 'story' || (state === 'drinks' && card && card.phase === 'tally'))) {
      picker = whoPicks();
      if (state === 'menu') menuScreens(); else if (state === 'story') storyScreens(); else tallyScreens();
    } else if (state === 'drinks' && card && card.phase === 'give' && !givers()) tally(); // the card was waiting for this phone alone
    if (voting()) counted(); // a random run does not wait for the vote of a phone that is asleep
    readyCheck(); // ...and READY and DONE do not wait for it either
  });
  seats.on('removed', s => { if (pg) pg.leave(s); unseat(s); if (state === 'lobby') { for (const o of seats.list) if (o.ready) lobbyScreen(o); who(); } });
  seats.on('form', (s, v, done) => {
    if (state !== 'lobby') { if (s.late) { seats.setBody(s, v); s.ready = done; seats.status(s, { name: s.name, color: seats.color(s) }); if (done) { lateScreen(s); sfx('ding', 0.5); } } return; }
    const was = s.ready; seats.setBody(s, v); s.ready = done;
    seats.status(s, { name: s.name, color: seats.color(s) });
    if (done) { lobbyScreen(s); if (!was) sfx('ding', 0.7); } for (const o of seats.list) if (o !== s && o.ready) lobbyScreen(o); who();
  });
  seats.on('pick', (s, id) => {
    if (s.late && state !== 'lobby') { if (id === '_edit') { s.ready = false; lateScreen(s); } return; }
    if (id === '_stop') { if (voting() && s.on && !s.bot) { if (!gaunt.votes.delete(s.uid)) gaunt.votes.add(s.uid); sfx('click', 0.6); counted(); } return; }
    if (id === '_ready' && brief) { if (brief.say.has(s) && s.on && !rdy.has(s.uid)) { rdy.add(s.uid); sfx('click', 0.5); briefScreen(s); briefCheck(); } return; }
    if (brief) return; // (a tap for the game that was still on its way)
    if (id === '_ready') { if ((state === 'story' || tallying()) && s !== picker && s.on && !s.bot && !rdy.has(s.uid)) { rdy.add(s.uid); sfx('click', 0.5); if (state === 'story') storyScreen(s); else tallyScreen(s); readyCheck(); } return; } // (only this phone's screen changes: a new screen for everyone would drop the taps on their way in)
    if (state === 'lobby') { if (id === '_edit') { s.ready = false; lobbyScreen(s, true); who(); } else if (id === 'start' && s === seats.captain && s.ready) goMenu(); }
    else if (state === 'menu' && s === picker) {
      if (id === '_drinks') { drinksOn = !drinksOn; menuScreens(); } else if (id === '_lobby') goLobby();
      else if (id === '_random') startRandom();
      else if (id === '_gall') startGauntlet(shuffle(pool()));
      else if (id === '_gbuild') { build = []; if (hiding) { hiding = false; paintWall(); } sfx('click', 0.6); menuScreens(); }
      else if (id === '_gback') { build = null; menuScreens(); }
      else if (id === '_grand' && build) { build.push(...shuffle(pool().filter(x => !build.includes(x))).slice(0, 5)); sfx('click', 0.6); menuScreens(); }
      else if (id === '_quick' && !build && !hiding) { quick = !quick; keep.set('ae-quick', quick); sfx('click', 0.6); paintWall(); menuScreens(); }
      else if (id === '_len' && !build && !hiding) { length = LENGTHS[(LENGTHS.indexOf(length) + 1) % LENGTHS.length]; keep.set('ae-len', length); sfx('click', 0.6); paintWall(); menuScreens(); }
      else if (id === '_hide' && !build) { hiding = true; sfx('click', 0.6); paintWall(); menuScreens(); }
      else if (id === '_hdone' && hiding) { hiding = false; sfx('click', 0.6); paintWall(); menuScreens(); }
      else if (id === '_hnone' && hiding) { hidden.clear(); keep.set('ae-hidden', []); paintWall(); menuScreens(); }
      else if (id.startsWith('hd:') && hiding) hideTap(id.slice(3));
      else if (hiding) { } // (a game tapped on a list from before the hide page)
      else if (id === '_ggo' && build && build.length >= 2) startGauntlet(build);
      else if (id.startsWith('gb:') && build) { const g = id.slice(3), k = build.indexOf(g); if (k >= 0) build.splice(k, 1); else if (GAMES.some(x => x.id === g)) build.push(g); sfx('click', 0.5); menuScreens(); }
      else if (id.startsWith('_') || id.startsWith('gb:') || id.startsWith('hd:')) { }
      else { const g = GAMES.find(g => g.id === id); if (g) { const c = cardEls.find(c => c.dataset.g === id); if (c) c.classList.add('hot'); sfx('click', 0.7); loadGame(g).then(d => { if (state === 'menu') goStory(d); }).catch(e => { console.warn('game', id, e); if (c) c.classList.remove('hot'); if (state === 'menu') toast(`<b>${esc(g.title)}</b> would not load. Is this screen still online? Pick it again, or another.`); }); } }
    } else if (state === 'story' && s === picker) { if (id === 'go') startGame(def); else if (id === '_back' && !(gaunt && gaunt.random && gaunt.played)) goMenu(); else if (id === '_skip' && gaunt) { gaunt.i++; gauntNext(); } else if (id === '_gend' && gaunt) gauntEnd(); }
    else if (state === 'game' && game && game.onPick) { try { game.onPick(s, id); } catch (e) { failed(e, 'pick'); } }
    else if (state === 'drinks' && card) {
      if (card.phase === 'give' && id.startsWith('to:')) { if (give(card.rows, s.uid, id.slice(3))) { sfx('click', 0.8); giveScreens(); if (!givers()) tally(); } }
      else if (card.phase === 'tally' && id === 'next' && s === picker) advance();
      else if (card.phase === 'tally' && id === '_gend' && s === picker && gaunt) gauntEnd();
      else if (card.phase === 'tally' && id === '_again' && s === picker && sameAgain()) { if (card.left) return; card.left = true; sfx('ding', 0.7); goStory(def); }
    }
  });
  net.on('roster', showRoom);
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => $('ae-quiet').classList.add('hide'), { once: true }); // a browser plays no sound until its own page is touched
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.repeat) return;
    if (e.code === 'Enter' && !asking && (brief || state === 'story')) { if (brief) brief.t = 0; else startGame(def); }
    else if (e.code === 'KeyF') { fullScreen(!document.fullscreenElement); }
    else if (state === 'lobby' && e.code === 'KeyK') seats.addKeyboard();
    else if (state === 'lobby' && e.code === 'KeyB') seats.addBot();
    else if (state === 'lobby' && e.code === 'KeyN') { const b = [...seats.list].reverse().find(s => s.bot); if (b) seats.remove(b); }
    else if (e.code === 'KeyG') { const order = ['auto', 'low', 'med', 'high'], pick = order[(order.indexOf(quality.pick) + 1) % order.length]; quality.set(pick); gfx(); toast(`Graphics: <b>${GFX[pick]}</b>`); }
    else if (e.code === 'KeyL') passLink(false);
    else if (e.code === 'Escape') { const now = performance.now(); if (now - autoAsk < 700) return; leaving(!asking); } // (autoAsk: this same press already closed full screen and opened the card)
    else if (asking && /^Arrow|^Key[ADWS]$/.test(e.code)) { const b = [...exitEl.querySelectorAll('button')], i = b.indexOf(document.activeElement), d = /Right|Down|KeyD|KeyS/.test(e.code) ? 1 : -1; b[(i + d + b.length) % b.length].focus(); e.preventDefault(); }
    else if (state === 'game' && e.code === 'KeyQ') { const now = performance.now(); if (now - quitAt < 3000) { quitAt = 0; stopGame(); } else { quitAt = now; toast('Press <b>Q</b> again to stop this game'); } }
    else if (gaunt && gaunt.random && (state === 'story' || state === 'drinks') && e.code === 'KeyQ') { const now = performance.now(); if (now - quitAt < 3000) { quitAt = 0; if (state === 'drinks' && card && card.phase === 'give') tally(); gaunt = null; goMenu(); toast('<b>RANDOM</b> stopped'); } else { quitAt = now; toast('Press <b>Q</b> again to stop RANDOM'); } }
  });
  // ----- Esc on the host computer: the way out of a game, and out of anything after it -----
  // The night stands still and a card asks: go on, skip this game (in a gauntlet or a random run), or exit to the menu. Esc
  // again goes on. In the menu it asks about the line-up. On the line-up there is nothing to leave.
  const exitEl = document.createElement('div'); exitEl.id = 'ae-exit'; document.body.appendChild(exitEl);
  let asking = false, autoAsk = -1e9, repaint = false;
  function leaving(on) {
    on = !!on && ['game', 'story', 'drinks', 'menu'].includes(state) && (state !== 'game' || !!game); if (on === asking) return; asking = on;
    exitEl.classList.toggle('on', on); document.body.classList.toggle('asking', on); tellHold();
    if (!on) { if (document.activeElement && exitEl.contains(document.activeElement)) document.activeElement.blur(); return; }
    const run = !!gaunt && state !== 'menu', what = gaunt && gaunt.random ? 'RANDOM' : 'the gauntlet', name = def && state !== 'menu' ? def.title : '';
    exitEl.innerHTML = `<div class="box"><h2>${state === 'game' ? 'Paused' : state === 'menu' ? 'Back to the line-up?' : 'Leave?'}</h2>
      <p>${state === 'game' ? `<b>${esc(name)}</b> waits. Leave now and nobody drinks for it.` : state === 'menu' ? 'Everyone keeps their body and their sips.' : 'The menu is one tap away.'}</p>
      <div class="row"><button data-x="stay">${state === 'game' ? 'KEEP PLAYING' : 'STAY'}</button>${run && state !== 'drinks' ? '<button data-x="skip">SKIP THIS GAME</button>' : ''}<button class="out" data-x="out">${state === 'menu' ? 'LINE-UP' : 'EXIT TO MENU'}</button></div>
      <small>${run ? `Exit also ends ${what}. ` : ''}<kbd>Esc</kbd> ${state === 'game' ? 'keeps playing' : 'stays here'} · <kbd>◀</kbd><kbd>▶</kbd> then <kbd>Enter</kbd> picks</small></div>`;
    exitEl.querySelector('[data-x=out]').focus(); sfx('back', 0.5);
  }
  exitEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !asking) return; const x = b.dataset.x, was = state; leaving(false); if (x === 'stay') return;
    if (was === 'menu') { goLobby(); return; }
    if (x === 'skip' && gaunt) { if (was === 'game') stopGame(); else { gaunt.i++; gauntNext(); } return; }
    if (was === 'drinks' && card && card.phase === 'give') tally(); // (the game was played to its end: leaving while its sips were still being handed out threw its wins and sips away)
    if (was === 'game' && game) closeGame(); sfx('back', 0.6); gaunt = null; goMenu();
  });
  // In full screen the browser keeps Esc for itself. Chrome and Edge hand it over when asked (a long press still leaves
  // full screen); in the others one press leaves full screen, and that opens the card too.
  let fsMine = false;
  function fullScreen(on) {
    fsMine = true; setTimeout(() => { fsMine = false; }, 1500);
    try {
      if (!on) { document.exitFullscreen(); return; }
      const p = document.documentElement.requestFullscreen(); if (p && p.then) p.then(() => { try { const k = navigator.keyboard && navigator.keyboard.lock && navigator.keyboard.lock(['Escape']); if (k && k.catch) k.catch(() => { }); } catch (x) { } }, () => { });
    } catch (x) { }
  }
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement || fsMine || asking || state === 'menu') return; leaving(true); if (asking) autoAsk = performance.now(); });
  // The join link, for friends who cannot scan the code off this screen: they watch it over a screen share, or the code
  // is too small in their window. L copies it for the chat of the call; a tap on the card opens the share sheet on a
  // tablet or a phone (a Mac or a PC copies it too).
  async function passLink(tap) {
    if (!net.code || !net.online || !shownCode) { toast('The room is not open yet'); return; }
    const url = net.padLink(), show = () => toast(`Join link: <b>${esc(url.replace(/^https?:\/\//, ''))}</b>`);
    if (tap && navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'AE', text: `Join us on AE: room ${net.code}`, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } // (AbortError: the sheet was closed)
    try { await navigator.clipboard.writeText(url); toast('Join link <b>copied</b> · paste it in the chat'); } catch (e) { show(); } // no clipboard here (an old browser, a page that is not secure): show it, to type or select
  }
  $('ae-join').addEventListener('click', () => passLink(true));
  net.on('broker', () => { if (state !== 'boot') roomNews(); });

  // ----- the night outlives a reload of the TV's page: who is in, their bodies and their sips are kept for this tab,
  // and so is the room's code (kit/net.js). The phones find the room again by themselves and sit back down.
  const NIGHT = 'ae-night', NIGHT_MS = 3 * 3600e3; let nightJ = '', nightT = 0, nightAt = 0;
  function held(s) { return !s.on && performance.now() < (s.hold || 0); } // a kept seat still waiting for its phone
  function saveNight(now) {
    if (now - nightT < 1000 || !net.code) return; nightT = now;
    const night = { code: net.code, drinks: drinksOn, played: [...played], seats: seats.list.map(s => ({ uid: s.uid, name: s.name, spec: s.spec, sips: s.sips, given: s.given, wins: s.wins, ready: s.ready ? 1 : 0, ...(s.kb ? { kb: 1 } : s.bot ? { bot: 1 } : {}) })) };
    const j = JSON.stringify(night); if (j === nightJ && now - nightAt < 30000) return; nightJ = j; nightAt = now;
    try { sessionStorage.setItem(NIGHT, JSON.stringify({ t: Date.now(), ...night })); } catch (e) { }
  }
  function loadNight() {
    let n = null; try { n = JSON.parse(sessionStorage.getItem(NIGHT) || 'null'); } catch (e) { }
    if (!n || !n.code || n.code !== net.code || !(Date.now() - n.t < NIGHT_MS) || !Array.isArray(n.seats)) return;
    if (QS.get('drinks') !== 'off') drinksOn = n.drinks !== false;
    if (Array.isArray(n.played)) for (const p of n.played) if (Array.isArray(p) && GAMES.some(g => g.id === p[0])) played.set(p[0], Math.max(1, Math.min(99, p[1] | 0))); // (the games played tonight: their cards stay short)
    seats.restore(n.seats.filter(r => r && !(r.bot && QS.has('bots')) && !(r.kb && QS.has('kb'))), +(QS.get('hold') || 90000));
  }
  loadNight();

  // The picture can stop while the phones go on: this window is minimised or covered (the call or the chat on top of
  // it), its tab is in the background, the lid is half shut. Nobody can see the game then, also not over a screen share,
  // so a game that is running waits, and every phone says why. (It used to play on blind.) Menus and the drinks card
  // are worked from the phones and carry on. main.js says when: setDark().
  let dark = false, darkAt = 0, darks = 0; // (darks: how often it went dark, for the tests: a night whose window is never covered must show none)
  const HELD = 'The big screen is not showing, so the game waits. Bring the AE window back to the front.';
  function setDark(on) { // called over and over while it lasts: the night can move on in the dark (a game picked from a phone starts, and waits)
    on = !!on;
    if (on !== dark) { dark = on; if (on) { darkAt = performance.now(); darks++; } else if (state === 'game' && performance.now() - darkAt > 1500) toast('Paused while this window was hidden'); }
    tellHold();
  }
  function tellHold() { couch.hold(state !== 'game' || !game ? '' : dark ? HELD : asking ? 'Somebody pressed Esc on the big screen. The game waits.' : ''); }
  function frame(dt, draw = true) {
    t += dt; seats.update(dt); saveNight(performance.now());
    if (state === 'game' && game) {
      if (dark) return;
      if (brief && !asking && !brief.wait) { brief.t -= dt; const i = $('ae-brief').querySelector('.bar i'); i.style.transform = `scaleX(${Math.max(0, brief.t / brief.t0)})`; if (brief.t > 0) { if (repaint && draw) { repaint = false; try { renderer.render(game.scene, game.camera); } catch (e) { failed(e, 'frame'); } } return; } endBrief(); }
      if (brief && brief.wait) brief.wait--; // (one more step, so the picture behind the card is the new scene's)
      if (asking) { if (!repaint || !draw) return; dt = 1e-4; } // Esc: the last picture stands (drawn once more after the window changed size, which wipes it)
      let done = false;
      try { game.update(dt, draw); if ((onePassT -= dt) <= 0) { onePassT = 1; for (const sc of [game.scene, game.world]) if (sc && sc.isObject3D) onePass(sc); } if (draw) { declutter(dt); renderer.render(game.scene, game.camera); repaint = false; } done = !!game.done; fails = 0; } catch (e) { failed(e, 'frame'); return; }
      if (done) endGame();
      else if ((ran += dt) > (G.cap > 0 ? G.cap : limit)) overtime();
      return;
    }
    if (state === 'lobby') {
      const now = performance.now(); for (const s of [...seats.list]) if (!s.on && now - s.goneAt > 20000 && now > (s.hold || 0)) seats.remove(s);
      if (pg) pg.update(dt, t, s => seats.ctl(s));
      if (auto.need && !auto.done && seats.list.filter(s => s.ready).length >= auto.need) { auto.done = true; const g = GAMES.find(g => g.id === auto.game); for (const s of seats.list) s.ready = true; picker = seats.captain; if (g) loadGame(g).then(d => { if (state === 'lobby') startGame(d); }); else goMenu(); return; }
    } else if (asking) { } // (no card counts down behind the question)
    else if (state === 'menu') spotlight(dt);
    else if (state === 'story') {
      if (!stay || rdyAll) storyT -= dt; $('ae-bar').style.transform = `scaleX(${Math.max(0, storyT / storyT0)})`; if (storyT <= 0) { startGame(def); return; }
    } else if (state === 'drinks' && card) {
      if (!stay || rdyAll) card.t -= dt;
      if (card.phase === 'give' || (gaunt && gaunt.random)) { const el = $('ae-dfoot').querySelector('b'); if (el) el.textContent = Math.max(0, Math.ceil(card.t)); }
      if (card.phase === 'give') { if (card.t <= 0) tally(); }
      else if (card.t <= 0) advance();
    }
    if (draw) stageFrame(dt);
  }
  function resize(w, h) { W = w; H = h; repaint = true; cam.aspect = w / h; cam.updateProjectionMatrix(); if (state === 'story') fitStory(); if (game) try { if (game.camera.isPerspectiveCamera) { game.camera.aspect = w / h; game.camera.updateProjectionMatrix(); } game.resize && game.resize(w, h); } catch (e) { failed(e, 'resize'); } }
  function onQuality(level, L) { repaint = true; /* (a new picture size clears the canvas: under the Esc card or a brief nothing drew it again) */ key.castShadow = L.sh; key.shadow.mapSize.set(L.map, L.map); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } if (game && game.onQuality) try { game.onQuality(level, L); } catch (e) { failed(e, 'quality'); } if (game) shadowsFor(L.sh); }
  // The renderer stops drawing shadow maps at Low, but a light that still casts keeps every material looking at the last
  // map drawn: the shadows lay where they were while everybody walked away. Sixteen games had no answer of their own.
  function shadowsFor(on) {
    for (const sc of [game.scene, game.world]) if (sc && sc.isObject3D) try {
      sc.traverse(o => {
        if (!o.isLight || !o.shadow) return;
        if (!on && o.castShadow) { o.castShadow = false; o.userData.aeSh = 1; if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } }
        else if (on && o.userData.aeSh) { o.castShadow = true; o.userData.aeSh = 0; }
      });
    } catch (e) { console.warn(e); }
  }
  function start() {
    roomNews(); goLobby();
    for (let i = 0; i < +(QS.get('bots') || 0); i++) seats.addBot();
    if (QS.has('kb')) seats.addKeyboard();
    // fetch the games in the background once the line-up is up, so picks are instant: one at a time, so the TV never parses twenty games in one frame
    const queue = CATALOG.slice(), next = () => { const g = queue.shift(); if (g) loadGame(g).catch(() => { }).finally(() => setTimeout(next, 350)); };
    setTimeout(next, 6000);
  }
  const G = {
    start, frame, resize, onQuality, setDark, get dark() { return dark; }, get darks() { return darks; }, passLink, running: true, seats, GAMES,
    get state() { return state; }, get asking() { return asking; }, get brief() { return brief && { t: brief.t, ready: rdy.size }; }, set briefs(v) { briefs = !!v; }, get pg() { return pg; }, get game() { return game; }, get card() { return card; }, get picker() { return picker; }, get drinksOn() { return drinksOn; }, get gaunt() { return gaunt; }, get build() { return build; }, gauntlet: ids => startGauntlet(ids || shuffle(GAMES.map(g => g.id))),
    parts: { heads: HEADS.length, arms: ARMS.length, legs: LEGS.length, face: FACE_HEAD }, // (for the tests)
    kinds: KINDS, kindOf: KIND, get shown() { return shown().map(g => g.id); }, get pool() { return pool(); }, get quick() { return quick; }, get length() { return length; }, get hidden() { return [...hidden]; },
    mins: id => minsOf(id, length), optOf: (id, k, d) => ctxFor(GAMES.find(g => g.id === id), seats.list.slice()).opt(k, d), hideTap: id => hideTap(id), // (the menu's settings, for the tests)
    random: ids => startRandom(ids), get votes() { return votes(); }, get broke() { return broke; }, get threw() { return threw; }, set stay(v) { stay = !!v; }, cap: 0, get limit() { return game ? (G.cap > 0 ? G.cap : limit) : 0; }, load: id => loadGame(GAMES.find(g => g.id === id)), played: id => played.get(id) || 0, // (cap: a game's time in seconds and limit the running game's, for the tests; threw: every error a game threw, broke: the games that were stopped for it; load, stay, played: for the tests)
    go(id) { const g = GAMES.find(g => g.id === id); if (g) loadGame(g).then(d => { for (const s of seats.list) s.ready = true; picker = picker || seats.captain; startGame(d); }); }, menu: goMenu, lobby: goLobby,
    story(id) { const g = GAMES.find(g => g.id === id); if (g) loadGame(g).then(d => { for (const s of seats.list) s.ready = true; picker = picker || seats.captain; goStory(d); }); }, // (for the tests: a game's story card)
  };
  return G;
}
