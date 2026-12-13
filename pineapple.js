// =============================================================================
// pineapple.js — EXTREME MODE ONLY: the pineapple
// =============================================================================
// File version: 11   (Do not change this line. index.html reads it to check
// that the files on the site belong together.)
//
// NOT HISTORY: the pineapple is part of extreme mode's joke, like the monkeys
// it is thrown to. Nothing here says anything about Songhai.
//
// This file makes the pineapple as a small 3D shape, in the low-poly look of
// the picture that goes in the bubble (pineapple.png): a chunky body of flat
// yellow faces, and a crown of pointed green leaves standing up around its
// top, darker on their inner sides. It is used twice:
//   • floating over the water halfway along the hidden side track (detour.js),
//     turning slowly, until the cart picks it up;
//   • flying off the back of the cart when the player throws it to the
//     monkeys (main.js runs that scene).
// It has no colors of its own: main.js hands them over from content.js.

import * as THREE from 'three';

const SIZE = 1.15;                    // how big it is drawn: the whole pineapple stands about 2 m tall (it has to be seen from well down the track)
const TURNS = 1.6;                    // how fast it turns while it waits to be picked up, radians per second
const BOBS = 0.14;                    // …and how far it bobs up and down, meters

// A number from 0 to 1 that looks random but is always the same for the same `n`.
function scatter(n) {
  const x = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return x - Math.floor(x);
}

// The pineapple's shape. `colors`: { body: [light, middle, dark], leaf: [outer, inner] }
// as THREE.Color objects. Its middle is at the origin; it stands along +Y.
export function pineappleShape(colors) {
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

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paints, 3));
  geometry.scale(SIZE, SIZE, SIZE);
  geometry.computeVertexNormals();                                           // (every face has corners of its own, so each gets one flat shade)
  geometry.computeBoundingSphere();
  return geometry;
}

// PineappleView draws the two pineapples: the one that waits on the side
// track, and the one that is thrown.
export class PineappleView {
  constructor(scene, colors) {
    const shape = pineappleShape(colors);
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: new THREE.Color('#3b3410') });   // a little of its own light, like the gold and salt, so it stays bright in fog
    this.waiting = new THREE.Mesh(shape, paint);
    this.flying = new THREE.Mesh(shape, paint);
    for (const mesh of [this.waiting, this.flying]) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;             // painted after the scenery and the track, like gold, salt and obstacles
      mesh.visible = false;
      scene.add(mesh);
    }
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
}
