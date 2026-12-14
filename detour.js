// =============================================================================
// detour.js — EXTREME MODE ONLY: the hidden side track to the pineapple
// =============================================================================
// File version: 15   (Do not change this line. index.html reads it to check
// that the files on the site belong together.)
//
// NOT HISTORY. Like the candy and the monkeys, the detour and its pineapple
// are a game for the booth. Nothing here says anything about Songhai.
//
// In extreme mode a narrow wooden track leaves the main track on the rider's
// right, on the straight a little before the main track bends away to the
// left in front of the giant scale. It is small, it has no sign, and it is
// not part of the main track: a player has to notice it and steer onto it
// (the cart must be hard against the right-hand curb as it passes). It runs
//   • straight through the giant scale, under the beam, between the post and
//     the pan of gold,
//   • down over the river, until it skims the water,
//   • and back up to the main track, which it meets on the outside of a
//     banked turn.
// THE PINEAPPLE floats over the water, exactly halfway along it. A player who
// carries the pineapple can throw it to the monkeys when they come (main.js).
// (Further on, somewhere between the pineapple and the big lift hill before
// the tomb, the monkeys chase the cart for the pineapple: main.js runs that
// scene too. It may happen on the rest of this side track, or after it.)
//
// A FAIR TRADE. The detour skips a stretch of the main track, so it carries
// exactly as much gold and as much salt as that stretch does, in the same
// order (layItems, below). Taking it costs nothing and gives nothing but the
// pineapple; it has no obstacles of its own.
//
// FITTED BY HAND. The detour's ends fasten themselves to the main track, but
// its middle is a list of places in the world (WAYPOINTS) chosen to go
// through the scale and along the river as zones.js lays them out for the
// track in track.js. If the track is ever reshaped, refit this list.

import * as THREE from 'three';
import { TRACK, MeshBuilder, makeFrame } from './track.js';
import { PICKUP_REACH, PICKUP_HEIGHT } from './items.js';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };   // eases 0→1

// --- The numbers that shape it -------------------------------------------------
export const DETOUR = {
  leave: 904,           // meters along the main track where the detour leaves it (on straight, level track, before the bend at the scale)…
  rejoin: 1234,         // …and where it comes back (its deck touches the main deck some 22 m sooner: just past a row of obstacles)
  startAcross: 4.9,     // how far right of the main track's middle the detour's own middle begins, meters…
  endAcross: 3.2,       // …and ends
  width: 4.4,           // full width of its deck (the main track's is 12)
  curb: 0.3,            // the low beam along each edge…
  curbHeight: 0.22,
  thickness: 0.3,
  lift: 0.05,           // where it lies on top of the main deck it is drawn this much higher, so the two never flicker
  lanes: [-1, 1],       // its gold and salt sit in two lanes: this far left and right of its middle
  pineappleReach: 2.6,  // the pineapple is picked up from anywhere on the deck
  pineappleHeight: 1.35,
};
const CART_HALF = 0.9;                                                           // half the cart's width (as for the main track: see MAX_SLIDE in main.js)
export const DETOUR_MAX_SLIDE = DETOUR.width / 2 - DETOUR.curb - CART_HALF;      // how far from its middle the cart can slide on it: 1 m
export const DETOUR_ENTER_FROM = DETOUR.startAcross - DETOUR_MAX_SLIDE;          // the cart takes the detour if it is at least this far right at the fork: 3.9 m

const SPACING = 2;                    // meters between its samples (about: the last one lands exactly on the main track)
const BLEND_IN = 14;                  // over its first meters its path eases away from the main track's…
const BLEND_OUT = 26;                 // …and over its last meters it eases back onto it
// Where its deck lies on the main deck, or right beside it, it lies IN the
// main deck's plane (the main track is banked hard where the detour comes
// back, and the two decks must never cut through each other). Further off
// it eases to its own height and its own bank:
const HEIGHT_EASE = [3, 10];          // its height is all its own once its near edge is this far clear of the main deck, meters: [as it leaves, as it comes back]…
const ROLL_EASE = [6, 34];            // …and its bank, once it is this far clear
const SWING_OUT = [28, 4.6];          // as it leaves it swings out, to be clear of the main deck before the main track starts to bank: 28 m on, it is 4.6 m further right
const LEG_PULL = [16, 30];            // then its first leg runs on that way for about this long, and arrives at the scale in the scale's direction from about this far off, meters
const GRAVITY = 9.81;
const BANK_AMOUNT = 0.4;              // it tips into its curves a little less than the main track does (track.js: 0.55)
const MAX_BANK = THREE.MathUtils.degToRad(20);

