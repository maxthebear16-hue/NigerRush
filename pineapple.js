// =============================================================================
// pineapple.js — EXTREME MODE ONLY: the pineapple
// =============================================================================
// File version: 15   (Do not change this line. index.html reads it to check
// that the files on the site belong together.)
//
// NOT HISTORY: the pineapple is part of extreme mode's joke, like the monkeys
// it is thrown to. Nothing here says anything about Songhai.
//
// This file makes the pineapple as a small 3D shape, in the low-poly look of
// the picture that goes in the bubble (pineapple.png): a chunky body of flat
// yellow faces, and a crown of pointed green leaves standing up around its
// top, darker on their inner sides. It is used three times:
//   • floating over the water halfway along the hidden side track (detour.js),
//     turning slowly, until the cart picks it up;
//   • sitting on the back of the cart while the monkeys chase the cart for
//     it, and in a monkey's hand if they get it. A monkey that has it takes
//     bites out of it: the same shape with one dent, then two, pale inside,
//     and a few crumbs that fly (main.js runs that scene, and cart.js draws
//     the cart);
//   • flying off the back of the cart when the player throws it to the
//     monkeys (main.js runs that scene as well).
// It has no colors of its own: main.js hands them over from content.js.

import * as THREE from 'three';

const SIZE = 1.15;                    // how big it is drawn: the whole pineapple stands about 2 m tall (it has to be seen from well down the track)
const TURNS = 1.6;                    // how fast it turns while it waits to be picked up, radians per second
const BOBS = 0.14;                    // …and how far it bobs up and down, meters
export const PINEAPPLE_FOOT = 0.91 * SIZE;      // how far below its middle its foot is, at full size, meters (for standing it on something)
// A bite: every corner of the body within `reach` of the spot [x, y, z] is
// pushed in toward the core by up to `depth` (1 = all the way), and the faces
// that touch a pushed corner turn the pale color of the inside. (Measured
// before the pineapple is scaled to SIZE. Both spots are on its +x side.)
const BITES = [
  { spot: [0.66, -0.18, 0.0], reach: 0.5, depth: 0.6 },
  { spot: [0.5, 0.2, -0.34], reach: 0.46, depth: 0.55 },
];
const CRUMBS = 9;                     // crumbs that fly from one bite
const CRUMB_SECONDS = 0.7;            // …and how long each one lasts

// A number from 0 to 1 that looks random but is always the same for the same `n`.
function scatter(n) {
  const x = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return x - Math.floor(x);
}

