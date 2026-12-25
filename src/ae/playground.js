// ---------- the lobby playground: once you hit READY you walk around the stage, pick things up, throw them and smack people ----------
// Runs on the TV only, on Rapier (kit/physics.js). Players are capsules on Rapier's character controller (they shove the props
// by walking into them); the props are real tumbling bodies. Nothing here counts for anything: it is for messing around
// while everyone else is still dressing.
//   const pg = await createPlayground({ stage, sfx, tone, vibrate })
//   pg.join(seat) / pg.leave(seat) / pg.has(seat) / pg.update(dt, t, seats, ctl) / pg.holding(seat) / pg.reset()
import * as THREE from 'three';
import { createPhysics } from '../kit/physics.js';
import { P, Gp, bake } from './chars.js';

const AREA = { left: -2.8, right: 2.6, back: -3.2, front: 2.5 }, MIDX = (AREA.left + AREA.right) / 2, HALFX = (AREA.right - AREA.left) / 2, SPEED = 4.2, PI = Math.PI;

export async function createPlayground({ stage, sfx = () => { }, tone = () => { }, vibrate = () => { }, onHold = () => { } }) {
  const ph = await createPhysics({ gravity: -20 }), R = ph.RAPIER;
  ph.staticBox({ size: [30, 1, 30], pos: [0, -0.5, 0] });
  for (const [sx, sz, x, z] of [[0.4, 10, AREA.left - 0.2, 0], [0.4, 10, AREA.right + 0.2, 0], [12, 0.4, MIDX, AREA.back - 0.2], [12, 0.4, MIDX, AREA.front + 0.2]]) ph.staticBox({ size: [sx, 4, sz], pos: [x, 2, z] });

  // ----- the props: cheap stuff lying around a basement -----
  const KINDS = [
    { name: 'BEACH BALL', ball: 0.3, mass: 0.3, make: () => Gp(P(new THREE.SphereGeometry(0.3, 16, 12, 0, PI), 0xff3b30, [0, 0, 0]), P(new THREE.SphereGeometry(0.3, 16, 12, PI, PI), 0xf4f4f4, [0, 0, 0]), P(new THREE.SphereGeometry(0.06, 8, 6), 0x2f6bff, [0, 0.29, 0])) },
    { name: 'TRAFFIC CONE', size: [0.42, 0.7, 0.42], mass: 0.6, make: () => Gp(P(new THREE.ConeGeometry(0.19, 0.62, 12), 0xff6a1f, [0, 0.04, 0]), P(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 12), 0xf4f4f4, [0, 0.02, 0]), P(new THREE.BoxGeometry(0.42, 0.06, 0.42), 0xff6a1f, [0, -0.32, 0])) },
    { name: 'PIZZA BOX', size: [0.7, 0.09, 0.7], mass: 0.4, make: () => Gp(P(new THREE.BoxGeometry(0.7, 0.09, 0.7), 0xd9b98a, [0, 0, 0]), P(new THREE.BoxGeometry(0.36, 0.01, 0.2), 0xd1362a, [0, 0.05, 0])) },
    { name: 'BOX', size: [0.6, 0.5, 0.5], mass: 0.8, make: () => Gp(P(new THREE.BoxGeometry(0.6, 0.5, 0.5), 0xb98a52, [0, 0, 0]), P(new THREE.BoxGeometry(0.62, 0.06, 0.08), 0xd9c08a, [0, 0.25, 0])) },
    { name: 'BOX', size: [0.5, 0.42, 0.5], mass: 0.7, make: () => Gp(P(new THREE.BoxGeometry(0.5, 0.42, 0.5), 0xa67a46, [0, 0, 0]), P(new THREE.BoxGeometry(0.52, 0.06, 0.08), 0xd9c08a, [0, 0.21, 0])) },
    { name: 'RUBBER CHICKEN', size: [0.62, 0.2, 0.2], mass: 0.3, make: () => Gp(P(new THREE.CapsuleGeometry(0.09, 0.4, 4, 8), 0xffd23a, [0, 0, 0], { r: [0, 0, PI / 2] }), P(new THREE.SphereGeometry(0.08, 8, 6), 0xffd23a, [0.3, 0.06, 0]), P(new THREE.BoxGeometry(0.06, 0.08, 0.03), 0xff3b30, [0.32, 0.15, 0]), P(new THREE.ConeGeometry(0.03, 0.08, 6), 0xff8a1f, [0.39, 0.05, 0], { r: [0, 0, -PI / 2] })) },
    { name: 'POOL NOODLE', size: [1.4, 0.14, 0.14], mass: 0.2, make: () => Gp(P(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 10), 0x9dff5a, [0, 0, 0], { r: [0, 0, PI / 2] })) },
    { name: 'COOLER', size: [0.62, 0.42, 0.4], mass: 2, make: () => Gp(P(new THREE.BoxGeometry(0.62, 0.36, 0.4), 0x2f8bff, [0, -0.03, 0]), P(new THREE.BoxGeometry(0.64, 0.08, 0.42), 0xf4f4f4, [0, 0.17, 0])) },
  ];
  const props = KINDS.map((k, i) => {
    const g = k.make(); bake(g, [], { shadows: true }); g.visible = false; stage.add(g);
    const home = [AREA.left + 0.9 + (i % 4) * 1.2 + (i > 3 ? 0.6 : 0), 0.6, i > 3 ? -1.9 : 0.6];
    const desc = R.RigidBodyDesc.dynamic().setTranslation(...home).setCcdEnabled(true).setLinearDamping(0.3).setAngularDamping(0.4);
    const body = ph.world.createRigidBody(desc);
    const col = ph.world.createCollider((k.ball ? R.ColliderDesc.ball(k.ball).setRestitution(0.6) : R.ColliderDesc.cuboid(k.size[0] / 2, k.size[1] / 2, k.size[2] / 2).setRestitution(0.2)).setMass(k.mass).setFriction(0.6), body);
    ph.link(body, g);
    return { k, g, body, col, home, by: null, thrown: 0, from: null };
  });

  const M = new Map(); // seat uid -> mover
  const PG = { props, get count() { return M.size; } };
  PG.has = s => M.has(s.uid);
  PG.holding = s => { const m = M.get(s.uid); return m && m.hold ? m.hold.k.name : null; };
  PG.join = s => {
    if (M.has(s.uid) || !s.ch) return;
    // drop in at a free spot along the front, so nobody starts inside anybody else
    let x = 0, z = AREA.front - 0.8; for (let i = 0; i < 16; i++) { x = AREA.left + 0.8 + ((M.size * 1.3 + i * 0.9) % (HALFX * 2 - 1.6)); if ([...M.values()].every(o => { const f = o.C.feet(); return Math.hypot(f.x - x, f.z - z) > 0.9; })) break; }
    const C = ph.character({ pos: [x, 0.05, z], radius: 0.32, height: 1.3, step: 0.25 }); s.ch.root.position.set(x, 0, z);
    M.set(s.uid, { s, C, h: 0, kb: new THREE.Vector2(), tumble: 0, hold: null, cool: 0, vx: 0, vz: 0 });
  };
  function drop(m, throwIt) {
    const p = m.hold; if (!p) return; m.hold = null; p.by = null;
    p.body.setBodyType(R.RigidBodyType.Dynamic, true); p.col.setSensor(false);
    const fx = Math.sin(m.h), fz = Math.cos(m.h);
    if (throwIt) { p.body.setLinvel({ x: fx * 9 + m.vx * 0.5, y: 3.6, z: fz * 9 + m.vz * 0.5 }, true); p.body.setAngvel({ x: (Math.random() - 0.5) * 12, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 12 }, true); p.thrown = 1.2; p.from = m.s.uid; }
    else p.body.setLinvel({ x: fx * 1.5, y: 1, z: fz * 1.5 }, true);
    onHold(m.s, null);
  }
  PG.leave = s => { const m = M.get(s.uid); if (!m) return; drop(m, false); m.C.free(); M.delete(s.uid); if (s.ch) { s.ch.root.rotation.set(0, 0, 0); s.ch.root.position.y = 0; s.ch.st.spin = 0; } };
  PG.reset = () => {
    for (const m of [...M.values()]) PG.leave(m.s);
    for (const p of props) { p.body.setBodyType(R.RigidBodyType.Dynamic, true); p.col.setSensor(false); p.body.setTranslation({ x: p.home[0], y: p.home[1], z: p.home[2] }, true); p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); p.by = null; p.thrown = 0; }
  };
  PG.place = (s, x, z, h = 0) => { const m = M.get(s.uid); if (m) { m.C.teleport(x, 0.05, z); m.h = h; m.kb.set(0, 0); m.tumble = 0; } }; // for tests
  PG.tumbling = s => { const m = M.get(s.uid); return !!m && m.tumble > 0; };
  PG.feet = s => { const m = M.get(s.uid); return m ? m.C.feet() : null; };
  PG.show = on => { for (const p of props) p.g.visible = on; };

  function knock(m, dx, dz, pow, why) {
    if (m.tumble > 0.3) return; const l = Math.hypot(dx, dz) || 1;
    m.kb.set(dx / l * pow, dz / l * pow); m.tumble = 0.8; m.C.vy = 4.5; drop(m, false);
    vibrate(m.s, 120); sfx('thud', 0.7, 0.9 + Math.random() * 0.3); m.s.ch.st.squash = 1;
  }
  const hand = new THREE.Vector3();
  PG.update = (dt, t, ctl) => {
    if (!M.size) { for (const p of props) if (p.g.visible) { ph.step(dt); break; } return; }
    const ms = [...M.values()];
    // buttons once a frame (a press must never fire twice, or be lost, when the fixed step runs 0 or 2 times)
    for (const m of ms) {
      const s = m.s, k = ctl(s); m.k = k; m.cool -= dt;
      if (m.tumble > 0) continue;
      if (k.pressed(0)) { // GRAB, or THROW what you hold
        if (m.hold) { drop(m, true); tone({ type: 'triangle', f0: 500, f1: 250, dur: 0.15, vol: 0.06 }); s.ch.st.swingT = 1; }
        else {
          const f = m.C.feet(), fx = Math.sin(m.h), fz = Math.cos(m.h); let best = null, bd = 1.35;
          for (const p of props) { if (p.by) continue; const q = p.body.translation(), dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) > -0.25 * d && q.y < 1.4) { bd = d; best = p; } }
          if (best) { m.hold = best; best.by = s.uid; best.thrown = 0; best.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true); best.col.setSensor(true); tone({ type: 'sine', f0: 400, f1: 700, dur: 0.08, vol: 0.05 }); onHold(s, best.k.name); }
        }
      }
      if (k.pressed(1) && m.cool <= 0) { // SMACK whoever is in front (harder with something in your hands)
        m.cool = 0.45; s.ch.st.swingT = 1; const f = m.C.feet(), fx = Math.sin(m.h), fz = Math.cos(m.h), reach = m.hold ? 1.6 : 1.25; let hit = false;
        for (const o of ms) { if (o === m) continue; const g = o.C.feet(), dx = g.x - f.x, dz = g.z - f.z, d = Math.hypot(dx, dz); if (d < reach && (dx * fx + dz * fz) > 0.25 * d) { knock(o, dx, dz, m.hold ? 9 : 6.5); hit = true; } }
        for (const p of props) { if (p.by) continue; const q = p.body.translation(), dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz); if (d < reach && (dx * fx + dz * fz) > 0.2 * d) { p.body.applyImpulse({ x: fx * 4.4 * p.k.mass, y: 1.2 * p.k.mass, z: fz * 4.4 * p.k.mass }, true); hit = true; } }
        if (!hit) tone({ type: 'sine', f0: 240, f1: 160, dur: 0.1, vol: 0.04 });
      }
    }
    ph.step(dt, step => {
      for (const m of ms) {
        const k = m.k; if (m.tumble > 0) m.tumble -= step;
        const free = m.tumble <= 0, tx = free ? k.x * SPEED : 0, tz = free ? -k.y * SPEED : 0;
        m.vx += (tx - m.vx) * Math.min(1, step * 12); m.vz += (tz - m.vz) * Math.min(1, step * 12);
        m.kb.multiplyScalar(Math.exp(-step * 4));
        m.C.move(m.vx + m.kb.x, m.vz + m.kb.y, step);
        if (free && Math.hypot(k.x, k.y) > 0.2) { const want = Math.atan2(k.x, -k.y); let d = want - m.h; d = Math.atan2(Math.sin(d), Math.cos(d)); m.h += d * Math.min(1, step * 14); }
      }
      // thrown things knock people over
      for (const p of props) {
        if (p.thrown <= 0) continue; p.thrown -= step; const v = p.body.linvel(), sp = Math.hypot(v.x, v.y, v.z); if (sp < 4) continue; const q = p.body.translation();
        for (const o of ms) { if (o.s.uid === p.from && p.thrown > 0.9) continue; const g = o.C.feet(); if (q.y < g.y + 1.6 && Math.hypot(q.x - g.x, q.z - g.z) < 0.6) { knock(o, v.x, v.z, 7); p.body.setLinvel({ x: -v.x * 0.25, y: 2, z: -v.z * 0.25 }, true); p.thrown = 0; break; } }
      }
    });
    // held things ride in front of the chest; bodies follow their capsules
    for (const m of ms) {
      const s = m.s, f = m.C.feet(), st = s.ch.st;
      s.ch.root.position.set(f.x, Math.max(0, f.y), f.z); s.ch.root.rotation.y = m.h;
      st.move = m.tumble > 0 ? 'tumble' : m.hold ? 'carry' : Math.hypot(m.vx, m.vz) > 0.5 ? 'run' : 'stand'; st.rate = 12;
      if (m.tumble > 0) st.spin += dt * 11; else st.spin = 0;
      if (m.hold) { hand.set(f.x + Math.sin(m.h) * 0.48, f.y + 0.75, f.z + Math.cos(m.h) * 0.48); m.hold.body.setNextKinematicTranslation(hand); const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.h); m.hold.body.setNextKinematicRotation(q); }
      // fell off somehow: back on the stage
      if (f.y < -2) m.C.teleport(MIDX, 0.2, 0);
    }
    for (const p of props) { const q = p.body.translation(); if (q.y < -3 || Math.abs(q.x - MIDX) > 8 || q.z > 5 || q.z < -6) { p.body.setTranslation({ x: p.home[0], y: 1.5, z: p.home[2] }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } }
  };
  return PG;
}
