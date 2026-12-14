// =============================================================================
// admin.js — THE OPERATOR'S MENU: tools for the person running the booth
// File version: 13  (Do not change this line. index.html reads it, to tell you
//                    if an older copy of this file has been left on the site.)
// =============================================================================
// NOT HISTORY, and not part of the ride a player plays. This file is a small
// set of tools for whoever runs the prize table:
//
//   Invalid attempt     ends the ride on this phone and says so, in plain
//                       words: "This ride does not count." (For a ride that
//                       broke the booth's rules.)
//   Win / Lose screen   shows the end screen of either mode, to look at it.
//   Jetpack             the cart leaves the track and flies anywhere, through
//                       anything, and lands on the nearest piece of track.
//   Teleport            a map of the ride (with extreme mode's side track, on
//                       an extreme ride): tap it to put the cart there.
//   Candy count         sets the number of candies in the jar.
//
// HOW IT OPENS. Press and hold the Score in the corner during a ride, or any
// Sound button (start screen, ride, Paused screen, end screen), for
// HOLD_SECONDS. A keypad asks for the code. The right code opens the menu;
// anything else closes the keypad and says "Incorrect code". Once the code
// has been given, a short hold opens the menu again, until Lock is tapped or
// the page is reloaded.
//
// THE CODE IS NOT WRITTEN IN THIS FILE. What is kept here (LOCK, below) is a
// one-way fingerprint of it, the way websites keep passwords: the browser
// works out the fingerprint of what was typed and compares the two. See
// "Changing the code" beside LOCK.
//
// WHAT THIS IS NOT. It is not a secret, and it is not security. This file is
// on a public website, where anybody may read it; it says plainly what it
// does; and someone who knows how could reach these tools without the code.
// The lock keeps a curious player out for an afternoon. That is all it is
// for, and it is the reason for the rule that follows.
//
// EVERYTHING THESE TOOLS MAKE IS MARKED "TEST". A ride that used the jetpack,
// the teleport or the candy count shows TEST where its score is, and its end
// screen is stamped TEST, with "not a real result" where a real one says what
// to collect. So is a win or lose screen shown from the menu. Such a ride is
// also left out of the candy tally. No tool here switches the mark off, and
// only a new ride clears it. So nothing made with these tools can be taken
// for a real win, or a real loss, at the prize table. (On purpose, there is
// no tool that changes a player's result without saying so.)
//
// main.js does the work, because it owns the ride; ui.js shows the TEST
// marks and the Invalid attempt screen, because players see those. This file
// is the lock, the menu, the map and the jetpack's buttons. Every word comes
// from content.js ("operator").
// =============================================================================

import { CONTENT } from './content.js';

const WORDS = CONTENT.operator;
const element = (id) => document.getElementById(id);
const setVisible = (node, visible) => node.classList.toggle('hidden', !visible);
const fillIn = (text, values) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole));

// --- Tuning ------------------------------------------------------------------------
const HOLD_SECONDS = 10;              // press and hold for this long, and the keypad appears
const HOLD_SECONDS_UNLOCKED = 1;      // …or only this long, once the code has been given (until Lock, or a reload)
const HOLD_STRAYS = 24;               // the finger may stray this far off the button and still count, pixels
const AFTER_HOLD = 0.5;               // seconds after that finger lifts in which nothing it lands on reacts
const CODE_DIGITS_MOST = 24;          // the keypad takes no more digits than this for the code…
const CANDY_DIGITS_MOST = 3;          // …or this many for a candy count
const TOAST_SECONDS = 2.6;            // how long "Incorrect code" stays up
const MAP_STEP = 20;                  // the map's two small buttons move the chosen spot this far along the track, meters
const MAP_EDGE = 16;                  // the map keeps this far inside its box, pixels
const DETOUR_TAP = 18;                // a tap this close to the side track means the side track (it is a small target)…
const DETOUR_FAVOR = 8;               // …unless the main track is nearer by more than this, pixels