// Where zones.js stands the giant scale, and how it is turned. (main.js checks
// this against the scenery itself, and says so in the debug readout if they differ.)
export const SCALE_STANDS = { x: 250.4, z: -951.9, turn: -0.576 };
const WATER_LEVEL = 0.32;             // the river's surface (zones.js lays its sheets at 0.30 and 0.34)
const SKIM = WATER_LEVEL + DETOUR.thickness;    // the deck's height as it skims: its underside is in the water

// A place given in the scale's own directions (x along its beam, z toward its front).
function fromScale(x, z) {
  const c = Math.cos(SCALE_STANDS.turn), s = Math.sin(SCALE_STANDS.turn);
  return [SCALE_STANDS.x + x * c + z * s, SCALE_STANDS.z - x * s + z * c];
}

// The path over the ground from the scale to its far end, [x, z] each. (Its
// first leg, from the main track to the scale, is drawn by planDetour.)
const THROUGH_SCALE = fromScale(-11.3, 0);      // under the beam of the scale, halfway between the post and the pan of gold
const SCALE_HEADING = [0.588, -0.809];          // which way it is going there: [x, z], nearly straight through from the scale's front to its back
const WAYPOINTS = [
  [247.4, -970.0],                    // a long left curve out over the river…
  [250.5, -983.2],
  [250.2, -996.7],
  [246.3, -1009.7],
  [236.5, -1027.5],                   // …then down the river, a few meters to the near side of its middle
  [223.0, -1046.0],
  [208.0, -1064.5],
  [186.0, -1088.0],                   // …and off over the near bank, back toward the main track
  [150.0, -1128.0],
  [134.5, -1146.5],                   // …coming alongside it just past a row of obstacles
];

// Its height and its cruising speed are set at a few places along it, and
// ease from one to the next (planDetour builds the two lists, in meters
// along it, once it knows where the scale and the middle fall):
const RELEASED = 24;                  // its near edge comes clear of the main deck about this far along, meters
const SCALE_PASS = 16;                // its height as it passes through the scale (the pans hang from 21.6 m up)
const DIVE_ENDS = 6;                  // its dive to the river ends this far before its middle (where the pineapple is)…
const SKIM_ON = 20;                   // …and it skims the water until this far past it
const CLIMB_ENDS = 28;                // its climb back ends this far before its end
const SPEED = { leaving: 26, diving: 34, skimming: 32, back: 28 };     // meters per second

// Read such a list at one place along it.
function along(list, t, ease) {
  let k = 0;
  while (k < list.length - 2 && list[k + 1][0] <= t) k++;
  const [t0, a] = list[k], [t1, b] = list[k + 1];
  const u = clamp((t - t0) / (t1 - t0), 0, 1);
  return lerp(a, b, ease ? smooth(u) : u);
}

// Blur a list of numbers, as track.js does for its speeds and banks.
function blur(values, reach) {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let sum = 0, n = 0;
    for (let j = Math.max(0, i - reach); j <= Math.min(values.length - 1, i + reach); j++) { sum += values[j]; n++; }
    out[i] = sum / n;
  }
  return out;
}

