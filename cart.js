// =============================================================================
// cart.js — the cart, seen from outside
// =============================================================================
// File version: 15   (Do not change this line. index.html reads it to check
// that the files on the site belong together.)
//
// NOT HISTORY. For nearly all of the ride the camera sits in the cart, and
// all that is seen of the cart is its hood at the bottom of the screen
// (main.js draws that). This file makes the WHOLE cart, for the one scene
// in which the camera steps outside: extreme mode's chase for the pineapple
// (main.js runs it; it is a joke, like the monkeys and the candy).
//
// The cart is a plain low-poly car: a tub with a tapered hood (the same shape
// as the hood seen from the seat), an empty seat, four wheels, a flat deck at
// the back for the pineapple to stand on, and two exhaust pipes under that
// deck. NOBODY IS IN IT: people appear in this game only as scenery beside
// the track.
//
// When the player sets off the Nitrogen Boost, FIRE shoots out of the two
// exhaust pipes: a few nested flames each, which flicker.
//
// It has no colors of its own: main.js hands them over from content.js.
//
// main.js calls:
//   shown = true / false        show the cart, or put it away
//   place(frame, slide, lean)   where it is: the track's frame there, how far across the deck, and how hard the player is steering
//   point(local, out)           a place on the cart ([x, y, z]: right, up, forward, from the deck under the rider's seat) as a place in the world
//   fire(strength, time)        the flames: 0 = none, 1 = burning steadily, more = the first burst
// =============================================================================

import * as THREE from 'three';
import { MeshBuilder } from './track.js';

// --- Its measurements, in meters (x = to the right, y = up, z = forward; -------
// --- measured from the deck of the track, under the rider's seat) -------------
const HALF = 1.0;                     // half its width…
const NOSE_HALF = 0.55;               // …and half the width of its nose (the hood tapers, as the hood seen from the seat does)
const NOSE = 1.55;                    // its nose is this far ahead of the seat…
const HOOD_FROM = 0.25;               // …the hood begins here…
const SEAT_BACK = -0.45;              // …the seat's back is here…
const TAIL = -1.5;                    // …and its tail here
const FLOOR = 0.3;                    // its underside is this high above the deck…
const RIM = 1.0;                      // …and the top of its sides this high
const NOSE_TOP = 0.84;                // the hood slopes down to this at the nose
const SEAT_TOP = 1.3;                 // the top of the seat's back (low, so that the pineapple behind it is seen from in front)
const TUCK = 0.14;                    // its sides lean in by this much at the bottom
const BORDER = 0.07;                  // the bright border round the hood and the back deck
const WHEEL = { radius: 0.31, wide: 0.2, out: 0.97, front: 0.95, back: -0.92 };
const PIPE = { across: 0.5, height: 0.56, radius: 0.12, from: TAIL + 0.12, to: TAIL - 0.36 };
// Where things stand on it, for main.js:
export const CART = {
  backDeck: [0, RIM, (SEAT_BACK - 0.16 + TAIL) / 2],     // the middle of the back deck: the pineapple stands here
  pipes: [[-PIPE.across, PIPE.height, PIPE.to], [PIPE.across, PIPE.height, PIPE.to]],     // the open ends of the two exhaust pipes
  length: NOSE - TAIL,
};
const FLAME = { long: 2.6, wide: 0.34 };      // one flame at full strength: its length and its width at the pipe, meters