// --- The lock ----------------------------------------------------------------------
// The fingerprint of the code: 200,000 rounds of PBKDF2 with SHA-256, the
// standard way to keep a password. It cannot be turned back into the code;
// the many rounds make guessing slow.
//
// CHANGING THE CODE. Open the game with ?debug=1 on the end of its address,
// open the browser's console, and type
//     await __ride.admin.fingerprintOf('your new code')
// (digits only: the keypad has nothing else, and at most CODE_DIGITS_MOST
// of them). Put the long answer here in place of the old one, and upload
// this file. Do not write the code itself in any file on the site.
const LOCK = {
  salt: 'niger-rush-operator-menu',
  rounds: 200000,
  fingerprint: '04b994f998a0c6bab5653d74f75de77ca5fd8eb32e30c38c10b025ddaaf287b9',
};

// Works out the fingerprint of `code`. Answers null where the browser cannot
// (the page must be on an https address, as the game's site is).
async function fingerprintOf(code) {
  const subtle = window.crypto && window.crypto.subtle;
  if (!subtle || !window.TextEncoder) return null;
  const encoder = new TextEncoder();
  const key = await subtle.importKey('raw', encoder.encode(String(code)), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(LOCK.salt), iterations: LOCK.rounds }, key, 256);
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// --- State -------------------------------------------------------------------------
let hooks = {};                       // what main.js does for each tool (see admin.init)
let unlocked = false;                 // has the code been given since the page loaded (and Lock not tapped since)?
let showing = null;                   // which of this file's panels is up: null, 'keypad', 'menu' or 'map'
const PANELS = { keypad: 'op-keypad', menu: 'op-menu', map: 'op-map' };
// The press that opened the keypad: which button, which finger, whether that
// finger is still down, and until when (on the browser's clock) what it
// lands on stays deaf. When the finger lifts, some phones send a tap to
// whatever is under it by then. That tap must do nothing: it would switch
// the sound, or press a key of the keypad that has just appeared.
const held = { node: null, pointer: null, down: false, until: 0 };
const deaf = () => held.down || performance.now() < held.until;

// The keypad: what has been typed, whether it shows as dots, how many digits
// it takes, what Enter does with them, and whether it is busy checking.
const pad = { value: '', masked: true, most: CODE_DIGITS_MOST, enter: null, busy: false };

// The map: what main.js said about the ride, where each of its points is on
// the screen, and the spot that has been tapped ({ distance, detour }).
const map = { data: null, fit: null, main: null, side: null, target: null };

// The jetpack's buttons and keys that are held down right now.
const pressed = new Set();

let toastTimer = 0;

// =============================================================================
// Panels
// =============================================================================
// Show one of the panels (or none). While one is up the game is covered: it
// hears no taps, and (see the key listener in init) no keys either.
let focusBefore = null;               // what the keyboard was on when the first panel opened (it goes back there afterwards)
function show(name) {
  const wasUp = showing !== null;
  showing = name;
  for (const [key, id] of Object.entries(PANELS)) setVisible(element(id), key === name);
  element('game').classList.toggle('op-up', name !== null);
  if (name) {
    // The keyboard leaves whatever button it was on (Continue, say, behind
    // the panel), so that Enter and Space cannot press it from here.
    if (!wasUp) focusBefore = document.activeElement;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    element(PANELS[name]).focus({ preventScroll: true });
  } else if (wasUp && focusBefore && focusBefore.focus && focusBefore.getClientRects().length > 0) {
    focusBefore.focus({ preventScroll: true });           // (if that button is still on screen; a tool that changes the screen puts the keyboard where it belongs next)
  }
}

function closeAll() {
  show(null);
}

// A short message across the top, which goes by itself.
function toast(text, seconds = TOAST_SECONDS) {
  const box = element('op-toast');
  box.textContent = text;
  setVisible(box, true);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => setVisible(box, false), seconds * 1000);
}