// =============================================================================
// 1. SHAPE — where the detour runs
// =============================================================================
export function planDetour(track) {
  const { leave, rejoin, startAcross, endAcross } = DETOUR;
  const frame = makeFrame();

  // --- Its two ends, on the main track -------------------------------------------
  const shifted = (distance, across, out) => {              // the main track's frame, moved sideways
    track.frameAt(distance, out);
    out.pos.addScaledVector(out.right, across);
    return out;
  };
  const start = shifted(leave, startAcross, makeFrame()), end = shifted(rejoin, endAcross, makeFrame());

  // --- The path over the ground: a smooth curve through the waypoints ------------
  // (One extra point before the start and one after the end, in line with the
  // main track, so that the curve leaves and arrives along it.)
  const flat = (x, z) => new THREE.Vector3(x, 0, z);
  // Its first leg: one gentle S from the fork, where it runs in line with the
  // main track, to the scale, where it runs in line with SCALE_HEADING.
  const firstLeg = [];
  {
    const level = Math.hypot(start.tangent.x, start.tangent.z), ahead = [start.tangent.x / level, start.tangent.z / level];
    const sideways = [-ahead[1], ahead[0]];                 // (level, to the right of the direction of travel)
    const out = flat(start.pos.x + ahead[0] * SWING_OUT[0] + sideways[0] * SWING_OUT[1], start.pos.z + ahead[1] * SWING_OUT[0] + sideways[1] * SWING_OUT[1]);
    firstLeg.push(out);
    const going = new THREE.Vector3(out.x - start.pos.x, 0, out.z - start.pos.z).normalize();
    const a = out, d = flat(THROUGH_SCALE[0], THROUGH_SCALE[1]);
    const b = flat(a.x + going.x * LEG_PULL[0], a.z + going.z * LEG_PULL[0]);
    const c = flat(d.x - SCALE_HEADING[0] * LEG_PULL[1], d.z - SCALE_HEADING[1] * LEG_PULL[1]);
    const leg = new THREE.CubicBezierCurve3(a, b, c, d);
    for (const t of [0.2, 0.4, 0.6, 0.8]) firstLeg.push(leg.getPoint(t));
  }
  const points = [
    flat(start.pos.x - start.tangent.x * 24, start.pos.z - start.tangent.z * 24),
    flat(start.pos.x, start.pos.z),
    ...firstLeg,
    flat(THROUGH_SCALE[0], THROUGH_SCALE[1]),
    ...WAYPOINTS.map(([x, z]) => flat(x, z)),
    flat(end.pos.x, end.pos.z),
    flat(end.pos.x + end.tangent.x * 24, end.pos.z + end.tangent.z * 24),
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const t0 = 1 / (points.length - 1), t1 = (points.length - 2) / (points.length - 1);       // (the curve proper runs from the second point to the last but one)
  const FINE = 4000;
  const fine = [], fineAt = [0];
  for (let k = 0; k <= FINE; k++) {
    fine.push(curve.getPoint(lerp(t0, t1, k / FINE)));
    if (k > 0) fineAt.push(fineAt[k - 1] + fine[k].distanceTo(fine[k - 1]));
  }
  const length = fineAt[FINE];                               // its length over the ground, meters
  const count = Math.round(length / SPACING) + 1;
  const spacing = length / (count - 1);
  const stretch = length / (rejoin - leave);                 // meters of detour for each meter of main track skipped

  // --- The main deck, as seen from a place beside it -----------------------------------
  // For a place (x, z) on the ground: the main track's frame nearest to it,
  // how far the place is to the right of the main track's middle (measured in
  // the main deck's own banked plane), and the height of that plane there.
  const first = Math.max(0, Math.floor(leave / track.spacing) - 12), last = Math.min(track.count - 1, Math.ceil(rejoin / track.spacing) + 12);
  const beside = makeFrame();
  const mainBeside = (x, z) => {
    let best = Infinity, at = first;
    for (let j = first; j <= last; j++) {
      const dx = track.pos[j * 3] - x, dz = track.pos[j * 3 + 2] - z, q = dx * dx + dz * dz;
      if (q < best) { best = q; at = j; }
    }
    let nearest = at * track.spacing;
    best = Infinity;
    for (let distance = (at - 1) * track.spacing; distance <= (at + 1) * track.spacing; distance += 0.25) {
      track.frameAt(distance, beside);
      const dx = beside.pos.x - x, dz = beside.pos.z - z, q = dx * dx + dz * dz;
      if (q < best) { best = q; nearest = distance; }
    }
    track.frameAt(nearest, beside);
    const r = beside.right;
    const side = ((x - beside.pos.x) * r.x + (z - beside.pos.z) * r.z) / (r.x * r.x + r.z * r.z);
    return { frame: beside, side, height: beside.pos.y + side * r.y };
  };
  const clearOf = (side) => side - (TRACK.width / 2 + DETOUR.width / 2);      // how far the detour's near edge is from the main deck's edge (negative: it lies on the main deck)

  // --- Samples: position ------------------------------------------------------------
  const pos = new Float32Array(count * 3), tan = new Float32Array(count * 3);
  const right = new Float32Array(count * 3), up = new Float32Array(count * 3);
  const cruise = new Float32Array(count), rollOwn = new Float32Array(count);
  const mainAt = (i) => leave + (i * spacing) / stretch;     // the main-track distance that sample i stands for
  const blendOf = (i) => Math.min(smooth((i * spacing) / BLEND_IN), smooth((length - i * spacing) / BLEND_OUT));   // 0 at both ends (the main track's path), 1 in between (its own)
  // Its heights and speeds, by meters along it. (Its climb back ends at the
  // height of the main deck's outer edge where it touches it: the main track
  // is banked there, so that edge is the high one.)
  let atScale = 0;
  for (let k = 0, best = Infinity; k <= FINE; k++) {
    const q = (fine[k].x - THROUGH_SCALE[0]) ** 2 + (fine[k].z - THROUGH_SCALE[1]) ** 2;
    if (q < best) { best = q; atScale = fineAt[k]; }
  }
  track.frameAt(rejoin - 22, frame);
  const touchHeight = frame.pos.y + (TRACK.width / 2 + DETOUR.width / 2) * frame.right.y;
  const middle = length / 2;
  // (As it leaves, it keeps the main deck's height until it is clear of it: the main track is climbing a little there.)
  let k = 0;
  while (k < FINE && fineAt[k] < RELEASED) k++;
  const releaseHeight = mainBeside(fine[k].x, fine[k].z).height;
  const heights = [
    [0, start.pos.y], [RELEASED, releaseHeight], [atScale - 8, SCALE_PASS + 0.3], [atScale + 4, SCALE_PASS],
    [middle - DIVE_ENDS, SKIM], [middle + SKIM_ON, SKIM],
    [length - CLIMB_ENDS, touchHeight], [length, touchHeight],
  ];
  const speeds = [[0, SPEED.leaving], [atScale, SPEED.leaving], [middle - DIVE_ENDS, SPEED.diving], [middle + SKIM_ON, SPEED.skimming], [length - 70, SPEED.back], [length, SPEED.back]];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const wanted = i * spacing;
    while (cursor < FINE - 1 && fineAt[cursor + 1] < wanted) cursor++;
    const span = fineAt[cursor + 1] - fineAt[cursor];
    const u = span > 0 ? clamp((wanted - fineAt[cursor]) / span, 0, 1) : 0;
    const own = new THREE.Vector3().lerpVectors(fine[cursor], fine[cursor + 1], u);
    // Over the ground: near its ends, ease between the main track's own path (moved sideways) and this one.
    shifted(mainAt(i), wanted < length / 2 ? startAcross : endAcross, frame);
    const w = blendOf(i);
    own.x = lerp(frame.pos.x, own.x, w);
    own.z = lerp(frame.pos.z, own.z, w);
    // Its height: in the main deck's plane while it lies on or beside the
    // main deck, easing to its own once it is clear.
    const near = mainBeside(own.x, own.z), clear = clearOf(near.side), end = wanted < length / 2 ? 0 : 1;
    own.y = lerp(near.height, along(heights, wanted, true), smooth(clear / HEIGHT_EASE[end]));
    rollOwn[i] = smooth(clear / ROLL_EASE[end]);             // (and so with its bank: 0 = the main deck's, 1 = its own)
    if (i === 0 || i === count - 1) { own.copy(frame.pos); rollOwn[i] = 0; }      // (its two ends are on the main track, exactly)
    pos[i * 3] = own.x;
    pos[i * 3 + 1] = own.y;
    pos[i * 3 + 2] = own.z;
    cruise[i] = along(speeds, wanted, false);
  }
  const speed = blur(cruise, 6);

  // --- Samples: direction, bank, and the deck's own "right" and "up" ----------------
  const scratch = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = Math.max(i - 1, 0) * 3, b = Math.min(i + 1, count - 1) * 3;
    scratch.set(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]).normalize();
    tan[i * 3] = scratch.x;
    tan[i * 3 + 1] = scratch.y;
    tan[i * 3 + 2] = scratch.z;
  }
  const headingAt = (i) => Math.atan2(tan[i * 3], -tan[i * 3 + 2]);
  const rawBank = new Float32Array(count);
  for (let i = 1; i < count - 1; i++) {
    let change = headingAt(i + 1) - headingAt(i - 1);
    if (change > Math.PI) change -= Math.PI * 2;
    if (change < -Math.PI) change += Math.PI * 2;
    const curvature = change / (2 * spacing);
    rawBank[i] = clamp(Math.atan(speed[i] * speed[i] * curvature / GRAVITY) * BANK_AMOUNT, -MAX_BANK, MAX_BANK);
  }
  const bank = blur(rawBank, 7);
  const tangentV = new THREE.Vector3(), levelRight = new THREE.Vector3(), levelUp = new THREE.Vector3();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  const ownRight = new THREE.Vector3(), ownUp = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    tangentV.set(tan[i * 3], tan[i * 3 + 1], tan[i * 3 + 2]);
    levelRight.crossVectors(tangentV, WORLD_UP).normalize();
    levelUp.crossVectors(levelRight, tangentV);
    const c = Math.cos(bank[i]), s = Math.sin(bank[i]);
    ownRight.copy(levelRight).multiplyScalar(c).addScaledVector(levelUp, -s);
    ownUp.copy(levelUp).multiplyScalar(c).addScaledVector(levelRight, s);
    // On and beside the main deck its deck is tipped exactly as the main deck is.
    const w = rollOwn[i];
    if (w < 1) {
      const near = mainBeside(pos[i * 3], pos[i * 3 + 2]).frame;
      if (i === 0 || i === count - 1) tangentV.copy(near.tangent);
      ownRight.lerpVectors(near.right, ownRight, w);
      ownRight.addScaledVector(tangentV, -ownRight.dot(tangentV)).normalize();     // (keep it square to the direction of travel)
      ownUp.crossVectors(ownRight, tangentV);
      tan[i * 3] = tangentV.x;
      tan[i * 3 + 1] = tangentV.y;
      tan[i * 3 + 2] = tangentV.z;
    }
    right[i * 3] = ownRight.x;
    right[i * 3 + 1] = ownRight.y;
    right[i * 3 + 2] = ownRight.z;
    up[i * 3] = ownUp.x;
    up[i * 3 + 1] = ownUp.y;
    up[i * 3 + 2] = ownUp.z;
    bank[i] = Math.asin(clamp(-ownRight.y, -1, 1));           // (the bank the deck ends up with: + = right side down)
  }
  // The main track's speeds are in meters of MAIN track per second; while the
  // cart is on the detour its place is still counted in main-track meters
  // (see frameAt), so the detour's speeds are divided by the stretch.
  for (let i = 0; i < count; i++) speed[i] /= stretch;

  // --- Where is it clear of the main track? -----------------------------------------
  // (For its curbs and posts, and for the opening in the main track's curb.)
  const nearestMain = (x, z) => {                            // how far (over the ground) to the nearest sample of the main track's middle
    let best = Infinity;
    for (let j = first; j <= last; j++) {
      const dx = track.pos[j * 3] - x, dz = track.pos[j * 3 + 2] - z;
      best = Math.min(best, dx * dx + dz * dz);
    }
    return Math.sqrt(best);
  };
  const edgeClear = [new Uint8Array(count), new Uint8Array(count)];     // [left edge, right edge]: 1 where that edge is off the main deck
  const offMain = new Float32Array(count);                               // how far the detour's middle is from the main track's middle
  for (let i = 0; i < count; i++) {
    const a = i * 3;
    offMain[i] = nearestMain(pos[a], pos[a + 2]);
    for (const [k, side] of [[0, -1], [1, 1]]) {
      const reach = side * DETOUR.width / 2;
      edgeClear[k][i] = nearestMain(pos[a] + right[a] * reach, pos[a + 2] + right[a + 2] * reach) > TRACK.width / 2 + 0.5 ? 1 : 0;
    }
  }
  // The main track's right-hand curb is opened wherever the detour's deck lies across it.
  const openRight = new Set();
  for (let j = first; j <= last; j++) {
    const a = j * 3, reach = TRACK.width / 2 - TRACK.railWidth / 2;
    const cx = track.pos[a] + track.right[a] * reach, cy = track.pos[a + 1] + track.right[a + 1] * reach, cz = track.pos[a + 2] + track.right[a + 2] * reach;
    for (let i = 0; i < count; i++) {
      const b = i * 3;
      if (Math.abs(pos[b + 1] - cy) < 1.5 && Math.hypot(pos[b] - cx, pos[b + 2] - cz) < DETOUR.width / 2 + 0.5) {
        openRight.add(j - 1).add(j).add(j + 1);
        break;
      }
    }
  }

  return {
    leave, rejoin, length, count, spacing, stretch, atScale,
    pos, tan, right, up, bank, speed,
    edgeClear, offMain, openRight,
    middle: leave + (rejoin - leave) / 2,                    // (in main-track meters, as everything the game asks it is)
    zone: track.zone[Math.floor(leave / track.spacing)],
    items: [],                                               // its gold and salt (layItems fills this in)
    pineapple: { distance: 0, across: 0, taken: false, position: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) },

    // "What is the detour like here?" Just like track.frameAt, and asked in
    // the same way: `distance` is in meters along the MAIN track, from `leave`
    // to `rejoin` (the cart's place is counted that way all ride long, so the
    // rest of the game never needs to know which of the two it is on). Before
    // `leave` and after `rejoin` it answers with the main track itself, moved
    // sideways to where the detour starts or ends, so that looking ahead or
    // behind from the detour never jumps.
    frameAt(distance, out) {
      if (distance <= leave) return shifted(distance, startAcross, out);
      if (distance >= rejoin) return shifted(distance, endAcross, out);
      const f = (distance - leave) * stretch / spacing;
      const i = Math.min(Math.floor(f), count - 2);
      const t = f - i;
      const a = i * 3, b = a + 3;
      out.pos.set(lerp(pos[a], pos[b], t), lerp(pos[a + 1], pos[b + 1], t), lerp(pos[a + 2], pos[b + 2], t));
      out.tangent.set(lerp(tan[a], tan[b], t), lerp(tan[a + 1], tan[b + 1], t), lerp(tan[a + 2], tan[b + 2], t)).normalize();
      out.right.set(lerp(right[a], right[b], t), lerp(right[a + 1], right[b + 1], t), lerp(right[a + 2], right[b + 2], t)).normalize();
      out.up.set(lerp(up[a], up[b], t), lerp(up[a + 1], up[b + 1], t), lerp(up[a + 2], up[b + 2], t)).normalize();
      out.bank = lerp(bank[i], bank[i + 1], t);
      out.speed = lerp(speed[i], speed[i + 1], t);
      out.zone = this.zone;
      out.calm = false;
      return out;
    },

    // Is the deck at the water here? (For the spray.)
    skimsAt(distance) {
      if (distance <= leave || distance >= rejoin) return false;
      const i = Math.round((distance - leave) * stretch / spacing);
      return pos[clamp(i, 0, count - 1) * 3 + 1] < SKIM + 0.45;
    },

    // Scenery must not stand in its way. Would something `radius` meters
    // across and `top` meters high, standing at (x, z), reach into the space
    // the detour and its rider pass through? (Things low enough to pass over
    // may stay.)
    keepsOut(x, z, radius, top) {
      for (let i = 0; i < count; i++) {
        const a = i * 3;
        if (top > pos[a + 1] - 3 && Math.hypot(pos[a] - x, pos[a + 2] - z) < radius + DETOUR.width / 2 + 2) return true;
      }
      return false;
    },

    // ===========================================================================
    // 2. GOLD, SALT AND THE PINEAPPLE
    // ===========================================================================
    // Lay out exactly as much gold and salt as the main track holds on the
    // stretch the detour skips, in the same order, spread along the detour in
    // the same proportions; and the pineapple halfway.
    layItems(course) {
      const skipped = course.items.filter((item) => item.kind !== 'hazard' && item.distance > leave && item.distance < rejoin);
      const FROM = 40, TO = length - 44, CLEAR_OF_PINEAPPLE = 5;      // (none where it runs right beside the main track, at either end)
      const firstAt = skipped.length ? skipped[0].distance : leave, lastAt = skipped.length ? skipped[skipped.length - 1].distance : rejoin;
      const back = new THREE.Vector3(), place = new THREE.Vector3();
      let lane = 1, before = null;
      this.items = skipped.map((item) => {
        let s = lerp(FROM, TO, lastAt > firstAt ? (item.distance - firstAt) / (lastAt - firstAt) : 0.5);
        if (Math.abs(s - length / 2) < CLEAR_OF_PINEAPPLE) s = length / 2 + (s < length / 2 ? -1 : 1) * CLEAR_OF_PINEAPPLE;
        // Each run of gold keeps to one lane, and runs take turns; a slab of salt sits in the other lane.
        if (item.kind === 'gold' && (before === null || before.kind !== 'gold' || item.distance - before.distance > 12)) lane = 1 - lane;
        before = item;
        const across = DETOUR.lanes[item.kind === 'gold' ? lane : 1 - lane];
        const distance = leave + s / stretch;
        this.frameAt(distance, frame);
        place.copy(frame.pos).addScaledVector(frame.right, across).addScaledVector(frame.up, PICKUP_HEIGHT);
        back.copy(frame.tangent).negate();
        return {
          kind: item.kind, zone: item.zone, look: 0, detour: true, taken: false,
          distance, reachAt: distance, across,
          matrix: new THREE.Matrix4().makeBasis(frame.right, frame.up, back).setPosition(place),
        };
      });
      this.frameAt(this.middle, frame);
      this.pineapple.distance = this.middle;
      this.pineapple.taken = false;
      this.pineapple.up.copy(frame.up);
      this.pineapple.position.copy(frame.pos).addScaledVector(frame.up, DETOUR.pineappleHeight);
      return this.items;
    },

    // Put everything back for a new ride.
    reset() {
      for (const item of this.items) item.taken = false;
      this.pineapple.taken = false;
    },

    // The FRONT of the cart moved from one distance to another this frame, on
    // the detour, at sideways position `slide` (from the detour's own middle).
    // Calls touched(item) for each piece of gold or salt it reached, and
    // gotPineapple() if it reached the pineapple.
    // (`everyLane`, for the Nitrogen Boost: touched(item, ranInto) is called
    // for every piece it passed, in either lane, as in items.js.)
    sweep(fromDistance, toDistance, slide, touched, gotPineapple, everyLane = false) {
      for (const item of this.items) {
        if (item.taken || item.reachAt <= fromDistance || item.reachAt > toDistance) continue;
        const ranInto = Math.abs(item.across - slide) < PICKUP_REACH;
        if (ranInto || everyLane) touched(item, ranInto);
      }
      const pineapple = this.pineapple;
      if (!pineapple.taken && pineapple.distance > fromDistance && pineapple.distance <= toDistance && Math.abs(pineapple.across - slide) < DETOUR.pineappleReach) {
        pineapple.taken = true;
        gotPineapple();
      }
    },
  };
}

