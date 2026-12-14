// =============================================================================
// monkeys.js — EXTREME MODE ONLY: the monkeys
// =============================================================================
// File version: 15   (Do not change this line. index.html reads it to check
// that the files on the site belong together.)
//
// None of this is history: it is a joke, like the candy. The monkeys are
// plain animals made of a few boxes. They take salt, or the pineapple, and
// nothing else: the cart itself they leave alone.
//
// When the extreme jar reaches the number in RULES.extreme.monkeysAt
// (score.js), monkeys swing in on green branches. What happens next depends
// on the player (main.js runs the scene, and tells this file what to draw):
//
//   WAITING   While the alert shows, and while a player who carries the
//             pineapple taps to throw it, the monkeys hang over the track
//             just ahead, swinging from side to side.
//
//   CHASING   The pineapple was thrown in time. The camera looks back, and
//             the monkeys swing over the cart and down the track behind it to
//             the pineapple. One of them picks it up, and they all leave.
//             The ride then goes on as if they had never come.
//
//   STEALING  The pineapple was not thrown (or there was none). main.js
//             marks every slab of salt still ahead as "stolen": the cart can
//             no longer collect it. As the cart nears a stolen slab, a monkey
//             swings across the track on a branch, like a pendulum, takes the
//             slab at the bottom of the swing and carries it up and away. It
//             is always gone before the cart gets there. Right at the start,
//             two more monkeys swing across just ahead of the cart with a
//             slab each, so that the player sees at once what is happening.
//             (score.js puts a pile of gold on the scale as well: with too
//             much gold and no salt it cannot be leveled again, so nothing
//             more goes into the jar.)
//
// AND ONCE, BEFORE THAT, they come for the pineapple itself, somewhere
// between the pineapple and the big lift hill before the tomb (main.js
// runs that scene too: "The chase for the pineapple"):
//
//   HUNTING   The camera has stepped outside the cart, and looks back over
//             it. The monkeys swing up behind the cart, from side to side,
//             closer and closer, while the player taps to save the
//             pineapple. They are drawn smaller here (the camera is close),
//             and face the cart.
//             • Saved: the cart shoots away and they are left behind.
//             • Not saved: the first monkey swings in over the back of the
//               cart and takes the pineapple in its hand; it lifts it to its
//               mouth for a couple of bites (main.js says when, and draws the
//               pineapple in its hand); then they all swing away.
//
// main.js calls:
//   hunt()                       the chase for the pineapple begins: every monkey far behind the cart
//   pursue(dt, cart, how)        every frame of it (see "Hunting", below)
//   handPoint(out, atMouth)      where the first monkey holds the pineapple: in its lowered hand, or at its mouth
//   eating = true / false        is the first monkey's hand at its mouth?
//   wait(nose)                   the monkeys arrive, and hang ahead of the cart
//   chase(distance)              they go after the pineapple, thrown from the cart at `distance`
//   leave()                      …and, having got it, swing away
//   holdPoint(out)               where the first monkey's free hand is (the pineapple goes there)
//   animate(dt)                  every frame while they wait or chase (seconds of the player's clock)
//   start(nose, stolen, speed)   they steal instead: `stolen` is the list of salt items still ahead
//   update(nose, dt, speed)      every frame of an extreme ride (the stealing)
//   reset()                      a new ride: every monkey away
//   active                       true while a monkey is in the air
// =============================================================================

import * as THREE from 'three';
import { makeFrame, MeshBuilder } from './track.js';

