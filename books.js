// =============================================================================
// books.js — EXTREME MODE ONLY: books that fly off the library's shelves
// =============================================================================
// File version: 9   (Do not change this line. index.html reads it to check
// that the files on the site belong together.)
//
// In an extreme ride through the library, a book now and then flies off a
// shelf beside the track and lands on the deck, right on the line of gold
// that leads through the next row of obstacles. Run into one and 10 candies
// spill from the jar (RULES.bookSpill in score.js; an obstacle still spills
// 30). They are there to trip the rider up. They are also fair:
//
//   • A book always leaves its shelf SEEN_SECONDS before the cart (at its
//     cruising speed) reaches the spot, and a red warning mark on the deck
//     shows that spot from the moment it sets off. It is in the air for
//     FLIGHT_SECONDS, then lies still.
//   • It always lands halfway between two pieces of gold on the line, never
//     on one, and half a meter to one side of them (the side it flew in
//     from). A rider who follows the line runs into it. A rider who keeps to
//     the other edge of the line as it goes by still collects both pieces
//     and loses nothing (there is a strip nearly half a meter wide where the
//     cart reaches both pieces and misses the book), and no other piece of
//     gold or salt nearby is put out of reach by doing so: a perfect ride is
//     still possible, and still scores what it scored before.
//   • No book lands where a fact is being read (the calm stretches), nor in
//     the first moments of the ride.
//
// Where they land is worked out once, from the course, and is the same on
// every ride and for every player. Nothing here is drawn from a picture file:
// a book is a box in one of the library's own cover colors (content.js),
// with cream pages.
//
// Two parts:
//   planBooks(track, course, cart)  works out where and when each book lands
//   BookView                        shows them flying and lying, and says when
//                                   the cart has run into one
// main.js uses both, and only in extreme mode.
// =============================================================================

import * as THREE from 'three';
import { makeFrame } from './track.js';
import { PICKUP_REACH } from './items.js';

// --- Tuning ----------------------------------------------------------------------
export const BOOK = { wide: 1.5, tall: 0.5, deep: 1.1 };    // the space a book fills lying on the deck, meters (the library's books are big)
const BOOK_REACH = BOOK.wide / 2 + 0.6;   // the cart runs into a book whose middle is within this of the cart's middle (the cart is 1.2 m wide)
const SEEN_SECONDS = 1.4;                 // a book leaves its shelf this long before the cart, at cruising speed, gets to where it lands…
const FLIGHT_SECONDS = 0.75;              // …and is in the air for this long. (So it lies still for the last 0.65 s.)
const SHELF_ACROSS = 11.5;                // where it comes from: this far to the side of the track's middle (the shelves' faces)…
const SHELF_HEIGHT = 7.5;                 // …and this high above the deck
const ARC = 2.4;                          // its path bows this much higher than a straight line, meters
const TUMBLES = 1.5;                      // how many times it turns over on the way
const OFF_LINE = 0.5;                     // it lands this far to the side of the line of gold, meters
const LINE_MOVES_MOST = 1.7;              // no book lands between two pieces of gold that are further apart sideways than this, meters: it would lie beside the path of a rider following the line, not in it
const STRIP = PICKUP_REACH - (BOOK_REACH - OFF_LINE);   // how wide the strip is where the cart reaches the pieces beside a book and misses the book: 0.45 m
const RUN_UP = 0.75;                      // every piece of gold or salt within this many seconds of a book, before or after, must be collectable by a rider who uses the strip…
const TURN = 0.25;                        // …allowing this long to get the cart moving sideways
const MARK = 1.5;                         // the warning mark on the deck is a disc this far across from its middle, meters (nearly a lane wide)
const FIRST_AFTER = 130;                  // no book lands in the first 130 m of the ride
const SHARE = 1;                          // of the rows a book could come before, this share get one (1 = every one of them)
const AT_ONCE = 4;                        // how many can be in view at the same time (there is never more than two)
const PAGES = '#f3ead2';                  // the color of a book's pages

// A number from 0 to 1 that looks random but is always the same for the same `n`.
function scatter(n) {
  const x = Math.sin(n * 91.7 + 47.3) * 15731.743;
  return x - Math.floor(x);
}