// =============================================================================
// The long press
// =============================================================================
// `node` (the Score, or a Sound button) opens the keypad when it is pressed
// and held. Lifting the finger, or sliding it well off the button, starts
// the wait again from nothing. Nothing on screen shows the wait.
function watchHold(node) {
  let timer = 0, finger = null;
  const stop = () => {
    window.clearTimeout(timer);
    timer = 0;
    finger = null;
  };
  node.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;                         // (the main mouse button only)
    stop();
    if (held.node === node) held.down = false;            // a new press on it: the old one has certainly ended
    finger = event.pointerId;
    timer = window.setTimeout(() => {
      const pointer = finger;
      stop();
      heldLongEnough(node, pointer);
    }, (unlocked ? HOLD_SECONDS_UNLOCKED : HOLD_SECONDS) * 1000);
  });
  node.addEventListener('pointermove', (event) => {
    if (event.pointerId !== finger) return;
    const box = node.getBoundingClientRect();
    if (event.clientX < box.left - HOLD_STRAYS || event.clientX > box.right + HOLD_STRAYS ||
        event.clientY < box.top - HOLD_STRAYS || event.clientY > box.bottom + HOLD_STRAYS) stop();
  });
  for (const kind of ['pointerup', 'pointercancel', 'pointerleave']) {
    node.addEventListener(kind, (event) => { if (event.pointerId === finger) stop(); });
  }
}

function heldLongEnough(node, pointer) {
  // Only where the button can still be seen, and at a moment main.js allows
  // (not in the middle of extreme mode's monkeys' scene, for one).
  if (showing || node.getClientRects().length === 0 || !hooks.canOpen()) return;
  held.node = node;
  held.pointer = pointer;
  held.down = true;
  held.until = 0;
  hooks.opened();                                         // (main.js pauses the ride, if one is under way)
  if (unlocked) openMenu();
  else askForCode();
}

// =============================================================================
// The keypad
// =============================================================================
function openKeypad(title, masked, most, enter) {
  pad.value = '';
  pad.masked = masked;
  pad.most = most;
  pad.enter = enter;
  pad.busy = false;
  element('op-keypad-title').textContent = title;
  showPad();
  show('keypad');
}

function showPad() {
  const display = element('op-keypad-display');
  display.textContent = pad.busy ? WORDS.checking : pad.masked ? '•'.repeat(pad.value.length) : pad.value;
  display.classList.toggle('masked', pad.masked && !pad.busy);
}

// One key: a digit, 'clear' (everything typed), 'back' (the last digit; the
// keyboard's Backspace) or 'enter'.
function press(key) {
  if (showing !== 'keypad' || pad.busy) return;
  if (key === 'enter') {
    pad.enter(pad.value);
    return;
  }
  if (key === 'clear') pad.value = '';
  else if (key === 'back') pad.value = pad.value.slice(0, -1);
  else if (/^[0-9]$/.test(key) && pad.value.length < pad.most) pad.value += key;
  showPad();
}

// Ask for the code. The right one opens the menu (and the menu stays within
// a short hold's reach until Lock). Anything else, or nothing at all: the
// keypad closes and "Incorrect code" shows.
function askForCode() {
  openKeypad(WORDS.codeTitle, true, CODE_DIGITS_MOST, async (typed) => {
    pad.busy = true;
    showPad();
    let print = '';
    try {
      if (typed) print = await fingerprintOf(typed);
    } catch (error) {
      print = null;
    }
    if (showing !== 'keypad') return;                     // (it was closed while the browser was working)
    if (print === null) {
      closeAll();
      toast(WORDS.noCheck, 5);
    } else if (print === LOCK.fingerprint) {
      unlocked = true;
      openMenu();
    } else {
      closeAll();
      toast(WORDS.wrongCode);
    }
  });
}

// =============================================================================
// The menu
// =============================================================================
function openMenu() {
  const status = hooks.status();
  // The three tools that act on a ride need one to be under way.
  for (const id of ['op-jetpack', 'op-teleport', 'op-candy']) element(id).disabled = !status.ride;
  element('op-jetpack').textContent = status.flying ? WORDS.land : WORDS.jetpack;
  setVisible(element('op-ride-note'), !status.ride);
  show('menu');
}

