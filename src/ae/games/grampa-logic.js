// ---------- INSIDE GRAMPA: the rules that need no browser ----------
// The script (scenes in order), who flies the pill in each scene, the beat judge for the heart, how old grampa gets to be,
// and the drinks. grampa.js is the film set; grampa-art.js draws everything.
import { shuffle } from '../rng.js';

// len: about how long a scene runs, in seconds, at grlen=1 (the flying scenes end when the pill gets there)
export const SCENES = [
  { id: 'shrink', no: 1, name: 'THE SHRINK', obj: 'Tap SHRINK ME', tag: "Grampa's 90th birthday", len: 16 },
  { id: 'throat', no: 2, name: 'THE GULP', obj: 'Fly down his throat', tag: 'Mouth, then throat', len: 38 },
  { id: 'stomach', no: 3, name: 'THE STOMACH', obj: 'Fly to the far wall and drill', tag: 'Forty years of meatloaf', len: 46 },
  { id: 'blood', no: 4, name: 'THE BLOODSTREAM', obj: 'Follow the sign to the heart', tag: 'The immune system is not a fan', len: 44 },
  { id: 'clog', no: 5, name: 'THE CLOG', obj: 'Shoot the glowing spots', tag: 'Sixty years of breakfast', len: 36 },
  { id: 'heart', no: 6, name: 'THE HEART', obj: 'Shoot the peanut, then tap the beat', tag: 'The big one', len: 56 },
  { id: 'exit', no: 7, name: 'THE WAY OUT', obj: 'Fly out through his nose', tag: 'Through the nose', len: 40 },
  { id: 'end', no: 8, name: 'HAPPY BIRTHDAY', obj: '', tag: '', len: 14 },
];
export const sceneIndex = id => SCENES.findIndex(s => s.id === id);
export const INSIDE = ['throat', 'stomach', 'blood', 'clog', 'heart', 'exit'];

// who flies the pill in each inside scene: everybody gets a go before anyone flies twice, and nobody flies two in a row
export function pilots(n, rnd = Math.random) {
  const out = []; let bag = [];
  for (let i = 0; i < INSIDE.length; i++) {
    if (!bag.length) { bag = shuffle([...Array(Math.max(1, n)).keys()], rnd); if (n > 1 && bag[0] === out[out.length - 1]) bag.push(bag.shift()); }
    out.push(bag.shift());
  }
  return out;
}

// ----- the heart: everybody taps BEAT on the beat. A phone's tap reaches the TV a little late, so the judge allows for it -----
export const WIN = { perfect: 0.1, good: 0.22 };
export function judge(t, beats, lag = 0.05) {
  let i = -1, dt = 99;
  for (let k = 0; k < beats.length; k++) { const d = t - lag - beats[k]; if (Math.abs(d) < Math.abs(dt)) { dt = d; i = k; } }
  const a = Math.abs(dt);
  return { i, dt, k: a <= WIN.perfect ? 'perfect' : a <= WIN.good ? 'good' : 'miss' };
}
// how far one beat fills the rhythm meter: the whole crew on the beat fills it in eight beats; half the crew in sixteen
export function beatGain(good, perfect, n) { return Math.min(0.16, 0.125 * (good + 0.25 * perfect) / Math.max(1, n)); }
// the gaps between beats: a sick heart skips about, one in time keeps time, and it speeds up as the finale goes on (prog 0..1)
export function beatGap(meter, rnd = Math.random, prog = 0) { return 0.9 - 0.25 * Math.min(1, Math.max(0, prog)) + (1 - meter) * (rnd() - 0.5) * 0.5; }
// how many beats the finale lasts: about half a minute at full length
export const beatCount = len => Math.max(8, Math.round(34 * len));