function buildCart(colors) {
  const builder = new MeshBuilder();
  const at = (x, y, z) => new THREE.Vector3(x, y, z);
  // A face with corners listed counter-clockwise as seen from outside.
  const face = (a, b, c, d, color) => builder.quad(a, b, c, d, color);
  // A box with its middle at (x, y, z).
  const box = (x, y, z, wide, tall, long, color) => {
    const w = wide / 2, h = tall / 2, l = long / 2;
    const p = [at(x - w, y - h, z + l), at(x + w, y - h, z + l), at(x + w, y + h, z + l), at(x - w, y + h, z + l),
               at(x - w, y - h, z - l), at(x + w, y - h, z - l), at(x + w, y + h, z - l), at(x - w, y + h, z - l)];
    face(p[0], p[1], p[2], p[3], color);
    face(p[5], p[4], p[7], p[6], color);
    face(p[1], p[5], p[6], p[2], color);
    face(p[4], p[0], p[3], p[7], color);
    face(p[3], p[2], p[6], p[7], color);
    face(p[4], p[5], p[1], p[0], color);
  };
  const shade = (color, by) => color.clone().multiplyScalar(by);
  const { panel, trim, seat, wheel, pipe } = colors;

  // --- The tub: its outline seen from above, going round to the left from the tail.
  // (Each entry: [x, z, height of the rim there].)
  const outline = [
    [HALF, TAIL, RIM], [HALF, HOOD_FROM, RIM], [NOSE_HALF, NOSE, NOSE_TOP],
    [-NOSE_HALF, NOSE, NOSE_TOP], [-HALF, HOOD_FROM, RIM], [-HALF, TAIL, RIM],
  ];
  const low = (x) => x - Math.sign(x) * TUCK;
  for (let k = 0; k < outline.length; k++) {
    const [ax, az, ay] = outline[k], [bx, bz, by] = outline[(k + 1) % outline.length];
    // Its side, from the underside up to the rim (a little darker toward the back, for depth)…
    face(at(low(ax), FLOOR, az), at(low(bx), FLOOR, bz), at(bx, by, bz), at(ax, ay, az), k === 5 ? shade(panel, 0.82) : shade(panel, 0.92));
  }
  // …and its underside.
  face(at(low(HALF), FLOOR, TAIL), at(low(-HALF), FLOOR, TAIL), at(low(-HALF), FLOOR, HOOD_FROM), at(low(HALF), FLOOR, HOOD_FROM), shade(panel, 0.5));
  face(at(low(HALF), FLOOR, HOOD_FROM), at(low(-HALF), FLOOR, HOOD_FROM), at(low(-NOSE_HALF), FLOOR, NOSE), at(low(NOSE_HALF), FLOOR, NOSE), shade(panel, 0.5));

  // --- The hood: a panel with a bright border, as it is seen from the seat.
  {
    const rearL = at(-HALF, RIM, HOOD_FROM), rearR = at(HALF, RIM, HOOD_FROM), noseL = at(-NOSE_HALF, NOSE_TOP, NOSE), noseR = at(NOSE_HALF, NOSE_TOP, NOSE);
    const inRearL = at(-HALF + BORDER, RIM + 0.004, HOOD_FROM), inRearR = at(HALF - BORDER, RIM + 0.004, HOOD_FROM);
    const inNoseL = at(-NOSE_HALF + BORDER, NOSE_TOP + 0.012, NOSE - BORDER), inNoseR = at(NOSE_HALF - BORDER, NOSE_TOP + 0.012, NOSE - BORDER);
    face(inRearL, inNoseL, inNoseR, inRearR, panel);
    face(inNoseL, noseL, noseR, inNoseR, trim);
    face(rearL, noseL, inNoseL, inRearL, trim);
    face(inRearR, inNoseR, noseR, rearR, trim);
  }

  // --- The seat: a well behind the hood, with a floor, and a back. Empty.
  {
    const from = SEAT_BACK, to = HOOD_FROM, inner = HALF - 0.12, floor = 0.66;
    face(at(-inner, floor, from), at(-inner, floor, to), at(inner, floor, to), at(inner, floor, from), seat);            // its floor
    face(at(-inner, floor, to), at(-inner, RIM, to), at(inner, RIM, to), at(inner, floor, to), shade(seat, 0.8));       // the wall under the hood
    face(at(-inner, floor, from), at(-inner, RIM, from), at(-inner, RIM, to), at(-inner, floor, to), shade(seat, 0.7)); // its two side walls
    face(at(inner, floor, to), at(inner, RIM, to), at(inner, RIM, from), at(inner, floor, from), shade(seat, 0.7));
    for (const side of [-1, 1]) {                                                                                        // the tops of the two sides
      const a = side * inner, b = side * HALF;
      const [l, r] = side < 0 ? [b, a] : [a, b];
      face(at(l, RIM, from), at(l, RIM, to), at(r, RIM, to), at(r, RIM, from), trim);
    }
    box(0, (floor + SEAT_TOP) / 2, SEAT_BACK - 0.08, 1.64, SEAT_TOP - floor, 0.16, seat);                               // its back…
    box(0, SEAT_TOP + 0.03, SEAT_BACK - 0.08, 1.72, 0.07, 0.22, trim);                                                  // …with a bright rail along the top
  }

  // --- The back deck: flat, with the same bright border. The pineapple stands on it.
  {
    const from = TAIL, to = SEAT_BACK - 0.16;
    face(at(-HALF, RIM, from), at(-HALF, RIM, to), at(HALF, RIM, to), at(HALF, RIM, from), trim);
    face(at(-HALF + BORDER, RIM + 0.006, from + BORDER), at(-HALF + BORDER, RIM + 0.006, to - BORDER),
         at(HALF - BORDER, RIM + 0.006, to - BORDER), at(HALF - BORDER, RIM + 0.006, from + BORDER), panel);
  }

  // --- Four wheels: eight-sided, dark, with a paler hub.
  const SIDES = 8;
  for (const side of [-1, 1]) {
    for (const z of [WHEEL.front, WHEEL.back]) {
      const inner = side * (WHEEL.out - WHEEL.wide / 2), outer = side * (WHEEL.out + WHEEL.wide / 2);
      const ring = (x, radius) => {
        const points = [];
        for (let k = 0; k < SIDES; k++) {
          const angle = (k + 0.5) / SIDES * Math.PI * 2;
          points.push(at(x, WHEEL.radius + Math.sin(angle) * radius, z + Math.cos(angle) * radius));
        }
        return points;
      };
      const a = ring(inner, WHEEL.radius), b = ring(outer, WHEEL.radius), hub = ring(outer + side * 0.012, WHEEL.radius * 0.45);
      const middle = at(outer, WHEEL.radius, z), hubMiddle = at(outer + side * 0.012, WHEEL.radius, z);
      for (let k = 0; k < SIDES; k++) {
        const next = (k + 1) % SIDES;
        // (Which way round a face is listed decides which side of it shows: the two sides of the cart are mirror images.)
        if (side > 0) {
          face(a[k], a[next], b[next], b[k], wheel);                                    // the tread
          face(middle, b[k], b[next], middle, shade(wheel, 1.25));                      // its outer face
          face(hubMiddle, hub[k], hub[next], hubMiddle, trim);                          // the hub
        } else {
          face(a[next], a[k], b[k], b[next], wheel);
          face(middle, b[next], b[k], middle, shade(wheel, 1.25));
          face(hubMiddle, hub[next], hub[k], hubMiddle, trim);
        }
      }
    }
  }

  // --- Two exhaust pipes under the back deck: six-sided, open at the end.
  for (const side of [-1, 1]) {
    const x = side * PIPE.across, PIPE_SIDES = 6;
    const ring = (z, radius) => {
      const points = [];
      for (let k = 0; k < PIPE_SIDES; k++) {
        const angle = k / PIPE_SIDES * Math.PI * 2;
        points.push(at(x + Math.cos(angle) * radius, PIPE.height + Math.sin(angle) * radius, z));
      }
      return points;
    };
    const a = ring(PIPE.from, PIPE.radius), b = ring(PIPE.to, PIPE.radius * 1.12), mouth = ring(PIPE.to + 0.02, PIPE.radius * 0.8);
    const end = at(x, PIPE.height, PIPE.to), deep = at(x, PIPE.height, PIPE.to + 0.02);
    for (let k = 0; k < PIPE_SIDES; k++) {
      const next = (k + 1) % PIPE_SIDES;
      face(a[next], a[k], b[k], b[next], pipe);                                         // the pipe
      face(end, b[next], b[k], end, shade(pipe, 1.5));                                  // its rim…
      face(deep, mouth[next], mouth[k], deep, shade(pipe, 0.25));                       // …and the dark inside of it
    }
  }
  return builder.build();
}