// =============================================================================
// The map (Teleport)
// =============================================================================
// main.js hands over the track as it is (hooks.map):
//   main   : { pos, count, spacing, from, to }   the main track's points (x, y, z, x, y, z…, one every `spacing`
//            meters), and the stretch of it the cart may be put on, in meters along the track
//   zones  : for each zone { name, color, from }
//   detour : null, or (on an extreme ride) { pos, count, spacing, stretch, leave, from, to, zone }: the side
//            track's points; point i is `leave + i × spacing ÷ stretch` meters along the main track
//   here   : { x, z }   where the cart is
// It is drawn looking straight down, turned whichever way fits the box
// better. A tap picks the nearest point of track.
function openMap() {
  map.data = hooks.map();
  map.target = null;
  setVisible(element('op-map-key-detour'), Boolean(map.data.detour));
  show('map');
  showTarget();
}

// The index of the first and last points of a track that lie within [from, to] meters.
const firstPoint = (from, spacing) => Math.ceil(from / spacing - 1e-6);
const lastPoint = (to, spacing) => Math.floor(to / spacing + 1e-6);
const detourMeters = (detour, index) => detour.leave + index * detour.spacing / detour.stretch;

// Size the drawing to its box, and work out where every point goes.
function fitMap() {
  const canvas = element('op-map-canvas');
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (width < 40 || height < 40) return false;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const { main, detour } = map.data;
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
  const reach = (pos, count) => {
    for (let i = 0; i < count; i++) {
      west = Math.min(west, pos[i * 3]);
      east = Math.max(east, pos[i * 3]);
      north = Math.min(north, pos[i * 3 + 2]);
      south = Math.max(south, pos[i * 3 + 2]);
    }
  };
  reach(main.pos, main.count);
  if (detour) reach(detour.pos, detour.count);
  const across = Math.max(east - west, 1), down = Math.max(south - north, 1);
  const roomWide = width - MAP_EDGE * 2, roomTall = height - MAP_EDGE * 2;
  const upright = Math.min(roomWide / across, roomTall / down);
  const turned = Math.min(roomWide / down, roomTall / across);
  const isTurned = turned > upright * 1.05;               // turned a quarter turn, if that makes it clearly bigger
  const scale = isTurned ? turned : upright;
  const left = (width - (isTurned ? down : across) * scale) / 2, top = (height - (isTurned ? across : down) * scale) / 2;
  const place = isTurned
    ? (x, z) => [left + (z - north) * scale, top + (east - x) * scale]
    : (x, z) => [left + (x - west) * scale, top + (z - north) * scale];
  const spots = (pos, count) => {
    const out = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const [x, y] = place(pos[i * 3], pos[i * 3 + 2]);
      out[i * 2] = x;
      out[i * 2 + 1] = y;
    }
    return out;
  };
  map.fit = { width, height, ratio, place };
  map.main = spots(main.pos, main.count);
  map.side = detour ? spots(detour.pos, detour.count) : null;
  return true;
}

// Where on the screen is the spot `distance` meters along the main track, or
// (detour = true) the spot on the side track that counts as that far along?
function spotAt(distance, onDetour) {
  const { main, detour } = map.data;
  const points = onDetour ? map.side : map.main;
  const count = onDetour ? detour.count : main.count;
  const along = onDetour ? (distance - detour.leave) * detour.stretch / detour.spacing : distance / main.spacing;
  const i = Math.max(0, Math.min(Math.floor(along), count - 2)), t = Math.max(0, Math.min(1, along - i));
  return [points[i * 2] + (points[i * 2 + 2] - points[i * 2]) * t, points[i * 2 + 1] + (points[i * 2 + 3] - points[i * 2 + 1]) * t];
}