// what every phone reads as a scene starts: the pilot's job and controls, then a gunner's (in the heart they do the same)
export const BRIEF = {
  throat: { pilot: 'Fly down his throat. Dodge the food.\n\nStick: steer\nBOOST: go faster\nHOLD ON: hold it when he coughs', gun: 'Shoot the food before it hits you.\n\nStick: aim\nFIRE: hold it\nHOLD ON: hold it when he coughs' },
  stomach: { pilot: 'Stay above the acid.\n\nStick: steer\nBOOST: go faster\nDRILL: at the wall, hold it and stay on the X', gun: 'Shoot the acid bubbles.\n\nStick: aim\nFIRE: hold it\nDRILL: at the wall, hold it and aim at the X' },
  blood: { pilot: 'Follow the HEART sign, left or right.\n\nStick: steer\nBOOST: go faster. It also shakes off white cells', gun: 'Shoot germs and white cells before they hit you.\n\nStick: aim\nFIRE: hold it' },
  clog: { pilot: 'Break the wall. Shoot the glowing spots.\n\nStick: fly and aim\nFIRE: hold it\nRAM: tap it when the wall cracks', gun: 'Break the wall. Shoot the glowing spots.\n\nStick: aim\nFIRE: hold it' },
  heart: { pilot: 'Shoot the peanut when the heart opens.\n\nStick: fly and aim. Stay out of yellow rings\nFIRE: hold it', gun: 'Shoot the peanut when the heart opens.\n\nStick: aim\nFIRE: hold it' },
  exit: { pilot: 'Fly out fast. You are growing.\n\nStick: steer\nBOOST: go faster\nHOLD ON: hold it when he sneezes', gun: 'Shoot hairs and boogers out of the way.\n\nStick: aim\nFIRE: hold it\nHOLD ON: hold it when he sneezes' },
};

// ----- what is in the way: waves of things across the tube, each with room to fly through. -----
// guns: how many are shooting (a bigger crew gets more to shoot). Places are { a, r, dz }: the angle round the tube, how far
// from its middle, how far ahead of or behind the wave it is. `spin` turns the whole wave slowly as it comes.
export const RANGE = 15; // how far ahead of the pill the lasers reach: what is further off is a speck nobody could have seen
export function wave(k, guns, rnd = Math.random) {
  const kind = ['swarm', 'ring', 'side'][k % 3], n = 3 + Math.round(Math.min(6, guns) * 0.7), a0 = rnd() * Math.PI * 2, spots = [];
  for (let i = 0; i < n; i++) {
    if (kind === 'ring') spots.push({ a: a0 + i / n * Math.PI * 2, r: 1.45, dz: (rnd() - 0.5) * 0.6 });               // fly through the middle
    else if (kind === 'side') spots.push({ a: a0 + (i / (n - 1) - 0.5) * Math.PI * 0.95, r: i % 2 ? 0.75 : 1.6, dz: (rnd() - 0.5) }); // fly past on the other side
    else spots.push({ a: a0 + i * 2.4, r: 0.3 + rnd() * 1.3, dz: (i - (n - 1) / 2) * 1.5 });                          // weave
  }
  return { kind, spots, spin: kind === 'ring' ? (rnd() < 0.5 ? -0.5 : 0.5) : 0 };
}
// how tough a thing is: with a big crew one tap would do for everything
export const tough = (hp, guns) => hp + (guns >= 3 ? 1 : 0) + (guns >= 6 ? 1 : 0);
// where a wave starts so that the pill (at speed v from `from`) meets it at `meet` while it drifts along at `fall`
export const waveStart = (meet, v, fall, from = 2) => from + (meet - from) * Math.max(0.1, 1 - fall / v);

// ----- grampa: three flatlines and he is gone (unless the crew brings him back at the heart) -----
export const STRIKES = 3;
export function outcome(heart, deaths) {
  const lives = deaths < STRIKES;
  return { lives, age: lives ? 90 + Math.max(1, Math.round(heart / 8) - deaths * 2) : 90 };
}