// =============================================================================
// 1. PLAN
// =============================================================================
// Returns the books, in the order they set off. Each one remembers:
//   distance  how far along the track it lands, and  across  how far to the side
//   side      which side it flies in from: -1 (left) or 1 (right)
//   launchAt  where the FRONT of the cart is when it sets off
//   reachAt   where the front of the cart is when it gets to the book
//   look      a whole number: which cover color it has, and how it lies
// `cart` says how the cart steers: { maxSlide, slideSpeed } (how far from the
// middle of the track it can go, meters, and how fast it moves sideways at
// full lean, meters per second: main.js knows both).
export function planBooks(track, course, cart) {
  const spacing = track.spacing;
  const sampleAt = (d) => Math.min(track.count - 1, Math.max(0, Math.round(d / spacing)));
  const speedAt = (d) => Math.max(track.speed[sampleAt(d)], 8);            // the cart's cruising speed there
  const isCalm = (d) => track.calm[sampleAt(d)] === 1;
  const libraryEnds = track.zoneStart[1];                                  // the stripe where the second zone begins

  // The rows of obstacles in the library, and the gold (or salt) on the line that leads through each.
  const rowsAt = [...new Set(course.items.filter((item) => item.kind === 'hazard' && item.zone === 0).map((item) => item.distance))];
  const pieces = course.items.filter((item) => item.zone === 0 && item.kind !== 'hazard');      // all the library's gold and salt
  const onLine = pieces.filter((item) => item.role === 'run' || item.role === 'gap');

  // Would a book lying at `across`, with the front of the cart reaching it at
  // `reachAt`, having flown in from `side`, be fair? The strip beside it (on
  // the other side from `side`) must be on the deck, and a rider who is in the
  // strip as the book goes by must be able to collect every piece of gold or
  // salt just before and just after it: each must be within reach of the
  // strip, or as far from it as the cart can slide in the time between.
  const fair = (across, reachAt, side) => {
    const strip = across - side * (BOOK_REACH + STRIP / 2);                // the middle of the strip
    if (Math.abs(strip) + STRIP / 2 > cart.maxSlide) return false;
    const speed = speedAt(reachAt);
    return pieces.every((piece) => {
      const seconds = Math.abs(piece.distance - reachAt) / speed;
      if (seconds > RUN_UP) return true;
      return Math.abs(piece.across - strip) <= PICKUP_REACH - 0.2 + cart.slideSpeed * Math.max(0, seconds - TURN);
    });
  };

  const books = [];
  rowsAt.forEach((rowAt, index) => {
    if (scatter(index * 3 + 1) >= SHARE) return;                           // not before this row
    // The pieces on the line into this row, nearest the row first.
    const step = 0.6 * speedAt(rowAt);                                     // (pieces of one line are closer together than this)
    const line = onLine.filter((item) => item.distance <= rowAt + 0.01 && item.distance > rowAt - 4.2 * step).sort((a, b) => b.distance - a.distance);
    // Halfway between two neighboring pieces: the second and third from the
    // row, or the third and fourth. (Never between the last piece and the row:
    // that close to the row there would be no time to step back in line.)
    const pairs = [];
    for (let k = 1; k + 1 < line.length; k++) {
      if (line[k].distance - line[k + 1].distance < step) pairs.push([line[k], line[k + 1]]);
    }
    if (!pairs.length) return;
    // Try the pairs in turn, starting with one picked by the row's number, and
    // take the first where a book may land: not in the ride's first moments,
    // not while a fact is being read (neither where it lands nor where the
    // cart is when it sets off), and not right at the end of the library.
    // (Pairs where the line runs straight are tried before pairs where it is
    // moving across the track: on a straight line the book is easiest to read.)
    const first = Math.floor(scatter(index * 3 + 2) * pairs.length);
    const inTurn = pairs.map((pair, turn) => pairs[(first + turn) % pairs.length]);
    const straight = (pair) => Math.abs(pair[0].across - pair[1].across) < 0.05;
    const order = [...inTurn.filter(straight), ...inTurn.filter((pair) => !straight(pair))];
    // Which side it flies in from is picked by the row's number too; if a
    // book from that side would not be fair (see `fair`), it comes from the
    // other side; if neither is fair, the next pair is tried.
    const firstSide = scatter(index * 3 + 3) < 0.5 ? -1 : 1;
    let found = false, distance = 0, reachAt = 0, launchAt = 0, side = 0, across = 0;
    for (let turn = 0; turn < order.length && !found; turn++) {
      const [a, b] = order[turn];
      distance = (a.distance + b.distance) / 2;
      reachAt = distance - BOOK.deep / 2;
      // Where is the front of the cart SEEN_SECONDS earlier, at cruising speed?
      launchAt = reachAt;
      for (let seconds = 0; seconds < SEEN_SECONDS; seconds += spacing / speedAt(launchAt)) launchAt -= spacing;
      if (launchAt < track.startDistance + FIRST_AFTER || distance > libraryEnds - 30) continue;
      if (isCalm(distance) || isCalm(launchAt)) continue;
      if (Math.abs(a.across - b.across) > LINE_MOVES_MOST) continue;        // the line moves too far across between these two
      // It lands OFF_LINE to one side of the two pieces: of both of them, so
      // where the line is moving across the track it lies just outside the
      // piece on that side. That leaves a strip on the other side where the
      // cart reaches both pieces and misses the book. How wide? The cart
      // collects a piece whose middle is within 1.3 m of its own (items.js)
      // and runs into a book within BOOK_REACH, 1.35 m; the book lies
      // OFF_LINE, 0.5 m, outside the nearer piece; so the strip is
      // 1.3 - (1.35 - 0.5) = 0.45 m wide (STRIP).
      for (const trySide of [firstSide, -firstSide]) {
        const outer = trySide > 0 ? Math.max(a.across, b.across) : Math.min(a.across, b.across);
        const tryAcross = outer + trySide * OFF_LINE;
        if (!fair(tryAcross, reachAt, trySide)) continue;
        side = trySide;
        across = tryAcross;
        found = true;
        break;
      }
    }
    if (!found) return;
    books.push({
      distance,
      across,
      side,
      launchAt,
      reachAt,
      look: index,
    });
  });
  return books.sort((a, b) => a.launchAt - b.launchAt);
}