// The pineapple's shape. `colors`: { body: [light, middle, dark], leaf: [outer, inner], flesh: [two pale shades] }
// as THREE.Color objects. Its middle is at the origin; it stands along +Y.
// `bites`: how many bites have been taken out of it (0, 1 or 2).
export function pineappleShape(colors, bites = 0) {
  const positions = [], paints = [];
  // One flat face. Its corners are given in any order: it is turned to face
  // away from `inside` (a point inside the solid it belongs to).
  const face = (a, b, c, color, inside) => {
    const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const out = new THREE.Vector3().addVectors(a, b).add(c).multiplyScalar(1 / 3).sub(inside);
    const [p, q, r] = normal.dot(out) >= 0 ? [a, b, c] : [a, c, b];
    positions.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
    for (let i = 0; i < 3; i++) paints.push(color.r, color.g, color.b);
  };

  // --- The body: five rings of six corners, each ring turned half a step from
  // the one below, so that the faces between them are big uneven triangles.
  const RINGS = [[-0.86, 0.34], [-0.60, 0.56], [-0.18, 0.68], [0.20, 0.64], [0.42, 0.47]];     // [height, radius]
  const SIDES = 6;
  const heart = new THREE.Vector3(0, -0.2, 0);
  const rings = RINGS.map(([y, radius], k) => {
    const ring = [];
    for (let i = 0; i < SIDES; i++) {
      const angle = (i + (k % 2) * 0.5) / SIDES * Math.PI * 2;
      const r = radius * (0.9 + 0.2 * scatter(k * 11 + i));                // every corner a little in or out: no two faces alike
      ring.push(new THREE.Vector3(Math.cos(angle) * r, y + (scatter(k * 7 + i + 40) - 0.5) * 0.08, Math.sin(angle) * r));
    }
    return ring;
  });
  const tone = (n) => colors.body[[0, 1, 0, 2, 1, 0, 1][n % 7]];             // light, middle and shaded faces, in a fixed pattern
  let n = 0;
  for (let k = 0; k < rings.length - 1; k++) {
    const low = rings[k], high = rings[k + 1];
    const shift = k % 2 === 0 ? 0 : 1;                                       // (which corner of the upper ring sits above each gap in the lower one)
    for (let i = 0; i < SIDES; i++) {
      const next = (i + 1) % SIDES;
      const above = (i + shift) % SIDES;
      face(low[i], low[next], high[above], tone(n++), heart);
      face(high[above], high[(above + SIDES - 1) % SIDES], low[i], tone(n++), heart);
    }
  }
  const foot = new THREE.Vector3(0, RINGS[0][0] - 0.05, 0), crownFloor = new THREE.Vector3(0, RINGS[RINGS.length - 1][0] + 0.02, 0);
  for (let i = 0; i < SIDES; i++) {
    face(rings[0][i], rings[0][(i + 1) % SIDES], foot, colors.body[2], heart);                                  // underneath
    face(rings[rings.length - 1][i], rings[rings.length - 1][(i + 1) % SIDES], crownFloor, colors.body[1], heart);   // the top, inside the crown
  }

  // --- The crown: pointed leaves standing up around the rim, like the points
  // of a crown, and a few taller ones in the middle. Each leaf is a thin
  // spike with three sides: its outer side is the lighter green.
  const leaf = (angle, rim, width, reach, height, lean) => {
    const top = RINGS[RINGS.length - 1][0];
    const at = (a, r, y) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const left = at(angle - width, rim, top - 0.04), right = at(angle + width, rim, top - 0.04);
    const inner = at(angle, Math.max(0, rim - reach), top + 0.02);
    const tip = at(angle + lean, rim + reach * 0.35, top + height);
    const middle = new THREE.Vector3().addVectors(left, right).add(inner).add(tip).multiplyScalar(0.25);
    face(left, right, tip, colors.leaf[0], middle);                          // its outer side
    face(left, inner, tip, colors.leaf[1], middle);                          // its two inner sides
    face(inner, right, tip, colors.leaf[1], middle);
    face(left, right, inner, colors.leaf[1], middle);                        // …and underneath
  };
  const RIM = 0.47;
  for (let i = 0; i < 6; i++) leaf((i + 0.25) / 6 * Math.PI * 2, RIM, 0.5, 0.34, 0.66 + 0.2 * scatter(i + 70), (scatter(i + 80) - 0.5) * 0.3);
  for (let i = 0; i < 3; i++) leaf((i + 0.6) / 3 * Math.PI * 2, 0.24, 0.8, 0.2, 0.9 + 0.12 * scatter(i + 90), 0);

  // --- Bites. (Corners that different faces share are in the same place, so
  // they are pushed in by the same amount: the dent has no gaps.)
  for (let b = 0; b < Math.min(bites, BITES.length); b++) {
    const { spot, reach, depth } = BITES[b];
    for (let t = 0; t < positions.length; t += 9) {
      let bitten = false;
      for (let c = t; c < t + 9; c += 3) {
        const far = Math.hypot(positions[c] - spot[0], positions[c + 1] - spot[1], positions[c + 2] - spot[2]);
        if (far >= reach) continue;
        const keep = 1 - depth * (1 - far / reach);
        positions[c] *= keep;
        positions[c + 2] *= keep;
        bitten = true;
      }
      if (!bitten) continue;
      const flesh = colors.flesh[(t / 9) % colors.flesh.length];
      for (let c = t; c < t + 9; c += 3) {
        paints[c] = flesh.r;
        paints[c + 1] = flesh.g;
        paints[c + 2] = flesh.b;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paints, 3));
  geometry.scale(SIZE, SIZE, SIZE);
  geometry.computeVertexNormals();                                           // (every face has corners of its own, so each gets one flat shade)
  geometry.computeBoundingSphere();
  return geometry;
}

// PineappleView draws the pineapples: the one that waits on the side track,
// the one that is carried (on the back of the cart, or by a monkey), and the
// one that is thrown.
export class PineappleView {
  constructor(scene, colors) {
    const shape = pineappleShape(colors);
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: new THREE.Color('#3b3410') });   // a little of its own light, like the gold and salt, so it stays bright in fog
    this.waiting = new THREE.Mesh(shape, paint);
    this.flying = new THREE.Mesh(shape, paint);
    this.carried = new THREE.Mesh(shape, paint);
    this.shapes = [shape, pineappleShape(colors, 1), pineappleShape(colors, 2)];     // whole, with one bite out of it, with two
    for (const mesh of [this.waiting, this.flying, this.carried]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;             // painted after the scenery and the track, like gold, salt and obstacles
      mesh.visible = false;
      scene.add(mesh);
    }
    this.carried.matrixAutoUpdate = false;
    // The crumbs of a bite: a few pale chips that fly out and fall.
    this.crumbs = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: colors.flesh[0] }), CRUMBS);
    this.crumbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crumbs.frustumCulled = false;
    this.crumbs.renderOrder = 2;
    this.crumbs.count = 0;
    scene.add(this.crumbs);
    this.chips = [];
    for (let k = 0; k < CRUMBS; k++) this.chips.push({ life: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3() });
    this.matrix = new THREE.Matrix4();
    this.size = new THREE.Vector3();
    this.home = new THREE.Vector3();    // where the waiting one floats…
    this.up = new THREE.Vector3(0, 1, 0);
    this.standing = new THREE.Quaternion();
    this.turn = new THREE.Quaternion();
    this.yAxis = new THREE.Vector3(0, 1, 0);
  }

  // Where the waiting pineapple floats (the middle of the side track), and
  // which way is up there.
  place(position, up) {
    this.home.copy(position);
    this.up.copy(up);
    this.standing.setFromUnitVectors(this.yAxis, up);
  }

  // Show or hide the waiting pineapple (it is hidden once picked up, and in ordinary rides).
  set waits(yes) {
    this.waiting.visible = yes;
  }

  get waits() {
    return this.waiting.visible;
  }

  // Call every frame: the waiting pineapple turns and bobs. `time`: seconds.
  update(time) {
    if (!this.waiting.visible) return;
    this.turn.setFromAxisAngle(this.yAxis, time * TURNS);
    this.waiting.quaternion.copy(this.standing).multiply(this.turn);
    this.waiting.position.copy(this.home).addScaledVector(this.up, Math.sin(time * 2.2) * BOBS);
  }

  // The thrown pineapple: put it at `position`, tumbled by `spin` radians
  // (main.js moves it along its arc), or hide it.
  fly(position, spin) {
    this.flying.visible = true;
    this.flying.position.copy(position);
    this.flying.rotation.set(spin, spin * 0.6, 0);
  }

  land() {
    this.flying.visible = false;
  }

  // The carried pineapple: put it at `position`, turned as `facing` says,
  // `scale` times its full size, with `bites` bites out of it (0, 1 or 2)…
  carry(position, facing, scale, bites = 0) {
    const mesh = this.carried;
    mesh.geometry = this.shapes[Math.min(Math.max(bites, 0), this.shapes.length - 1)];
    mesh.matrix.compose(position, facing, this.size.setScalar(scale));
    mesh.matrixWorldNeedsUpdate = true;
    mesh.visible = true;
  }

  // …or put it away (with any crumbs still in the air).
  putAway() {
    this.carried.visible = false;
    for (const chip of this.chips) chip.life = 0;
    this.crumbs.count = 0;
  }

  // A bite was taken at `position`: crumbs fly out toward `away` (a direction), `scale` times as big as at full size.
  bite(position, away, scale) {
    this.chips.forEach((chip, k) => {
      chip.life = CRUMB_SECONDS * (0.6 + 0.4 * scatter(k + 31));
      chip.position.copy(position);
      chip.velocity.copy(away).multiplyScalar(1.2 + 2 * scatter(k + 7));
      chip.velocity.x += (scatter(k + 13) - 0.5) * 3;
      chip.velocity.y += 1 + 2.4 * scatter(k + 19);
      chip.velocity.z += (scatter(k + 23) - 0.5) * 3;
      chip.size = scale * (0.7 + 0.9 * scatter(k + 3));
    });
  }

  // Call every frame while crumbs may be in the air. `dt`: seconds.
  crumble(dt) {
    let shown = 0;
    for (const chip of this.chips) {
      if (chip.life <= 0) continue;
      chip.life -= dt;
      chip.velocity.y -= 9 * dt;
      chip.position.addScaledVector(chip.velocity, dt);
      if (chip.life <= 0) continue;
      this.matrix.makeRotationY(chip.life * 14).scale(this.size.setScalar(chip.size)).setPosition(chip.position);
      this.crumbs.setMatrixAt(shown++, this.matrix);
    }
    this.crumbs.count = shown;
    this.crumbs.instanceMatrix.needsUpdate = true;
  }
}