// ----- the drinks -----
export const NOSTAT = { pts: 0, kills: 0, grabs: 0, beats: 0, perfect: 0, crash: 0, thrown: 0, burns: 0, wrong: 0, acid: 0, boog: 0, zaps: 0 };
// every screw-up is a sip, three at most. Everybody lasers grampa's insides a bit: only the one who did it the most drinks for it
export const BURNS = 20;
export function goofs(s, worst = false) {
  return Math.min(3, (s.crash || 0) + (s.thrown || 0) + (worst ? 1 : 0) + (s.wrong || 0) + Math.min(1, s.acid || 0) + Math.min(1, s.boog || 0));
}
// one short line under each player on the drinks card (15 characters at most)
export function credit(s, mvp, worst = false) {
  if (mvp) return `MVP · ${s.pts || 0} pts`.slice(0, 15);
  if ((s.crash || 0) >= 2) return `${s.crash} crashes`;
  if (s.wrong) return 'took the toe';
  if (s.thrown) return 'let go';
  if (worst) return 'lasered grampa';
  if (s.kills) return `${s.kills} zapped`;
  if (s.beats) return `${s.beats} beats`;
  return '';
}
// rows for the drinks card. Grampa lives: everyone wins and hands out 1, the MVP hands out 3. He dies: everyone drinks 2 more, for him
export function tally(stats, { lives }) {
  const best = Math.max(0, ...stats.map(s => s.pts || 0)), mvp = best > 0 ? stats.findIndex(s => (s.pts || 0) === best) : -1;
  const most = Math.max(BURNS, ...stats.map(s => s.burns || 0)), bad = stats.findIndex(s => (s.burns || 0) === most);
  return stats.map((s, i) => ({ id: s.id, take: goofs(s, i === bad) + (lives ? 0 : 2), give: i === mvp ? 3 : lives ? 1 : 0, win: !!lives, note: credit(s, i === mvp, i === bad) }));
}

// ----- what grampa says (he can hear you in there) and what the vet says on the radio -----
export const LINES = {
  shrink: ['OOF. My ticker.', 'Is it hot in here, or is it my heart?', 'Ninety years old and NOW it gives out?'],
  vet: ['This is the vet. I usually do dogs. Same idea.', 'Grampa needs a fixing. You need to be smaller.'],
  throat: ['Who put a pill in my prune juice?', 'This prune juice is crunchy.', 'Something is tickling my throat!'],
  uvula: 'WHO TOUCHED MY DANGLY BIT?',
  cough: 'HURK. HACK. *COUGH*',
  stomach: ['Ooh. Heartburn.', 'Was that the chili? It was the chili.', 'I hear voices in my stomach. More than usual.'],
  gurgle: 'HURRRGLE. Pardon me.',
  drill: 'OW! Who is DRILLING in there?',
  blood: ['My whole arm is fizzing.', 'Is the room spinning? Good. I thought it was me.', 'I feel like a soda can.'],
  toe: 'WHY IS MY BIG TOE TALKING?',
  clog: ['Sixty years of bacon and NOW it is a problem?', 'I regret nothing. Except the bacon.'],
  spike: 'WHOA. Everybody stop yelling. That was me.',
  heart: ['Do the thing. The beepy thing.', 'My heart is doing a polka.'],
  fixed: 'WHOO! I feel SIXTY!',
  exit: ['Something is growing in my nose. Again.', 'Ah... ah...'],
  sneeze: 'AH... AH... AHHH-CHOOOO!',
  ow: ['OW!', 'HEY!', 'WATCH IT!', 'OOF!', 'MY SPLEEN!', 'THAT WAS A KIDNEY!', 'YEOW!', 'QUIT IT!'],
  flat: 'Is that... a light? Should I walk toward it?',
  back: 'I saw Grandma! She says hi! She says you owe her money!',
  lives: ['Who wants cake? I want cake!', 'You are all in the will. Not really.', 'Somebody put on the polka.'],
  dead: ['...', 'Somebody find the will.'],
};