function drawMap() {
  if (showing !== 'map' || !fitMap()) return;
  const canvas = element('op-map-canvas'), pen = canvas.getContext('2d');
  const { main, detour, zones, here } = map.data, fit = map.fit;
  const PALE = '#ffffff', INK = '#101820', MARK = CONTENT.candy.badgeColor;
  pen.setTransform(fit.ratio, 0, 0, fit.ratio, 0, 0);
  pen.clearRect(0, 0, fit.width, fit.height);
  pen.lineJoin = 'round';
  pen.lineCap = 'round';
  const line = (points, first, last, width, color, dashes = []) => {
    if (last <= first) return;
    pen.beginPath();
    pen.moveTo(points[first * 2], points[first * 2 + 1]);
    for (let i = first + 1; i <= last; i++) pen.lineTo(points[i * 2], points[i * 2 + 1]);
    pen.lineWidth = width;
    pen.strokeStyle = color;
    pen.setLineDash(dashes);
    pen.stroke();
    pen.setLineDash([]);
  };
  const words = (text, x, y) => {
    pen.font = '700 11px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const wide = pen.measureText(text).width;
    const at = Math.max(2, Math.min(fit.width - wide - 2, x - wide / 2));     // (never off the edge of the box)
    pen.lineWidth = 3;
    pen.strokeStyle = INK;
    pen.strokeText(text, at, y);
    pen.fillStyle = PALE;
    pen.fillText(text, at, y);
  };
  const dot = (x, y, radius, fill, edge) => {
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fillStyle = fill;
    pen.fill();
    pen.lineWidth = 2;
    pen.strokeStyle = edge;
    pen.stroke();
  };

  // The main track: a pale line, and on it each zone in its own color.
  const first = firstPoint(main.from, main.spacing), last = Math.min(lastPoint(map.data.finish, main.spacing), main.count - 1);
  line(map.main, first, last, 7, PALE);
  zones.forEach((zone, index) => {
    const from = Math.max(first, firstPoint(zone.from, main.spacing));
    const to = index + 1 < zones.length ? Math.min(last, firstPoint(zones[index + 1].from, main.spacing)) : last;
    line(map.main, from, to, 4, zone.color);
  });
  // Extreme mode's side track: a dashed line.
  if (detour) {
    line(map.side, 0, detour.count - 1, 5, INK);
    line(map.side, 0, detour.count - 1, 2.5, MARK, [5, 6]);
  }
  // Start and finish.
  const start = spotAt(main.from, false), finish = spotAt(map.data.finish, false);
  dot(start[0], start[1], 4.5, PALE, INK);
  words(WORDS.mapStart, start[0], start[1] - 9);
  dot(finish[0], finish[1], 4.5, INK, PALE);
  words(WORDS.mapFinish, finish[0], finish[1] - 9);
  // The cart: a ring.
  const [cartX, cartY] = fit.place(here.x, here.z);
  dot(cartX, cartY, 7, 'rgba(255, 255, 255, 0.25)', PALE);
  dot(cartX, cartY, 2.5, PALE, PALE);
  // The spot that was tapped: a target.
  if (map.target) {
    const [x, y] = spotAt(map.target.distance, map.target.detour);
    dot(x, y, 9, 'rgba(16, 24, 32, 0.55)', MARK);
    dot(x, y, 3, MARK, INK);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      pen.beginPath();
      pen.moveTo(x + dx * 9, y + dy * 9);
      pen.lineTo(x + dx * 15, y + dy * 15);
      pen.lineWidth = 2.5;
      pen.strokeStyle = MARK;
      pen.stroke();
    }
  }
}

// A tap on the map, at (x, y) on the screen: the nearest point of track.
function pickAt(x, y) {
  if (!map.fit) return;
  const box = element('op-map-canvas').getBoundingClientRect();
  const { main, detour } = map.data;
  const nearest = (points, first, last) => {
    let best = -1, far = Infinity;
    for (let i = first; i <= last; i++) {
      const away = Math.hypot(points[i * 2] - (x - box.left), points[i * 2 + 1] - (y - box.top));
      if (away < far) { far = away; best = i; }
    }
    return { index: best, far };
  };
  const onMain = nearest(map.main, firstPoint(main.from, main.spacing), lastPoint(main.to, main.spacing));
  let onSide = { index: -1, far: Infinity };
  if (detour) {
    const from = Math.ceil((detour.from - detour.leave) * detour.stretch / detour.spacing);
    const to = Math.floor((detour.to - detour.leave) * detour.stretch / detour.spacing);
    onSide = nearest(map.side, Math.max(0, from), Math.min(detour.count - 1, to));
  }
  if (onSide.index >= 0 && (onSide.far <= onMain.far || (onSide.far < DETOUR_TAP && onSide.far < onMain.far + DETOUR_FAVOR))) {
    map.target = { distance: detourMeters(detour, onSide.index), detour: true };
  } else if (onMain.index >= 0) {
    map.target = { distance: onMain.index * main.spacing, detour: false };
  }
  showTarget();
}