// =============================================================================
// 3. DRAW
// =============================================================================
// DetourView has no colors of its own. main.js hands it `colors`, from content.js:
//   deck  : two shades of wood; its planks alternate between them
//   side  : its curbs, sides and underside
//   post  : the posts it stands on
//   spray : the water it throws up where it skims the river
const POST_EVERY = 8;                 // one post every 8 samples (16 m)
const POST_HALF = 0.28;
const SPRAY_DROPS = 22;

export class DetourView {
  constructor(scene, detour, colors) {
    this.detour = detour;
    const deck = colors.deck, side = colors.side, post = colors.post;
    const builder = new MeshBuilder();
    const { pos, right, up, tan, count, edgeClear, offMain } = detour;
    const half = DETOUR.width / 2, inner = half - DETOUR.curb;

    // The outline at one sample: the same eight corners as the main track's
    // (see TrackView.outline), smaller. A curb is left flat where that edge
    // lies on the main deck.
    const outline = (i) => {
      const a = i * 3;
      const point = (across, above) => new THREE.Vector3(
        pos[a] + right[a] * across + up[a] * (above + DETOUR.lift),
        pos[a + 1] + right[a + 1] * across + up[a + 1] * (above + DETOUR.lift),
        pos[a + 2] + right[a + 2] * across + up[a + 2] * (above + DETOUR.lift),
      );
      const leftCurb = edgeClear[0][i] ? DETOUR.curbHeight : 0, rightCurb = edgeClear[1][i] ? DETOUR.curbHeight : 0;
      return [
        point(-half, -DETOUR.thickness), point(-half, leftCurb), point(-inner, leftCurb), point(-inner, 0),
        point(inner, 0), point(inner, rightCurb), point(half, rightCurb), point(half, -DETOUR.thickness),
      ];
    };
    let near = outline(0);
    for (let i = 0; i < count - 1; i++) {
      const far = outline(i + 1);
      const plank = deck[i % 2];
      const faceColors = [side, side, side, plank, side, side, side, side];
      for (let k = 0; k < 8; k++) {
        const next = (k + 1) % 8;
        // Where it lies on the main deck, only its top is drawn (its underside would be inside the main deck).
        if (k !== 3 && k !== 1 && k !== 5 && offMain[i] < TRACK.width / 2 - half && offMain[i + 1] < TRACK.width / 2 - half) continue;
        builder.quad(near[k], near[next], far[next], far[k], faceColors[k]);
      }
      near = far;
    }

    // Posts down to the ground (or the riverbed), where it is high enough to need them.
    for (let i = POST_EVERY / 2; i < count - 1; i += POST_EVERY) {
      const a = i * 3;
      if (pos[a + 1] < 2.5 || offMain[i] < TRACK.width / 2 + 4) continue;
      if (Math.hypot(pos[a] - SCALE_STANDS.x, pos[a + 2] - SCALE_STANDS.z) < 16) continue;      // (not on the scale's steps)
      const forward = new THREE.Vector3(tan[a], 0, tan[a + 2]).normalize();
      const sideways = new THREE.Vector3(-forward.z, 0, forward.x);
      const top = pos[a + 1] - DETOUR.thickness + 0.1;
      const corner = (s, f, y) => new THREE.Vector3(
        pos[a] + sideways.x * s * POST_HALF + forward.x * f * POST_HALF, y, pos[a + 2] + sideways.z * s * POST_HALF + forward.z * f * POST_HALF,
      );
      const ring = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
      for (let k = 0; k < 4; k++) {
        const [s0, f0] = ring[k], [s1, f1] = ring[(k + 1) % 4];
        builder.quad(corner(s0, f0, 0), corner(s1, f1, 0), corner(s1, f1, top), corner(s0, f0, top), post);
      }
    }

    this.mesh = new THREE.Mesh(builder.build(), new THREE.MeshLambertMaterial({
      vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,     // where it lies on the main deck it wins, on every phone
    }));
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;          // (shown only for extreme rides: see `shown`)
    scene.add(this.mesh);

    // The spray where it skims the river: a handful of pale drops that leap
    // up beside the cart and fall back.
    const drop = new THREE.TetrahedronGeometry(0.22);
    this.spray = new THREE.InstancedMesh(drop, new THREE.MeshBasicMaterial({ color: colors.spray, transparent: true, opacity: 0.85 }), SPRAY_DROPS);
    this.spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.spray.frustumCulled = false;
    this.spray.renderOrder = 2;
    this.spray.count = 0;
    this.spray.visible = false;
    scene.add(this.spray);
    this.drops = [];
    for (let k = 0; k < SPRAY_DROPS; k++) this.drops.push({ life: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3() });
    this.nextDrop = 0;
    this.owed = 0;                      // drops due but not yet thrown up (less than one)
    this.matrix = new THREE.Matrix4();
    this.frame = makeFrame();
    this.skimming = false;              // is the cart at the water this frame? (main.js reads it, for the sound)
  }