// --- Tuning ----------------------------------------------------------------------
const AT_ONCE = 5;                 // how many monkeys can be in the air at the same time
const HANG_FROM = 9.5;             // a branch swings from a point this high above the deck, meters
const SALT_HEIGHT = 0.95;          // …down to where a slab of salt floats (PICKUP_HEIGHT in items.js)
const SWING = 1.36;                // how far the branch swings to each side, in radians (about 78 degrees)
const SWING_SECONDS = 1.2;         // one swing, from one side of the track to the other, takes this long…
const LEAD_SECONDS = 1.25;         // …and starts when the cart is this long away from the slab, so the slab is taken (at the bottom of the swing) well before the cart arrives
const LEAST_SECONDS = 0.5;         // a slab the cart will reach sooner than this has no time for a monkey: it is simply whisked away
const SPARE_SECONDS = 0.3;         // the slab is always taken at least this long before the cart gets to it
const SLIDE_IN = 12;               // the whole branch also glides in from this far out to the side, and out again on the other side, meters
const MONKEY_SIZE = 2.3;           // the monkeys are drawn this many times life size, so that they can be seen from well down the track (a slab of salt is 1.25 m wide)
const SHOW_AHEAD = [1.05, 1.7];    // the two monkeys that open the stealing swing across this many seconds ahead of the cart
const SHOW_ACROSS = 1.6;           // …this far to either side of the middle of the track, meters
// Waiting: where the monkeys hang while the alert shows and the player taps.
const WAIT_AHEAD = [15, 20, 25, 30, 35];        // this many meters ahead of the cart…
const WAIT_ACROSS = [-1.8, 1.8, 0, -2.4, 2.4];  // …and this far to either side of the middle of the track
const WAIT_SWING = 0.6;            // they swing this share of a full swing, to and fro…
const WAIT_SECONDS = 1.9;          // …once every this many seconds
// Chasing: how they go after the thrown pineapple.
export const PINEAPPLE_LANDS = 10.5;            // the pineapple comes down this far behind the cart, meters
const CHASE_BEHIND = [10.5, 9.2, 11.9, 8.6, 12.8];   // each monkey swings from a point this far behind the cart…
const CHASE_ACROSS = [0, -1.7, 1.7, 2.7, -2.7];      // …and this far to either side
const CHASE_DELAY = [0.25, 0.4, 0.55, 0.7, 0.85];    // …setting off this long after the throw, seconds
const CHASE_SECONDS = 0.9;         // the swing down to the pineapple takes this long
const LEAVE_SECONDS = 0.55;        // …and swinging away with it, this long
// Hunting: the chase for the pineapple, seen from outside the cart.
const HUNT_SIZE = 0.58;            // the camera is close, so the monkeys are drawn this share of their usual size
const HUNT_ACROSS = [0, -1.9, 1.8, -3.1, 3.0];          // each hangs this far to the side of the pineapple…
const HUNT_NEAR = [1.8, 3.1, 3.7, 5.3, 6.0];            // …and, once they have closed in, this far behind it, meters…
const HUNT_FAR = [22, 27, 31, 36, 41];                  // …having started this far behind
const HUNT_HIGH = 1.5;             // far off they hang this much higher than the pineapple, meters, and come down as they close in
const HUNT_SWING = 0.8;            // they swing this far to each side as they come, radians (less once they are near)…
const HUNT_SECONDS = [1.0, 1.16, 0.92, 1.26, 1.08];     // …once every this many seconds
const HUNT_REACH = 0.5;            // taking the pineapple: the first monkey swings in over it in this long…
const HUNT_BACK = [1.6, 1.0];      // …then hangs this far behind where it was, and this much higher, with the pineapple in its hand
const HUNT_FLEE = 0.75;            // swinging away takes this long
const HUNT_LEFT = 1.2;             // left behind by the cart, they are gone after this long