// =============================================================================
// 2. SHOW, AND NOTICE
// =============================================================================
// BookView is handed the scene, the plan, the cover colors (content.js) and
// the warning color that obstacles glow with. main.js calls, in an extreme ride:
//   update(nose, dt)                     every frame: books set off, fly, land, and are cleared away behind the cart
//   sweep(from, to, slide, touched)      the front of the cart moved from one distance to another: touched(book) for each book run into
//   reset()                              a new ride: every book back on its shelf
//   active                               true while a book is in the air or on the deck ahead
//   onLaunch                             main.js may put a function here: it is called as each book sets off (for its sound)
export class BookView {
  constructor(scene, track, plan, coverColors, glowColor) {
    this.track = track;
    this.plan = plan;
    this.next = 0;                        // the first book in the plan that has not set off yet
    this.lastNose = -Infinity;
    this.onLaunch = null;

    // A book: covers front, back and spine in one color; the other three edges are pages.
    // (The six faces of the box, in order: right, left, top, bottom, front, back. The spine is the left one.)
    const shape = new THREE.BoxGeometry(BOOK.wide, BOOK.tall, BOOK.deep);
    // (Each color gives off a little light of its own, so a book stays bright in fog and in a shelf's shade.)
    const pages = new THREE.MeshLambertMaterial({ color: PAGES, emissive: new THREE.Color(PAGES).multiplyScalar(0.3), flatShading: true });
    this.covers = coverColors.map((color) => new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.55), flatShading: true }));
    // The warning mark on the deck: a disc in the obstacles' red, where the
    // book will land, from the moment it sets off. It throbs.
    const shadowShape = new THREE.CircleGeometry(MARK, 28);
    this.slots = [];
    for (let i = 0; i < AT_ONCE; i++) {
      const mesh = new THREE.Mesh(shape, [pages, this.covers[0], this.covers[0], this.covers[0], pages, pages]);
      const shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0, depthWrite: false }));
      for (const part of [mesh, shadow]) {
        part.visible = false;
        part.frustumCulled = false;
        part.renderOrder = 2;             // painted after the scenery and the track, like gold, salt and obstacles: nothing may cover it
        scene.add(part);
      }
      this.slots.push({ mesh, shadow, book: null, seconds: 0, age: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), up: new THREE.Vector3(), lying: new THREE.Quaternion(), axis: new THREE.Vector3() });
    }

    // Scratch space, reused.
    this.frame = makeFrame();
    this.basis = new THREE.Matrix4();
    this.back = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
  }

  get active() {
    return this.slots.some((slot) => slot.book !== null);
  }

  // A new ride: every book back on its shelf.
  reset() {
    this.next = 0;
    this.lastNose = -Infinity;
    for (const book of this.plan) book.taken = false;
    for (const slot of this.slots) this.clear(slot);
  }

  clear(slot) {
    slot.book = null;
    slot.mesh.visible = false;
    slot.shadow.visible = false;
  }

  // A book sets off: work out where it starts, where it lands and how it will lie.
  launch(book) {
    const slot = this.slots.find((free) => free.book === null);
    if (!slot) return;                    // (cannot happen: they are never this close together)
    const frame = this.frame;
    this.track.frameAt(book.distance, frame);
    slot.book = book;
    slot.seconds = 0;
    slot.age = 0;
    slot.up.copy(frame.up);
    slot.to.copy(frame.pos).addScaledVector(frame.right, book.across).addScaledVector(frame.up, BOOK.tall / 2 + 0.03);
    slot.from.copy(frame.pos).addScaledVector(frame.right, book.side * SHELF_ACROSS).addScaledVector(frame.up, SHELF_HEIGHT)
      .addScaledVector(frame.tangent, (scatter(book.look * 7 + 1) - 0.5) * 6);
    // Lying flat on the deck, turned a little one way or the other.
    this.back.copy(frame.tangent).negate();
    this.basis.makeBasis(frame.right, frame.up, this.back);
    slot.lying.setFromRotationMatrix(this.basis);
    this.turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (scatter(book.look * 7 + 2) - 0.5) * 1.1);
    slot.lying.multiply(this.turn);
    // It tumbles about an axis of its own on the way.
    slot.axis.set(scatter(book.look * 7 + 3) - 0.5, scatter(book.look * 7 + 4) - 0.5, 0.6).normalize();
    const cover = this.covers[book.look % this.covers.length];
    slot.mesh.material[1] = cover;
    slot.mesh.material[2] = cover;
    slot.mesh.material[3] = cover;
    // The warning mark lies flat on the deck where the book will land.
    slot.shadow.position.copy(frame.pos).addScaledVector(frame.right, book.across).addScaledVector(frame.up, 0.05);
    this.basis.makeBasis(frame.right, frame.tangent, frame.up);             // (a disc is made facing "back"; this lays it down, facing up)
    slot.shadow.quaternion.setFromRotationMatrix(this.basis);
    slot.mesh.visible = true;
    slot.shadow.visible = true;
    this.pose(slot);
    if (this.onLaunch) this.onLaunch(book);
  }

  // Put a book where it is `slot.seconds` after setting off.
  pose(slot) {
    const t = Math.min(1, slot.seconds / FLIGHT_SECONDS);
    slot.mesh.position.lerpVectors(slot.from, slot.to, t).addScaledVector(slot.up, ARC * 4 * t * (1 - t));
    this.turn.setFromAxisAngle(slot.axis, (1 - t) * TUMBLES * Math.PI * 2);
    slot.mesh.quaternion.copy(slot.lying).multiply(this.turn);
    // The mark grows as the book comes down, and throbs all the while.
    const size = 0.55 + 0.45 * t;
    slot.shadow.scale.set(size, size, 1);
    slot.shadow.material.opacity = 0.58 + 0.22 * Math.sin(slot.age * 14);
  }

  // `nose` is where the front of the cart is; `dt` the seconds since the last frame.
  update(nose, dt) {
    if (nose < this.lastNose - 5) {       // the cart jumped backwards (a debug key): start over from here
      for (const slot of this.slots) this.clear(slot);
      this.next = 0;
      while (this.next < this.plan.length && this.plan[this.next].reachAt < nose) this.next++;
    }
    this.lastNose = nose;
    // Books whose moment has come set off. (One whose landing spot the cart
    // has somehow already passed stays on its shelf.)
    while (this.next < this.plan.length && this.plan[this.next].launchAt <= nose) {
      const book = this.plan[this.next++];
      if (book.reachAt > nose) this.launch(book);
    }
    for (const slot of this.slots) {
      if (slot.book === null) continue;
      if (nose > slot.book.reachAt + 14) { this.clear(slot); continue; }    // well behind the cart: put away
      slot.age += dt;
      slot.seconds = Math.min(FLIGHT_SECONDS, slot.seconds + dt);
      this.pose(slot);
    }
  }

  // The FRONT of the cart moved from one distance to another this frame, at
  // sideways position `slide`. Calls touched(book) for each book it ran into.
  // (Only a book that has landed can be run into. One the cart hits is knocked away.)
  sweep(fromDistance, toDistance, slide, touched) {
    for (const slot of this.slots) {
      const book = slot.book;
      if (book === null || book.taken || book.reachAt <= fromDistance || book.reachAt > toDistance) continue;
      if (slot.seconds < FLIGHT_SECONDS) continue;
      if (Math.abs(book.across - slide) < BOOK_REACH) {
        book.taken = true;
        slot.mesh.visible = false;
        slot.shadow.visible = false;
        touched(book);
      }
    }
  }
}