  // Show or hide the whole detour (it exists only in extreme mode).
  set shown(yes) {
    this.mesh.visible = yes;
    this.spray.visible = yes;
    if (!yes) this.reset();
  }

  get shown() {
    return this.mesh.visible;
  }

  reset() {
    for (const drop of this.drops) drop.life = 0;
    this.spray.count = 0;
    this.owed = 0;
    this.skimming = false;
  }

  // Call every frame of an extreme ride. `onDetour`: is the cart on it?
  // `distance`, `slide`: where (as main.js counts them). `speed`: meters per
  // second over the ground. `dt`: seconds of the world's clock.
  update(onDetour, distance, slide, speed, dt) {
    const detour = this.detour;
    this.skimming = onDetour && detour.skimsAt(distance);
    if (this.skimming) {
      detour.frameAt(distance, this.frame);
      const f = this.frame;
      // About 70 new drops a second, thrown up and outward from both sides of
      // the cart. (Counted by the world's clock, so that in the slow motion
      // of the chase for the pineapple the spray is slow too.)
      this.owed = Math.min(this.owed + dt * 70, SPRAY_DROPS);
      const fresh = Math.floor(this.owed);
      this.owed -= fresh;
      for (let n = 0; n < fresh; n++) {
        const drop = this.drops[this.nextDrop];
        this.nextDrop = (this.nextDrop + 1) % SPRAY_DROPS;
        const sideways = n % 2 ? 1 : -1;
        drop.life = 0.55 + 0.25 * Math.random();
        drop.position.copy(f.pos).addScaledVector(f.right, slide + sideways * (1.1 + 0.5 * Math.random())).addScaledVector(f.tangent, 1 + 3 * Math.random());
        drop.position.y = WATER_LEVEL;
        drop.velocity.copy(f.tangent).multiplyScalar(speed * (0.55 + 0.25 * Math.random()))
          .addScaledVector(f.right, sideways * (2.5 + 4 * Math.random()));
        drop.velocity.y = 4.5 + 4 * Math.random();
      }
    }
    let shown = 0;
    for (const drop of this.drops) {
      if (drop.life <= 0) continue;
      drop.life -= dt;
      drop.velocity.y -= 16 * dt;
      drop.position.addScaledVector(drop.velocity, dt);
      if (drop.position.y < WATER_LEVEL - 0.2) drop.life = 0;
      if (drop.life <= 0) continue;
      this.matrix.makeRotationY(drop.life * 9).setPosition(drop.position);
      this.spray.setMatrixAt(shown++, this.matrix);
    }
    this.spray.count = shown;
    this.spray.instanceMatrix.needsUpdate = true;
  }
}