// A number from 0 to 1 that looks random but is always the same for the same `n`.
function scatter(n) {
  const x = Math.sin(n * 78.233 + 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
// 0 below `from`, 1 above `to`, and a smooth rise in between.
function ease(from, to, x) {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// =============================================================================
// The shape: one branch with its leaves and its monkey, as ONE mesh
// =============================================================================
// It is drawn hanging straight down from the point it swings from (0, 0, 0),
// facing the oncoming cart (+z). The slab of salt it carries is a second,
// separate shape, so that it can be shown and hidden.
// `colors`: { fur, face, branch, leaves: [two greens] } (Three.js colors).
// `eating`: the same monkey with its free hand lifted to its open mouth.
const MOUTH_HAND = { x: -0.2, y: -0.77, z: 0.5 };       // where that hand then is, measured from the upper hand (life size)
function buildSwinger(colors, eating = false) {
  const builder = new MeshBuilder();
  const corner = new THREE.Vector3();
  // A box with its middle at (x, y, z), turned by `turn` radians about the z axis.
  const box = (x, y, z, wide, tall, deep, color, turn = 0) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    const at = (dx, dy, dz) => new THREE.Vector3(x + dx * c - dy * s, y + dx * s + dy * c, z + dz);
    const w = wide / 2, h = tall / 2, d = deep / 2;
    const p = [at(-w, -h, d), at(w, -h, d), at(w, h, d), at(-w, h, d), at(-w, -h, -d), at(w, -h, -d), at(w, h, -d), at(-w, h, -d)];
    builder.quad(p[0], p[1], p[2], p[3], color);      // front
    builder.quad(p[5], p[4], p[7], p[6], color);      // back
    builder.quad(p[1], p[5], p[6], p[2], color);      // right
    builder.quad(p[4], p[0], p[3], p[7], color);      // left
    builder.quad(p[3], p[2], p[6], p[7], color);      // top
    builder.quad(p[4], p[5], p[1], p[0], color);      // bottom
  };

  // Where things are. The slab is carried at the very bottom, exactly where a
  // slab of salt floats when the branch hangs straight down. The monkey's
  // lower hand holds it; its upper hand holds the end of the branch.
  const S = MONKEY_SIZE;
  const slabAt = new THREE.Vector3(0, -(HANG_FROM - SALT_HEIGHT), 0);
  const hand = new THREE.Vector3(-0.36, -1.38, 0.08);                    // the lower hand, measured from the upper hand (life size)
  const grip = new THREE.Vector3(slabAt.x - hand.x * S, slabAt.y + 0.5 - hand.y * S, slabAt.z - hand.z * S);    // the upper hand = the end of the branch

  // The branch: a limb from above the point it swings from down to the monkey's hand, in short straight pieces.
  const top = new THREE.Vector3(0, 2.2, 0);
  const pieces = 6;
  for (let i = 0; i < pieces; i++) {
    const a = corner.copy(top).lerp(grip, i / pieces).clone(), b = corner.copy(top).lerp(grip, (i + 1) / pieces).clone();
    const thick = 0.26 - 0.1 * (i / pieces);
    const turn = Math.atan2(-(b.x - a.x), b.y - a.y) + Math.PI;        // (the piece runs from a down to b)
    box((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, thick, a.distanceTo(b) + 0.05, thick, colors.branch, turn);
  }
  // Leaves: a bunch at the top, and pairs all the way down the limb.
  const leaf = (x, y, z, wide, tall, turn, n) => box(x, y, z, wide, tall, 0.12 + 0.2 * scatter(n), colors.leaves[n % colors.leaves.length], turn);
  for (let n = 0; n < 9; n++) {
    const angle = n * 0.7;
    leaf(Math.cos(angle) * 0.75, 1.5 + 0.9 * scatter(n + 3), Math.sin(angle) * 0.5, 1.0 + 0.5 * scatter(n), 0.5, angle, n);
  }
  for (let n = 0; n < 12; n++) {
    const along = (n + 0.6) / 12.6, side = n % 2 === 0 ? 1 : -1;
    const spot = corner.copy(top).lerp(grip, along);
    leaf(spot.x + side * 0.42, spot.y + 0.1, spot.z + (scatter(n + 20) - 0.5) * 0.3, 0.75 + 0.25 * scatter(n + 9), 0.3, side * 0.55, n + 1);
  }

  // The monkey, hanging by one arm. (Life-size measures from its upper hand, times S.)
  const part = (x, y, z, wide, tall, deep, color, turn = 0) => box(grip.x + x * S, grip.y + y * S, grip.z + z * S, wide * S, tall * S, deep * S, color, turn);
  const dark = colors.fur.clone().multiplyScalar(0.35);
  part(0.10, -0.31, 0, 0.13, 0.66, 0.13, colors.fur);                    // the arm that holds the branch
  part(0.10, 0.0, 0, 0.16, 0.12, 0.16, colors.face);                     // …and its hand
  part(-0.13, -0.60, 0.02, 0.42, 0.38, 0.36, colors.fur);                // head
  part(-0.13, -0.63, 0.205, 0.28, 0.24, 0.05, colors.face);              // face
  part(-0.20, -0.58, 0.235, 0.055, 0.055, 0.02, dark);                   // eyes
  part(-0.06, -0.58, 0.235, 0.055, 0.055, 0.02, dark);
  part(-0.13, -0.70, 0.235, 0.10, 0.03, 0.02, dark);                     // mouth
  part(-0.38, -0.56, 0.02, 0.09, 0.15, 0.08, colors.face);               // ears
  part(0.12, -0.56, 0.02, 0.09, 0.15, 0.08, colors.face);
  part(0, -1.05, 0, 0.44, 0.62, 0.34, colors.fur);                       // body
  part(0, -1.08, 0.175, 0.28, 0.42, 0.03, colors.face);                  // belly
  if (eating) {
    // (The chase for the pineapple: its free hand is at its mouth, and its mouth is open.)
    part(-0.3, -0.9, 0.1, 0.13, 0.3, 0.13, colors.fur);                  // the upper arm, down from the shoulder…
    part(-0.27, -0.8, 0.3, 0.12, 0.12, 0.4, colors.fur);                 // …the forearm, forward and up…
    part(MOUTH_HAND.x, MOUTH_HAND.y, MOUTH_HAND.z, 0.16, 0.14, 0.14, colors.face);     // …and its hand, in front of the mouth
    part(-0.13, -0.715, 0.24, 0.15, 0.085, 0.03, dark);                  // the open mouth
  } else {
    part(-0.31, -1.07, 0.06, 0.13, 0.62, 0.13, colors.fur, -0.12);       // the arm that takes the salt
    part(hand.x, hand.y, hand.z, 0.16, 0.12, 0.16, colors.face);         // …and its hand
  }
  part(-0.13, -1.55, 0.06, 0.14, 0.50, 0.14, colors.fur);                // legs
  part(0.13, -1.55, 0.06, 0.14, 0.50, 0.14, colors.fur);
  part(-0.13, -1.83, 0.12, 0.16, 0.08, 0.24, colors.face);               // feet
  part(0.13, -1.83, 0.12, 0.16, 0.08, 0.24, colors.face);
  part(0.36, -1.34, -0.06, 0.34, 0.09, 0.09, colors.fur);                // tail: out to one side…
  part(0.56, -1.12, -0.06, 0.09, 0.50, 0.09, colors.fur);                // …up…
  part(0.46, -0.88, -0.06, 0.26, 0.09, 0.09, colors.fur);                // …and curled over at the top
  part(0.36, -0.97, -0.06, 0.09, 0.16, 0.09, colors.fur);
  // (Where the middle of a thing held at the mouth is: in front of that hand and below it, so that its top is at the mouth and the face shows above it.)
  const atMouth = new THREE.Vector3(grip.x + (MOUTH_HAND.x + 0.04) * S, grip.y + (MOUTH_HAND.y - 0.27) * S, grip.z + (MOUTH_HAND.z + 0.12) * S);
  return { geometry: builder.build(), slabAt, atMouth };
}

// =============================================================================
// MonkeyView
// =============================================================================
// `colors`: { fur, face, branch, leaves: [two greens], salt } (Three.js colors).
export class MonkeyView {
  constructor(scene, track, colors) {
    this.track = track;
    this.waiting = [];                  // stolen slabs whose monkey has not set off yet, nearest first
    this.frame = makeFrame();
    this.basis = new THREE.Matrix4();
    this.back = new THREE.Vector3();
    this.side = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.zAxis = new THREE.Vector3(0, 0, 1);

    const shape = buildSwinger(colors);
    this.shapes = { hanging: shape.geometry, eating: buildSwinger(colors, true).geometry };      // (the second: the first monkey with the pineapple at its mouth)
    // (Each color gives off a little light of its own, so the monkeys stay clear in the haze.)
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: new THREE.Color('#2a2a2a') });
    const slabShape = new THREE.BoxGeometry(1.25, 0.85, 0.45);                 // a slab of salt, as items.js draws it
    const slabPaint = new THREE.MeshLambertMaterial({ color: colors.salt, emissive: colors.salt.clone().multiplyScalar(0.25), flatShading: true });
    this.slots = [];
    for (let i = 0; i < AT_ONCE; i++) {
      const rig = new THREE.Group();
      const body = new THREE.Mesh(shape.geometry, paint);
      const slab = new THREE.Mesh(slabShape, slabPaint);
      slab.position.copy(shape.slabAt);
      for (const piece of [body, slab]) {
        piece.frustumCulled = false;
        piece.renderOrder = 2;          // painted after the scenery and the track, like gold, salt and obstacles
      }
      rig.add(body, slab);
      rig.visible = false;
      scene.add(rig);
      this.slots.push({
        rig, body, slab, busy: false, seconds: 0, lasts: SWING_SECONDS, from: 1, item: null, pivot: new THREE.Vector3(), right: new THREE.Vector3(), lying: new THREE.Quaternion(),
        mode: 'steal',                  // 'steal', 'wait', 'chase' or 'hunt' (see the top of this file)
        leaving: -1,                    // chasing: seconds since it began to swing away (-1 = not yet)
      });
    }
    this.hand = shape.slabAt.clone();   // where a monkey's free hand is, measured from the top of its branch
    this.mouth = shape.atMouth.clone(); // …and where it holds a thing at its mouth
    this.isEating = false;
  }

  get active() {
    return this.slots.some((slot) => slot.busy);
  }

  // A new ride: every monkey away, nothing stolen.
  reset() {
    this.waiting.length = 0;
    for (const slot of this.slots) {
      slot.busy = false;
      slot.item = null;
      slot.mode = 'steal';
      slot.leaving = -1;
      slot.rig.visible = false;
      slot.rig.scale.setScalar(1);
    }
    this.eating = false;
  }

  // --- Hunting: the chase for the pineapple -----------------------------------------
  // The chase begins: every monkey far behind the cart, one after another.
  hunt() {
    this.reset();
    this.slots.forEach((slot, i) => {
      slot.busy = true;
      slot.mode = 'hunt';
      slot.seconds = -0.14 * i;
      slot.from = i % 2 === 0 ? -1 : 1;
      slot.stays = false;               // (true once the cart has left it behind: see pursue)
      slot.slab.visible = false;
      slot.rig.visible = false;         // (until its turn comes: see pursue)
    });
  }

  // Is the first monkey's free hand at its mouth? (Its other shape is used.)
  set eating(yes) {
    this.isEating = yes === true;
    this.slots[0].body.geometry = this.isEating ? this.shapes.eating : this.shapes.hanging;
  }

  get eating() {
    return this.isEating;
  }

  // Where the first monkey holds the pineapple, in the world: in its lowered
  // hand, or (`atMouth`) at its mouth.
  handPoint(out, atMouth = false) {
    const slot = this.slots[0];
    slot.rig.updateMatrixWorld();
    return out.copy(atMouth ? this.mouth : this.hand).applyMatrix4(slot.rig.matrixWorld);
  }

  // Call every frame of the chase. `dt`: seconds of the player's own clock
  // (the ride itself is in slow motion). `cart` says where the pineapple
  // stands on the cart and which way the cart faces, in the world:
  //   { spot, forward, right, up }  (`spot` a place; the others directions)
  // `how` says what the monkeys are doing:
  //   { near, stage, clock }
  //   near  : 0 (far behind) to 1 (as near as they come without taking it)
  //   stage : 'come'  they swing up behind the cart, and hang there, as near as `near` says
  //           'grab'  the first one swings in over the pineapple and takes it (it has it from HUNT_REACH seconds in)
  //           'flee'  they all swing away
  //           'left'  the cart has shot away: they stay where they were, and are soon gone
  //   clock : seconds since that stage began
  pursue(dt, cart, how) {
    const hang = (HANG_FROM - SALT_HEIGHT) * HUNT_SIZE;       // from the top of a branch down to the hand that takes things, at this size
    const closed = ease(0, 1, how.near);
    this.slots.forEach((slot, i) => {
      if (!slot.busy || slot.mode !== 'hunt') return;
      slot.seconds += dt;
      if (slot.seconds < 0) return;     // not its turn yet
      slot.rig.visible = true;
      const t = slot.seconds, first = i === 0;
      let behind = HUNT_FAR[i] + (HUNT_NEAR[i] - HUNT_FAR[i]) * closed;
      let across = HUNT_ACROSS[i];
      let higher = HUNT_HIGH * (1 - closed);
      // Swinging from side to side; less once near.
      let angle = HUNT_SWING * (1 - 0.7 * closed) * Math.sin(Math.PI * 2 * t / HUNT_SECONDS[i] + i * 1.3);
      let size = ease(0, 0.3, t);
      if (how.stage === 'grab') {
        if (first) {
          const reach = ease(0, HUNT_REACH, how.clock), back = ease(HUNT_REACH + 0.08, HUNT_REACH + 0.5, how.clock);
          behind = behind * (1 - reach) + HUNT_BACK[0] * back;
          across *= 1 - reach;
          higher = higher * (1 - reach) + HUNT_BACK[1] * back;
          angle = angle * (1 - reach) + back * (-0.22 + 0.07 * Math.sin(t * 5.5));
        } else {
          behind = Math.max(1.4, behind - 0.9 * ease(0, 0.6, how.clock));
          angle += 0.2 * Math.sin(t * 9 + i) * ease(0.3, 0.8, how.clock);          // (the others bob about, excited)
        }
      } else if (how.stage === 'flee') {
        const gone = how.clock / HUNT_FLEE;
        if (first) {
          behind = HUNT_BACK[0];
          across = 0;
          higher = HUNT_BACK[1];
          angle = -0.22;
        } else {
          behind = Math.max(1.4, behind - 0.9);
          angle += 0.2 * Math.sin(t * 9 + i) * (1 - ease(0, 0.3, gone));
        }
        across += slot.from * SLIDE_IN * ease(0, 1, gone);
        higher += 5 * ease(0, 1, gone);
        angle += slot.from * 0.7 * ease(0, 1, gone);
        size = 1 - ease(0.5, 1, gone);
        if (gone >= 1) {
          slot.busy = false;
          slot.rig.visible = false;
          return;
        }
      } else if (how.stage === 'left') {
        const gone = how.clock / HUNT_LEFT;
        angle += slot.from * 0.9 * ease(0, 0.35, gone);                // (they swing aside, as if blown away)
        size = 1 - ease(0.6, 1, gone);
        if (gone >= 1) {
          slot.busy = false;
          slot.rig.visible = false;
          return;
        }
      }
      // Where its branch hangs from: over the spot behind the cart where its
      // hand should be. (Left behind, that place no longer moves with the cart.)
      if (how.stage !== 'left' || !slot.stays) {
        slot.pivot.copy(cart.spot).addScaledVector(cart.forward, -behind).addScaledVector(cart.right, across).addScaledVector(cart.up, hang + higher);
        // Facing the cart: it swings from side to side across the track.
        this.side.copy(cart.right).negate();
        this.basis.makeBasis(this.side, cart.up, cart.forward);
        slot.lying.setFromRotationMatrix(this.basis);
        slot.stays = how.stage === 'left';
      }
      this.turn.setFromAxisAngle(this.zAxis, angle);
      slot.rig.quaternion.copy(slot.lying).multiply(this.turn);
      slot.rig.position.copy(slot.pivot);
      slot.rig.scale.setScalar(Math.max(0.001, size) * HUNT_SIZE);
    });
  }

  // --- Waiting ---------------------------------------------------------------------
  // The monkeys arrive: they glide in from both sides and hang over the track
  // ahead of the cart, swinging to and fro. `nose`: where the front of the cart is.
  wait(nose) {
    this.reset();
    const frame = this.frame;
    this.slots.forEach((slot, i) => {
      this.track.frameAt(nose + WAIT_AHEAD[i % WAIT_AHEAD.length], frame);
      slot.busy = true;
      slot.mode = 'wait';
      slot.seconds = -0.12 * i;         // (one after another)
      slot.from = i % 2 === 0 ? -1 : 1;
      slot.right.copy(frame.right);
      slot.pivot.copy(frame.pos).addScaledVector(frame.right, WAIT_ACROSS[i % WAIT_ACROSS.length]).addScaledVector(frame.up, HANG_FROM);
      this.back.copy(frame.tangent).negate();
      this.basis.makeBasis(frame.right, frame.up, this.back);
      slot.lying.setFromRotationMatrix(this.basis);
      slot.slab.visible = false;
      slot.rig.visible = false;         // (until its turn comes: see animate)
    });
  }

  // --- Chasing ---------------------------------------------------------------------
  // The pineapple has been thrown from the cart, which is at `distance`. Each
  // monkey swings down the track behind the cart, from high over the cart to
  // the place where the pineapple lands, and hangs there.
  chase(distance) {
    this.reset();
    const frame = this.frame;
    this.slots.forEach((slot, i) => {
      this.track.frameAt(distance - CHASE_BEHIND[i % CHASE_BEHIND.length], frame);
      slot.busy = true;
      slot.mode = 'chase';
      slot.seconds = -CHASE_DELAY[i % CHASE_DELAY.length];
      slot.from = CHASE_ACROSS[i % CHASE_ACROSS.length] < 0 ? -1 : 1;
      slot.leaving = -1;
      slot.right.copy(frame.right);
      slot.pivot.copy(frame.pos).addScaledVector(frame.right, CHASE_ACROSS[i % CHASE_ACROSS.length]).addScaledVector(frame.up, HANG_FROM);
      // Turned so that the branch swings ALONG the track: its own "sideways" points back down the track.
      this.back.copy(frame.tangent).negate();
      this.side.copy(frame.right).negate();
      this.basis.makeBasis(this.back, frame.up, this.side);
      slot.lying.setFromRotationMatrix(this.basis);
      slot.slab.visible = false;
      slot.rig.visible = false;
    });
  }

  // They have the pineapple: every monkey swings away to the side.
  leave() {
    for (const slot of this.slots) if (slot.busy && slot.mode === 'chase' && slot.leaving < 0) slot.leaving = 0;
  }

  // Where the first monkey's free hand is, in the world. Returns false until
  // that monkey has reached the pineapple.
  holdPoint(out) {
    const slot = this.slots[0];
    if (!slot.busy || slot.mode !== 'chase' || slot.seconds < CHASE_SECONDS) return false;
    slot.rig.updateMatrixWorld();
    out.copy(this.hand).applyMatrix4(slot.rig.matrixWorld);
    return true;
  }

  // Call every frame while the monkeys wait or chase. `dt`: seconds of the
  // player's own clock (the ride itself is in slow motion meanwhile).
  animate(dt) {
    for (const slot of this.slots) {
      if (!slot.busy || slot.mode === 'steal') continue;
      slot.seconds += dt;
      if (slot.seconds < 0) continue;   // not its turn yet
      slot.rig.visible = true;
      const t = slot.seconds;
      let angle, glide = 0, size = ease(0, 0.25, t);
      if (slot.mode === 'wait') {
        angle = slot.from * SWING * WAIT_SWING * Math.cos(Math.PI * 2 * t / WAIT_SECONDS);
        glide = slot.from * SLIDE_IN * (1 - ease(0, 0.6, t));
      } else {
        // Down from high over the cart (a full swing toward the front) to hang
        // straight over the pineapple, then rocking a little, less and less.
        const after = t - CHASE_SECONDS;
        angle = after < 0
          ? -SWING * Math.cos(Math.PI / 2 * t / CHASE_SECONDS)
          : SWING * 0.2 * Math.sin(Math.PI * after / 0.6) * Math.exp(-after * 1.6);
        if (slot.leaving >= 0) {
          slot.leaving += dt;
          const gone = slot.leaving / LEAVE_SECONDS;
          angle += SWING * 0.7 * ease(0, 1, gone);
          glide = slot.from * SLIDE_IN * ease(0, 1, gone);
          size = 1 - ease(0.55, 1, gone);
          if (gone >= 1) {
            slot.busy = false;
            slot.rig.visible = false;
            continue;
          }
        }
      }
      this.turn.setFromAxisAngle(this.zAxis, angle);
      slot.rig.quaternion.copy(slot.lying).multiply(this.turn);
      slot.rig.position.copy(slot.pivot).addScaledVector(slot.right, glide);
      slot.rig.scale.setScalar(Math.max(0.001, size));
    }
  }

  // --- Stealing --------------------------------------------------------------------
  // The stealing begins. `nose` is where the front of the cart is, `speed` how
  // fast the ground is going by (meters a second), and `stolen` the slabs of
  // salt still ahead (main.js has made them uncollectable).
  start(nose, stolen, speed) {
    this.waiting = stolen.slice().sort((a, b) => a.distance - b.distance);
    // Two monkeys swing across just ahead at once, a slab each, one from each
    // side, unless a stolen slab is so near that its own monkey is about to.
    const soonest = this.waiting.length ? (this.waiting[0].distance - nose) / speed : Infinity;
    SHOW_AHEAD.forEach((seconds, index) => {
      if (Math.abs(soonest - seconds) < 0.45) return;
      this.launch(nose + seconds * speed, (index === 0 ? -1 : 1) * SHOW_ACROSS, index === 0 ? -1 : 1, Math.min(SWING_SECONDS, 2 * (seconds - SPARE_SECONDS)), null);
    });
    this.update(nose, 0, speed);
  }

  // Send a monkey across the track at `distance`, over the spot `across`
  // meters from the middle, coming from the left (-1) or the right (1), in
  // `lasts` seconds. `item` is the slab it comes for (null: it already has one).
  launch(distance, across, from, lasts, item) {
    const slot = this.slots.find((free) => !free.busy);
    if (!slot) return false;
    const frame = this.frame;
    this.track.frameAt(distance, frame);
    slot.busy = true;
    slot.mode = 'steal';
    slot.seconds = 0;
    slot.lasts = lasts;
    slot.from = from;
    slot.item = item;
    slot.right.copy(frame.right);
    slot.pivot.copy(frame.pos).addScaledVector(frame.right, across).addScaledVector(frame.up, HANG_FROM);
    this.back.copy(frame.tangent).negate();
    this.basis.makeBasis(frame.right, frame.up, this.back);
    slot.lying.setFromRotationMatrix(this.basis);
    slot.slab.visible = item === null;        // (a monkey that comes for a slab picks it up at the bottom of its swing)
    slot.rig.visible = true;
    this.pose(slot);
    return true;
  }

  // Put a monkey where it is `slot.seconds` into its swing.
  pose(slot) {
    const t = Math.min(1, slot.seconds / slot.lasts);
    const angle = slot.from * SWING * Math.cos(Math.PI * t);                       // from one side, down through the middle, up the other side
    const glide = slot.from * SLIDE_IN * (1 - ease(0, 0.4, t) - ease(0.6, 1, t));  // …gliding in from far out, and far out again
    const size = Math.min(ease(0, 0.12, t), 1 - ease(0.9, 1, t));                  // (it grows from nothing as it appears, and shrinks to nothing as it leaves)
    this.turn.setFromAxisAngle(this.zAxis, angle);
    slot.rig.quaternion.copy(slot.lying).multiply(this.turn);
    slot.rig.position.copy(slot.pivot).addScaledVector(slot.right, glide);
    slot.rig.scale.setScalar(Math.max(0.001, size));
  }

  // Every frame of an extreme ride. `nose` is where the front of the cart
  // is, `dt` the seconds since the last frame, `speed` how fast the ground is
  // going by.
  update(nose, dt, speed) {
    // Monkeys set off for the stolen slabs the cart is coming up to.
    while (this.waiting.length && (this.waiting[0].distance - nose) / speed <= LEAD_SECONDS) {
      const item = this.waiting.shift();
      const seconds = (item.distance - nose) / speed;                  // how long until the cart is there
      const from = scatter(item.distance) < 0.5 ? -1 : 1;
      const lasts = Math.min(SWING_SECONDS, 2 * (seconds - SPARE_SECONDS));
      if (seconds < LEAST_SECONDS || !this.launch(item.distance, item.across, from, lasts, item)) {
        item.taken = true;              // no time (or no monkey free): the slab is simply whisked away
      }
    }
    for (const slot of this.slots) {
      if (!slot.busy || slot.mode !== 'steal') continue;
      slot.seconds += dt;
      if (slot.item && slot.seconds >= slot.lasts / 2) {
        slot.item.taken = true;         // the bottom of the swing: the monkey has the slab now
        slot.item = null;
        slot.slab.visible = true;
      }
      if (slot.seconds >= slot.lasts) {
        slot.busy = false;
        slot.rig.visible = false;
        continue;
      }
      this.pose(slot);
    }
  }
}