// One flame: a pointed shape lying along -z from the origin (the open end of a
// pipe), in three bands of color: pale and hot at the pipe, then yellow, then
// orange out to its point. `colors`: [core, middle, outer].
function buildFlame(colors) {
  const builder = new MeshBuilder();
  const SIDES = 6;
  // Rings along its length: [how far along (0 = the pipe, 1 = its point), share of its width].
  const rings = [[0, 0.62], [0.16, 1.0], [0.42, 0.78], [0.7, 0.42]];
  const bands = [colors[0], colors[1], colors[2]];        // the color between each ring and the next
  const ring = ([along, wide], turn) => {
    const points = [];
    for (let k = 0; k < SIDES; k++) {
      const angle = (k + turn) / SIDES * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle) * FLAME.wide / 2 * wide, Math.sin(angle) * FLAME.wide / 2 * wide, -FLAME.long * along));
    }
    return points;
  };
  const tip = new THREE.Vector3(0, 0, -FLAME.long);
  let near = ring(rings[0], 0);
  for (let n = 1; n < rings.length; n++) {
    const far = ring(rings[n], n * 0.5);                 // (each ring is turned half a step from the last: the faces between are uneven triangles, like the pineapple's)
    for (let k = 0; k < SIDES; k++) {
      const next = (k + 1) % SIDES, across = (k + (n % 2 === 0 ? 1 : 0)) % SIDES;
      builder.quad(near[k], near[next], far[across], far[across], bands[n - 1]);
      builder.quad(far[across], far[(across + SIDES - 1) % SIDES], near[k], near[k], bands[n - 1]);
    }
    near = far;
  }
  for (let k = 0; k < SIDES; k++) builder.quad(near[k], near[(k + 1) % SIDES], tip, tip, colors[2]);
  return builder.build();
}