// Move the chosen spot a little way along the track it is on.
function nudge(meters) {
  if (!map.target) return;
  const { main, detour } = map.data;
  const from = map.target.detour ? detour.from : main.from, to = map.target.detour ? detour.to : main.to;
  map.target.distance = Math.max(from, Math.min(to, map.target.distance + meters));
  showTarget();
}

// Say where the chosen spot is, and draw it.
function showTarget() {
  const { zones, detour } = map.data, target = map.target;
  let text = WORDS.mapTitle;
  if (target) {
    let zone = 0;
    if (target.detour) zone = detour.zone;
    else zones.forEach((each, index) => { if (target.distance >= each.from) zone = index; });
    text = fillIn(WORDS.mapPlace, { zone: target.detour ? WORDS.mapDetour : zones[zone].name, distance: Math.round(target.distance) });
  }
  element('op-map-place').textContent = text;
  for (const id of ['op-map-go', 'op-map-less', 'op-map-more']) element(id).disabled = !target;
  drawMap();
}

// The key under the map: a square of each zone's color with its name, the
// side track's dashes, and the cart's ring.
function fillMapKey() {
  const key = element('op-map-key');
  key.textContent = '';
  const chip = (id, className, text, color) => {
    const node = document.createElement('span');
    if (id) node.id = id;
    node.className = 'op-chip ' + className;
    node.textContent = text;
    if (color) node.style.setProperty('--chip', color);
    key.append(node);
  };
  for (const zone of CONTENT.zones) chip('', 'op-chip-zone', zone.name, zone.color);
  chip('op-map-key-detour', 'op-chip-detour', WORDS.mapDetour, CONTENT.candy.badgeColor);
  chip('', 'op-chip-cart', WORDS.mapHere, '');
}

// =============================================================================
// The jetpack's buttons and keys
// =============================================================================
// Hold GO to fly forward, the two arrows to climb and to drop; steering turns
// the cart, as on the ride. LAND puts it down on the nearest track. With a
// keyboard: the up and down arrows (or W and S) fly forward and back, Space
// climbs, Shift drops, and L lands. This file only notes what is held;
// main.js reads admin.fly every frame and does the flying.
const FLY_KEYS = { ArrowUp: 'go', w: 'go', W: 'go', ArrowDown: 'back', s: 'back', S: 'back', ' ': 'up', Shift: 'down' };

function readFlight() {
  admin.fly.forward = (pressed.has('go') ? 1 : 0) - (pressed.has('back') ? 1 : 0);
  admin.fly.climb = (pressed.has('up') ? 1 : 0) - (pressed.has('down') ? 1 : 0);
  for (const [name, id] of [['go', 'fly-go'], ['up', 'fly-up'], ['down', 'fly-down']]) element(id).classList.toggle('down', pressed.has(name));
}

function watchFlyButton(id, name) {
  const node = element(id);
  node.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (node.setPointerCapture) {
      try { node.setPointerCapture(event.pointerId); } catch (error) { /* harmless */ }
    }
    pressed.add(name);
    readFlight();
  });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    node.addEventListener(kind, () => {
      pressed.delete(name);
      readFlight();
    });
  }
}

// Is the jetpack on, and the game not paused? (Only then do its keys do anything.)
const flying = () => !element('op-fly').classList.contains('hidden') && !element('game').classList.contains('paused');