// `colors`: { panel, trim, seat, wheel, pipe, flame: [core, middle, outer] } (Three.js colors).
export class CartView {
  constructor(scene, colors) {
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.group.visible = false;
    const body = new THREE.Mesh(buildCart(colors), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));     // (both sides of every face are drawn: the seat is an open well)
    body.frustumCulled = false;
    body.renderOrder = 2;               // painted after the scenery and the track, like gold, salt and obstacles
    this.group.add(body);
    // The two flames. (They give their own light: no shading, and no fog.)
    const flameShape = buildFlame(colors.flame);
    const flamePaint = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    this.flames = CART.pipes.map(([x, y, z]) => {
      const flame = new THREE.Mesh(flameShape, flamePaint);
      flame.position.set(x, y, z);
      flame.frustumCulled = false;
      flame.renderOrder = 2;
      flame.visible = false;
      this.group.add(flame);
      return flame;
    });
    scene.add(this.group);
    this.basis = new THREE.Matrix4();
    this.spot = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.facing = new THREE.Quaternion();     // which way the cart is turned (main.js reads it, to stand the pineapple on the cart)
  }

  set shown(yes) {
    this.group.visible = yes;
    if (!yes) this.fire(0, 0);
  }

  get shown() {
    return this.group.visible;
  }

  // Put the cart on the track: `frame` is the track's frame where it is
  // (track.frameAt), `slide` how far across the deck it has slid, and `lean`
  // how hard the player is steering (-1 to 1: it tips a little).
  place(frame, slide, lean) {
    const tip = -lean * 0.05, c = Math.cos(tip), s = Math.sin(tip);
    this.right.copy(frame.right).multiplyScalar(c).addScaledVector(frame.up, s);
    this.up.copy(frame.up).multiplyScalar(c).addScaledVector(frame.right, -s);
    this.spot.copy(frame.pos).addScaledVector(frame.right, slide);
    this.basis.makeBasis(this.right, this.up, frame.tangent).setPosition(this.spot);
    this.group.matrix.copy(this.basis);
    this.group.matrixWorldNeedsUpdate = true;
    this.facing.setFromRotationMatrix(this.basis);
  }

  // A place on the cart, as a place in the world. `local`: [x, y, z] in the
  // cart's own measurements (see the top of this file).
  point(local, out) {
    return out.set(local[0], local[1], local[2]).applyMatrix4(this.group.matrix);
  }

  // The flames. `strength`: 0 = none, 1 = burning steadily, more than 1 = the
  // burst as they light. `time`: seconds, for the flicker.
  fire(strength, time) {
    this.flames.forEach((flame, n) => {
      flame.visible = strength > 0.01;
      if (!flame.visible) return;
      // Two flickers of different speeds, never both the same for the two pipes.
      const flicker = 0.5 + 0.5 * Math.sin(time * 43 + n * 2.1), slower = 0.5 + 0.5 * Math.sin(time * 17 + n * 4.4);
      flame.scale.set(strength * (0.85 + 0.3 * slower), strength * (0.85 + 0.3 * flicker), strength * (0.7 + 0.45 * flicker + 0.15 * slower));
      flame.rotation.z = time * 9 + n;
    });
  }
}