// =============================================================================
// What main.js uses
// =============================================================================
export const admin = {
  // What the jetpack's buttons and keys ask for: forward 1, back -1 or
  // neither 0; climb 1, drop -1 or neither 0.
  fly: { forward: 0, climb: 0 },

  // Is one of this file's panels up? (While one is, main.js lets nothing
  // behind it be pressed from the keyboard.)
  get open() { return showing !== null; },
  get unlocked() { return unlocked; },

  // Fill in the words and wire everything up. `theHooks` is what main.js
  // does for the tools:
  //   canOpen()                    may the keypad open at this moment?
  //   opened()                     it is opening (main.js pauses the ride, if one is under way)
  //   status()                     { ride: is a ride under way that the three ride tools can act on?, flying: is the jetpack on? }
  //   invalid()                    Invalid attempt
  //   testEnd(won, extreme)        show the win (or lose) screen of the ordinary (or extreme) mode
  //   jetpack()                    take off, or (if flying) land
  //   land()                       the LAND button, or the L key
  //   map()                        the track, for the map (see "The map")
  //   teleport(distance, detour)   put the cart there
  //   candy(count)                 put this many candies in the jar
  init(theHooks) {
    hooks = theHooks;

    // The keypad.
    element('op-key-enter').textContent = WORDS.enter;
    element('op-key-clear').textContent = WORDS.clear;
    element('op-keypad-close').setAttribute('aria-label', WORDS.close);
    element('op-keys').addEventListener('click', (event) => {
      const key = event.target.closest ? event.target.closest('[data-key]') : null;
      if (key) press(key.dataset.key);
    });
    element('op-keypad-close').addEventListener('click', () => {
      // Shut without entering anything. From the code's keypad that simply
      // closes it; from the candy count's it goes back to the menu.
      if (pad.masked) closeAll();
      else openMenu();
    });

    // The menu.
    element('op-menu-title').textContent = WORDS.menuTitle;
    element('op-menu-note').textContent = WORDS.menuNote;
    element('op-ride-note').textContent = WORDS.needsRide;
    element('op-invalid').textContent = WORDS.invalid;
    element('op-win-label').textContent = WORDS.winScreen;
    element('op-lose-label').textContent = WORDS.loseScreen;
    for (const id of ['op-win-regular', 'op-lose-regular']) element(id).textContent = WORDS.regular;
    for (const id of ['op-win-extreme', 'op-lose-extreme']) element(id).textContent = WORDS.extreme;
    element('op-win-regular').setAttribute('aria-label', `${WORDS.winScreen}: ${WORDS.regular}`);
    element('op-win-extreme').setAttribute('aria-label', `${WORDS.winScreen}: ${WORDS.extreme}`);
    element('op-lose-regular').setAttribute('aria-label', `${WORDS.loseScreen}: ${WORDS.regular}`);
    element('op-lose-extreme').setAttribute('aria-label', `${WORDS.loseScreen}: ${WORDS.extreme}`);
    element('op-teleport').textContent = WORDS.teleport;
    element('op-candy').textContent = WORDS.candy;
    element('op-lock').textContent = WORDS.lock;
    element('op-close').setAttribute('aria-label', WORDS.close);
    const choose = (id, act) => element(id).addEventListener('click', act);
    choose('op-invalid', () => { closeAll(); hooks.invalid(); });
    choose('op-win-regular', () => { closeAll(); hooks.testEnd(true, false); });
    choose('op-win-extreme', () => { closeAll(); hooks.testEnd(true, true); });
    choose('op-lose-regular', () => { closeAll(); hooks.testEnd(false, false); });
    choose('op-lose-extreme', () => { closeAll(); hooks.testEnd(false, true); });
    choose('op-jetpack', () => { closeAll(); hooks.jetpack(); });
    choose('op-teleport', openMap);
    choose('op-candy', () => {
      openKeypad(WORDS.candyTitle, false, CANDY_DIGITS_MOST, (typed) => {
        if (typed === '') { openMenu(); return; }         // (nothing typed: nothing changes)
        closeAll();
        hooks.candy(Number(typed));
      });
    });
    choose('op-close', closeAll);                         // (the menu stays a short hold away…)
    choose('op-lock', () => { unlocked = false; closeAll(); });     // (…until this: the code is needed again)

    // The map.
    element('op-map-title').textContent = WORDS.teleport;
    element('op-map-go').textContent = WORDS.mapGo;
    element('op-map-back').textContent = WORDS.mapBack;
    element('op-map-less').textContent = `−${MAP_STEP} m`;
    element('op-map-more').textContent = `+${MAP_STEP} m`;
    fillMapKey();
    const canvas = element('op-map-canvas');
    canvas.addEventListener('pointerdown', (event) => {
      if (deaf()) return;
      event.preventDefault();
      pickAt(event.clientX, event.clientY);
    });
    choose('op-map-less', () => nudge(-MAP_STEP));
    choose('op-map-more', () => nudge(MAP_STEP));
    choose('op-map-back', openMenu);
    choose('op-map-go', () => {
      const target = map.target;
      if (!target) return;
      closeAll();
      hooks.teleport(target.distance, target.detour);
    });
    window.addEventListener('resize', drawMap);
    if (window.ResizeObserver) new window.ResizeObserver(drawMap).observe(canvas);

    // The jetpack's buttons.
    element('fly-go').textContent = WORDS.flyGo;
    element('fly-land').textContent = WORDS.flyLand;
    element('fly-up').setAttribute('aria-label', WORDS.flyUp);
    element('fly-down').setAttribute('aria-label', WORDS.flyDown);
    watchFlyButton('fly-go', 'go');
    watchFlyButton('fly-up', 'up');
    watchFlyButton('fly-down', 'down');
    choose('fly-land', () => hooks.land());
    window.addEventListener('blur', () => { pressed.clear(); readFlight(); });

    // The long press: the Score in the ride's corner, and every Sound button.
    watchHold(element('hud-score'));
    for (const button of document.querySelectorAll('.sound-button')) watchHold(button);
    // The finger that did the pressing lifts (or its press is called off):
    // from then, for a moment, nothing it lands on reacts.
    for (const kind of ['pointerup', 'pointercancel']) {
      document.addEventListener(kind, (event) => {
        if (event.pointerId !== held.pointer) return;
        held.pointer = null;
        held.down = false;
        held.until = performance.now() + AFTER_HOLD * 1000;
      }, true);
    }
    // Any NEW press means the old one is over, even if its end was never heard.
    document.addEventListener('pointerdown', () => { held.down = false; }, true);
    document.addEventListener('click', (event) => {
      if (!deaf()) return;
      event.stopImmediatePropagation();
      event.preventDefault();
    }, true);

    // Keys. While a panel is up, nothing else in the game hears the keyboard
    // (the arrows would steer, a number would jump zones in debug mode).
    // The keypad takes digits, Enter, Backspace (the last digit) and Delete
    // (everything); Escape shuts a panel, or goes back from the map.
    window.addEventListener('keydown', (event) => {
      if (showing) {
        event.stopImmediatePropagation();
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        let used = true;
        if (event.key === 'Escape') {
          if (showing === 'map' || (showing === 'keypad' && !pad.masked)) openMenu();
          else closeAll();
        } else if (showing === 'keypad' && /^[0-9]$/.test(event.key)) press(event.key);
        else if (showing === 'keypad' && event.key === 'Enter') { if (!event.repeat) press('enter'); }
        else if (showing === 'keypad' && event.key === 'Backspace') press('back');
        else if (showing === 'keypad' && event.key === 'Delete') press('clear');
        else used = false;
        if (used) event.preventDefault();
        return;
      }
      // The jetpack's keys (only while it is on).
      if (!flying() || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'l' || event.key === 'L') {
        event.preventDefault();
        if (!event.repeat) hooks.land();
      } else if (FLY_KEYS[event.key]) {
        event.preventDefault();
        pressed.add(FLY_KEYS[event.key]);
        readFlight();
      }
    }, true);
    window.addEventListener('keyup', (event) => {
      if (!FLY_KEYS[event.key]) return;
      pressed.delete(FLY_KEYS[event.key]);
      readFlight();
    }, true);
  },

  // The jetpack's four buttons: show them (the cart is flying), or take them away.
  showFly(visible) {
    setVisible(element('op-fly'), visible);
    element('game').classList.toggle('flying', visible);
    if (!visible) {
      pressed.clear();
      readFlight();
    }
  },

  fingerprintOf,                        // (for changing the code: see beside LOCK)
};
