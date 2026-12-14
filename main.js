// =============================================================================
// main.js — the game loop and the state machine
// File version: 15  (Do not change this line. index.html reads it, to tell you
//                    if an older copy of this file has been left on the site.)
// =============================================================================
// This is the conductor. It owns:
//
//   • the STATE MACHINE: which part of the experience we are in
//         title → how-to → countdown → riding → finished → (Play Again) → countdown …
//
//   • the GAME LOOP: about 60 times a second it
//         1. reads the steering       (input.js)
//         2. moves the cart along     (using the lookup table from track.js)
//         3. collects and collides    (items.js says what was touched, score.js keeps count)
//         4. shows the zone's fact    (on calm stretches of track)
//         5. places the camera        (first-person, rolling with the banking)
//         6. draws the picture        (Three.js)
//
//   • THE CANDY JAR: score.js keeps the rule; this file tells the HUD when a
//     candy drops in or spills, and decides at the finish line who has won.
//
//   • EXTREME MODE: a challenge the player may switch on between rides (the
//     explosive banner on the start screen, the switch on the end screen):
//     more candies to win, for the bigger prize (big candy, where an ordinary
//     win is small candy). The ride is harder: on the fast
//     finish every row of obstacles leaves one lane open (items.js lays out
//     that course), and in the library books fly off the shelves onto the
//     track (books.js). This file remembers the choice, picks the course as
//     each ride begins, and hands the choice to score.js. Extreme mode also
//     has two things the ordinary ride does not (both a joke, not history):
//
//       THE HIDDEN DETOUR (detour.js): a small side track that leaves the
//       main one beside the giant scale, with a pineapple halfway along it.
//       This file moves the cart onto it and off it again (see "The fork").
//
//       THE MONKEYS (monkeys.js): when the jar reaches the number in
//       score.js they swing in. A player who carries the pineapple gets a
//       few seconds to throw it by tapping fast; if they manage it the
//       monkeys go after the pineapple and the ride goes on, and if not (or
//       with no pineapple) the monkeys take all the salt and the jar is
//       stuck. This file runs that scene (see "The monkeys' scene").
//
//       THE CHASE FOR THE PINEAPPLE (cart.js draws the cart from outside):
//       once, somewhere between the pineapple and the foot of the big lift
//       hill before the tomb, the monkeys come for the pineapple itself.
//       The camera steps outside the cart; the player taps to save the
//       pineapple, which unlocks the Nitrogen Boost (three times the speed,
//       as far as that hill); if they are too slow the monkeys take it.
//       This file runs that scene too (see "The chase for the pineapple").
//
//   • THE LOOK AT THE TOMB: at the top of the lift hill the camera turns to the
//     tomb for a few seconds, then back to the track before the drop.
//
//   • THE FAST FINISH: when the camera turns back from the tomb, the cart
//     travels 1.5 times as fast, all the way to the finish line.
//
//   • THE MUSIC'S CUES: it tells audio.js what is happening ("the ride began",
//     "the camera is on the tomb", "the fast finish began", "the ride ended,
//     and it was won"). audio.js decides what to play.
//
//   • TURNING THE PHONE: the game plays with the phone upright or on its side.
//     It notices when the phone is turned mid-ride, pauses, and re-centers tilt.
//
//   • THE OPERATOR'S MENU (admin.js): tools for the person running the booth,
//     behind a code. This file does what they ask (see "The operator's
//     menu"), and marks every ride they touch TEST.
//
// Everything else lives in its own file: track.js (the track), items.js (gold,
// salt and obstacles), books.js (extreme mode's flying books), detour.js,
// pineapple.js, monkeys.js and cart.js (extreme mode's side track, pineapple
// and monkeys, and the cart as seen from outside), score.js (the scoring rules), zones.js (scenery and
// landmarks), sight.js (can the rider
// see what is coming?), input.js (steering), audio.js (music and sound
// effects), ui.js (screens and HUD), admin.js (the operator's menu),
// content.js (all words, colors and the names of the music files).
// =============================================================================

import * as THREE from 'three';
import { CONTENT } from './content.js';
import { TRACK, buildTrack, makeFrame, followSpeed, TrackView, MeshBuilder } from './track.js';
import { buildCourse, ItemView, OBSTACLE } from './items.js';
import { planBooks, BookView } from './books.js';
import { MonkeyView, PINEAPPLE_LANDS } from './monkeys.js';
import { planDetour, DetourView, DETOUR, DETOUR_MAX_SLIDE, DETOUR_ENTER_FROM, SCALE_STANDS } from './detour.js';
import { PineappleView, PINEAPPLE_FOOT } from './pineapple.js';
import { CartView, CART } from './cart.js';
import { Score, RULES, tally } from './score.js';
import { makeSight, checkSightLines, SIGHT_SECONDS, FAST_FINISH } from './sight.js';
import { Scenery, obstacleShapes } from './zones.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { admin } from './admin.js';

// Which version this is. It is no longer written on the start screen; to see
// it, add ?debug=1 to the page address and tap the readout in the corner: it
// is the first line.
const BUILD = 'update 11';
// A few words here would show small on the start screen, under Start (handy
// while testing a new version). Left empty, nothing is shown.
const BUILD_LABEL = '';

// --- Tuning: the numbers that shape how the ride feels -------------------------
const MAX_PIXEL_RATIO = 2;          // never draw more than 2x pixels (saves phone GPUs)
const VIEW_DISTANCE = 320;          // only the world within this many meters of the cart exists
const SCENERY_DENSITY = 1;          // 1 = all the scenery. (Stage E will lower this on slow phones.)
const FOG_START = 0.3;              // fog begins at 30% of the view distance…
const FOG_END = 0.95;               // …and hides everything by 95% of it

const EYE_HEIGHT = 1.9;             // camera height above the deck, meters
const LOOK_AHEAD = 9;               // the camera looks at a point this far down the track…
const LOOK_AHEAD_PER_SPEED = 0.22;  // …plus this many meters for every m/s of speed
const LOOK_AHEAD_FAST = 2.8;        // on the fast finish it looks this many times further down the track: at one and a half times the speed,
                                    //   2 seconds ahead is much further round a bend, and the camera has to turn into the bend to keep it in the picture
const LOOK_HEIGHT = 0;              // height of that point above the deck (lower = camera tips down more)

const SLIDE_SPEED = 11;             // sideways speed at full lean, meters per second
const MAX_SLIDE = TRACK.width / 2 - TRACK.railWidth - 0.9;   // how far from center the cart can slide
const SLOWEST_RIDE_SPEED = 6;       // the cart never crawls slower than this, so every ride finishes
const FINISH_BRAKING = 8;           // how hard the cart brakes after the finish line, m/s per second
const COUNTDOWN_SECONDS = 3;

const ROAD_AHEAD = [0.3, 2.2];      // seconds: messages keep off anything on the road that the cart will reach this soon (see keepMessagesOffRoad)
const ASIDE_SECONDS = 0.3;          // …and stay off for this long after the road behind them is clear, so they never flicker
const FACT_WAITS = 4.5;             // seconds: the opening steering hint (4 s) has the message panel to itself before the first fact
const FACT_SECONDS_MOST = 8;        // a fact banner stays until its calm stretch ends, but never longer than this
const FACT_NEEDS = 50;              // meters of calm stretch that must be left for a fact to be worth starting

const CART_NOSE = 1.5;              // the front of the cart is this far ahead of the rider's eye, meters
const HIT_SPEED_KEPT = 0.55;        // hitting an obstacle leaves the cart with this share of its speed
const HIT_GRACE = 0.7;              // seconds after a hit during which another obstacle does not count
const BOOK_SPEED_KEPT = 0.85;       // running into a flying book (extreme mode) costs less speed than an obstacle…
const BOOK_GRACE = 0.3;             // …and a shorter moment in which nothing else counts
const SHAKE_SECONDS = 0.4;          // how long the camera shakes after a hit
const SHAKE_SLIDE = 0.12;           // how far it shakes side to side, meters…
const SHAKE_ROLL = 0.03;            // …and how far it rocks, radians (about 2 degrees)
const SCALE_SETTLE = 9;             // how quickly the HUD's scale swings to a new position (higher = snappier)

// EXTREME MODE: the monkeys' scene (see "The monkeys' scene", further down).
const SLOW_MOTION = 0.02;           // "mega slow motion": during the scene the ride runs at this share of its speed
const ALERT_SECONDS = 1.3;          // the red alert shows for this long (then, for a player with the pineapple, the throwing game begins)
const SLOWS_OVER = 0.5;             // …and the ride slows down over this much of it
const THROW_WAITS = 1.5;            // the throwing game's clock starts with the player's first tap, or after this long: time to read the words
const CUT_SECONDS = 2.9;            // when the pineapple is thrown, the camera looks back at it and the monkeys for this long…
const MONKEYS_LEAVE_AT = 2.25;      // …and this far into that, the monkeys swing away with it
const PINEAPPLE_FLIES = 1.0;        // the pineapple's flight from the cart to the track behind takes this long
const PINEAPPLE_ARC = 4.5;          // …and rises this high on the way, meters
const LOOK_BACK = 13;               // the camera looks at the track this far behind the cart, meters…
const LOOK_BACK_UP = 3.4;           // …at this height above it
const RESUME_SECONDS = 0.7;         // afterwards the ride comes back up to speed over this long…
const SAFE_SECONDS = 1.2;           // …and nothing can hit the cart for this long (the player has only just got the steering back)
const AIM_SETTLES = 0.12;           // at the fork the camera swings from one track's view to the other's over about this long, seconds

// EXTREME MODE: the chase for the pineapple (see "The chase for the pineapple", further down).
// (How many taps save the pineapple, in how many seconds, and how fast the boost is, are in score.js.)
const CHASE = {
  earliest: 3,                      // it begins no sooner than this far past the pineapple, meters along the track, and no later than the foot of the lift hill…
  rejoin: [39, 6],                  // …but not from this far before the side track comes back onto the main track until this far after it has…
  keepsOff: 16,                     // …nor on a stretch where a fact is shown, or within this far before one: the scene would take the fact's place
  hillFrom: 0.05,                   // the lift hill "begins" where the track first climbs this steeply (5 in 100)…
  hillShortOf: 8,                   // …and "ends", for the boost, this far before the camera turns to the tomb
  swingUp: 2.6,                     // the monkeys swing up behind the cart for this long, seconds, while the camera steps outside and walks round to the front (OUTSIDE, below)…
  banner: 1.5,                      // …then SAVE THE PINEAPPLE shows for this long, and then the tapping game begins
  near: [0.45, 0.6, 0.97],          // how near the monkeys have come (0 = far behind, 1 = at the pineapple): as the words appear, as the tapping game begins, and as its clock runs out
  guard: 0.4,                       // once the button is unlocked it cannot be pressed for this long (a tap meant for the bar must not set it off)…
  goesOff: 3,                       // …and if nobody presses it, it goes off by itself after this long
  launch: 0.55,                     // the boost: the ride goes from slow motion to full boost over this long…
  cameraBack: 2.2,                  // …and the camera goes back round the cart and into it over this long (sooner, if the top of the lift hill comes sooner)
  roundBack: 0.6,                   // (the first this share of that is the walk back round the cart; stepping in begins at…
  stepsIn: 0.45,                    //  …this share of it)
  slowsOver: 40,                    // the boost lasts until the lift hill, whose first this-many meters slow the cart down again…
  runs: 120,                        // …but it always lasts at least this far, if the hill has room: so one set off at the foot of the hill carries on up it
  fades: 2,                         // how it fades over that stretch: 1 would be evenly; higher holds the speed longer and loses it nearer the end
  factReads: 5,                     // a fact that comes up during the boost stays this long, seconds, however fast its stretch of track goes by
  burst: 1.7,                       // the flames are this many times their steady size as they light
  takes: 0.5,                       // too slow: the first monkey has the pineapple this long after the clock ran out (monkeys.js swings it in in that time)…
  bites: [1.3, 2.0],                // …takes a bite of it at these moments…
  atMouth: [0.16, 0.3],             // (its hand is at its mouth from this long before each bite until this long after)
  flees: 2.6,                       // …they all begin to swing away at this one…
  cut: 2.85,                        // …and the camera cuts back to the cart at this one
  lostFor: 1.7,                     // YOU LOST THE PINEAPPLE shows for this long, and then the ride picks up speed again
  pineapple: 0.56,                  // on the cart the pineapple is drawn this share of its full size (the monkeys are smaller in this scene too: the camera is close)
  cartShows: 0.1,                   // the whole cart is drawn once the camera is this far out of it (0 = at the rider's eye, 1 = all the way out)…
  pineappleShows: 0.14,             // …and the pineapple on its back a little later: on its way out of the cart, and back in, the camera passes close by it
  lensClear: 5,                     // while the camera is outside the cart, gold and salt nearer to it than this are left out of the picture, meters
};
// The outside view. The camera stands on a circle round the cart. `round`
// says where on it, in degrees: 0 = straight behind the cart, 90 = at its
// right-hand side, 180 = straight ahead of it. `far` is how far from the cart
// it stands and `up` how high above the deck, meters; `look` is the point it
// looks at, measured from the cart: [to the right, up, forward].
//   • From BEHIND is the way out of the cart, and back in.
//   • From AHEAD it looks back over the cart, at the pineapple on its back
//     and the monkeys coming up behind. It gets there round one side of
//     the cart, and goes back the same way: the right-hand side on the side
//     track; on the main track, whichever side is nearer the middle of the
//     deck (so that it stays over the track, clear of the scenery).
const OUTSIDE = {
  behind: { round: 22, far: 7.2, up: 3.4, look: [0, 1.2, 0.8] },
  ahead: { round: 140, far: 6.4, up: 2.6, look: [0, 1.75, -1.8] },
  swerve: [1.4, 0.5],               // on its way out of the cart and back in, it swings this far to that side and this much higher, meters: round the pineapple on the cart's back, not through it
  out: 0.7,                         // stepping out of the cart takes this long, seconds…
  roundFrom: 0.45,                  // …the walk round to the front begins this long into the scene…
  roundFor: 1.3,                    // …and takes this long
};
const BOOST_FOV = 12;               // degrees of extra "zoom out" at full boost (none with reduced motion)
const BOOST_RATTLE = [0.3, 0.07];   // …and the camera rattles this much, as a share of the shake after a hit: as the boost is set off, and once it has settled (none with reduced motion)
const BOOST_LOOKS_AHEAD = 2;        // …and looks this many times further down the track

const MIN_HORIZONTAL_FOV = 58;      // degrees. On tall phone screens, guarantee this much side-to-side view
const MIN_VERTICAL_FOV = 62;        // degrees. On wide laptop screens, guarantee this much up-down view
const MAX_VERTICAL_FOV = 100;       // …but the up-down view goes no further than this, down to a screen as tall as TALLEST_SHAPE
const TALLEST_SHAPE = 360 / 800;    // width ÷ height. On a screen taller than this the picture grows taller still, rather than narrower:
                                    //   its side-to-side view never shrinks below what a screen of this shape gets (see fitToScreen)
const WIDEST_VERTICAL_FOV = 125;    // degrees: the very most, however tall the screen
const SPEED_FOV_BOOST = 7;          // degrees of extra "zoom out" at top speed, for a rush
const TOP_SPEED = 42;

// Camera motion. The reduced-motion numbers are used when the player (or their
// phone's accessibility setting) asks for less motion. With reduced motion the
// camera also does not shake when an obstacle is hit, and the view does not
// zoom out and in with speed. It is held at its widest instead. (Held at its
// narrowest, an upright phone's picture was too narrow on the sharpest bends:
// a few obstacles were still outside it two seconds ahead. sight.js found that.)
const MOTION = {
  full:    { bankRoll: 0.5,  leanRoll: 0.06, zoomWithSpeed: true },
  reduced: { bankRoll: 0.15, leanRoll: 0.01, zoomWithSpeed: false },
};

// The look at the tomb. As the cart comes over the top of the lift hill the
// camera turns away from the track and looks at the tomb, holds it, and turns
// back in time for the drop. (No obstacles stand anywhere near, and items.js
// leaves that stretch of track empty of gold and salt too: nothing lands on
// the scale while the player cannot see it.)
//   • WHEN it happens, and for how long, is in sight.js (LOOK_AWAY), because
//     the course needs to know as well as the camera.
//   • HOW FAR it turns depends on the shape of the screen. It turns, and tips
//     down, only as far as it takes to fit the whole tomb and its floating
//     label inside the picture. The narrow picture of an upright phone has to
//     turn a long way; the wide picture of a phone on its side, or a laptop,
//     already holds part of the tomb and turns much less.
//   • It also LEANS OUT. Seen from the seat, the track itself is in the way:
//     the deck hides the tomb all the way up the hill, however far the camera
//     turns. So for the look the camera moves across to the right-hand rail and
//     rises a little, like a rider standing up to look over the side. The cart
//     does not move: it stays in its lane.
const TOMB_LOOK_LEAN = 5.2;         // for the look, the eye moves to this far right of the middle of the deck, meters (the rail is at 5.5)…
const TOMB_LOOK_RISE = 1;           // …and this much higher, meters
// Where in the picture the tomb must fit. These are measured from the middle of
// the picture: 0 = the middle, 1 = the edge. (The HUD has the very top and the
// scale has the bottom, so the tomb is kept out of both.)
const LOOK_FITS_ACROSS = 0.9;       // no part of the tomb further out to either side than this
const LOOK_FITS_UP = 0.6;           // …or higher than this
const LOOK_FITS_DOWN = 0.6;         // …or lower than this
const LOOK_LABEL_UP = 0.12;         // the label only shows in the upper half of the picture (see zones.js): the point it floats from is kept at least this far above the middle

const PICTURE_EDGE = 0.98;          // for the sight check: "inside the picture" means inside this share of it (1 = to the very edge)

// --- World colors: every one of them comes from content.js ---------------------
const WORLD = CONTENT.world;
const SKY_HORIZON = new THREE.Color(WORLD.skyHorizon);
const SKY_TOP = new THREE.Color(WORLD.skyTop);
const GROUND_COLOR = new THREE.Color(WORLD.ground);

// The same colors again, ready for zones.js to paint its shapes with.
// (A few entries in content.js are lists of colors; those stay lists.)
const paints = {};
for (const [name, value] of Object.entries(WORLD)) {
  paints[name] = Array.isArray(value) ? value.map((hex) => new THREE.Color(hex)) : new THREE.Color(value);
}
// PAINT hands those colors out by name. Asking it for a color that content.js
// does not have stops the game with a plain message, instead of a puzzling
// error much later. (That happens if an older content.js is left on the site.)
const PAINT = new Proxy(paints, {
  get(colors, name) {
    if (typeof name === 'string' && !(name in colors)) {
      throw new Error(`content.js has no world color named "${name}". Make sure the newest content.js is uploaded.`);
    }
    return colors[name];
  },
});

// Settings the player will be able to change in Stage E.
const settings = {
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

// Add ?debug=1 to the page address for a live readout and zone-skip keys (1, 2, 3).
const DEBUG = new URLSearchParams(window.location.search).has('debug');

// Does index.html go with these files? index.html says which version it is
// (and checks every other file in the same way: see its "safety net"). If the
// site still has an older index.html, say so in plain words now, rather than
// failing later with a puzzling error about something missing from the page.
const PAGE_NEEDED = 15;
if (!(window.__pageVersion >= PAGE_NEEDED)) {
  throw new Error('index.html is from an older stage. Upload the newest index.html to the same folder as the other files, then refresh the page.');
}

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smoothStep = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };   // eases 0→1

// =============================================================================
// Renderer, scene, camera
// =============================================================================
const canvas = document.getElementById('scene');

const renderer = new THREE.WebGLRenderer({
  canvas,
  // Smooth edges only where pixels are big enough to need it. Dense phone
  // screens skip it, which is a real speed-up on older phones.
  antialias: window.devicePixelRatio < 2,
  powerPreference: 'high-performance',
});

const scene = new THREE.Scene();
scene.background = SKY_HORIZON;
// Fog fades distant things into the sky color, which hides the edge of the
// streamed world and is very cheap to draw.
scene.fog = new THREE.Fog(SKY_HORIZON, VIEW_DISTANCE * FOG_START, VIEW_DISTANCE * FOG_END);

const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 800);

// Two cheap lights and no shadows: a soft light from the whole sky, plus a sun
// so faces pointing different ways get different shades (the low-poly look).
scene.add(new THREE.HemisphereLight(WORLD.skylight, WORLD.groundlight, 2.0));
const sun = new THREE.DirectionalLight(WORLD.sunlight, 1.7);
sun.position.set(-0.6, 1, 0.35);
scene.add(sun);

// --- Sky: a big dome around the camera, shaded from horizon to zenith ----------
const sky = buildSky();
scene.add(sky);

function buildSky() {
  const geometry = new THREE.SphereGeometry(300, 20, 10);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const height = clamp(positions.getY(i) / 300, 0, 1);       // 0 at the horizon, 1 straight up
    color.copy(SKY_HORIZON).lerp(SKY_TOP, Math.pow(height, 0.7));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,          // we look at it from the inside
    fog: false,
    depthWrite: false,             // it is a backdrop: everything else draws over it
  });
  const dome = new THREE.Mesh(geometry, material);
  dome.renderOrder = -3;           // paint it first of all (the full order is listed in zones.js)
  dome.frustumCulled = false;
  return dome;
}

// --- Ground: one big flat disc that follows the cart ---------------------------
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(VIEW_DISTANCE * 1.5, 24).rotateX(-Math.PI / 2),
  new THREE.MeshLambertMaterial({ color: GROUND_COLOR }),
);
scene.add(ground);

// --- The front of the cart, seen at the bottom of the screen -------------------
// It is attached to "the view from the cart": where the rider's eye is, facing
// the way the cart is going. Nearly always that is exactly where the camera
// is, so the hood sits in the same place on screen. (The one exception is the
// look at the tomb, when the camera leans out and turns away: the hood stays
// with the cart, and slides out of the picture until the camera comes back.)
// It tips a little when you lean, which shows the steering is being heard.
const HOOD_DISTANCE = 1.55;         // how far in front of the eye its front edge sits
const HOOD_PEEK = 0.76;             // how far down the screen its front edge appears (1 = bottom edge)
const hood = buildHood();
hood.renderOrder = 3;               // painted last of all: nothing in the world may cover it (the full order is listed in zones.js)
const cartView = new THREE.Group(); // the view from the cart; placeCamera moves it every frame
cartView.matrixAutoUpdate = false;
cartView.add(hood);
scene.add(cartView);

function buildHood() {
  const builder = new MeshBuilder();
  const panel = new THREE.Color(WORLD.cartPanel);
  const lip = new THREE.Color(WORLD.cartTrim);
  const point = (x, y, z) => new THREE.Vector3(x, y, z);
  // Seen from above the hood is a trapezoid: wide near the rider, narrower at
  // the nose, with a bright border. (x = sideways, z = negative going away
  // from the eye; everything is flat at height 0.)
  const NOSE = -HOOD_DISTANCE, REAR = -0.25;
  const NOSE_HALF = 0.55, REAR_HALF = 1.0;      // half-widths at the nose and at the rear
  const BORDER = 0.05;
  const outerRearLeft = point(-REAR_HALF, 0, REAR), outerRearRight = point(REAR_HALF, 0, REAR);
  const outerNoseLeft = point(-NOSE_HALF, 0, NOSE), outerNoseRight = point(NOSE_HALF, 0, NOSE);
  const innerRearLeft = point(-REAR_HALF + BORDER, 0, REAR), innerRearRight = point(REAR_HALF - BORDER, 0, REAR);
  const innerNoseLeft = point(-NOSE_HALF + BORDER, 0, NOSE + BORDER), innerNoseRight = point(NOSE_HALF - BORDER, 0, NOSE + BORDER);
  builder.quad(innerRearLeft, innerRearRight, innerNoseRight, innerNoseLeft, panel);     // the panel
  builder.quad(innerNoseLeft, innerNoseRight, outerNoseRight, outerNoseLeft, lip);       // border across the nose
  builder.quad(outerRearLeft, innerRearLeft, innerNoseLeft, outerNoseLeft, lip);         // border down the left edge
  builder.quad(innerRearRight, outerRearRight, outerNoseRight, innerNoseRight, lip);     // border down the right edge
  const mesh = new THREE.Mesh(builder.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.frustumCulled = false;
  return mesh;
}

// --- The whole cart, for the one scene that is seen from outside it ------------
// (Extreme mode's chase for the pineapple: cart.js. It is hidden the rest of
// the time; while it shows, the hood above is hidden.)
const cartModel = new CartView(scene, {
  panel: new THREE.Color(WORLD.cartPanel),
  trim: new THREE.Color(WORLD.cartTrim),
  seat: new THREE.Color(needed('cartSeat')),
  wheel: new THREE.Color(needed('cartWheel')),
  pipe: new THREE.Color(needed('cartPipe')),
  flame: needed('flame').map((hex) => new THREE.Color(hex)),
});
// (A color the newest content.js has, and an older one would not.)
function needed(name) {
  if (!(name in WORLD)) throw new Error(`content.js has no world color named "${name}". Make sure the newest content.js is uploaded.`);
  return WORLD[name];
}

// =============================================================================
// The track
// =============================================================================
const track = buildTrack();

// content.js and track.js must describe the same zones. If a zone is ever added
// or removed in one file but not the other, stop right here with a clear
// message (the safety net in index.html shows it) instead of failing mid-ride.
if (CONTENT.zones.length !== track.zoneStart.length) {
  throw new Error(`track.js has ${track.zoneStart.length} zones but content.js lists ${CONTENT.zones.length}. They must match.`);
}

// EXTREME MODE'S HIDDEN DETOUR (detour.js): where the small side track runs.
// It is worked out here, before anything is drawn, because the main track
// needs to know where its curb opens for it and the scenery where to keep
// out of its way. (It is only shown, and can only be ridden, in extreme mode.)
const detour = planDetour(track);

const trackView = new TrackView(scene, track, {
  rails: CONTENT.zones.map((zone) => zone.color),
  deck: WORLD.trackDeck,
  underside: WORLD.trackUnderside,
  pillar: WORLD.trackPillar,
  line: WORLD.trackLine,
}, detour.openRight);

// =============================================================================
// Gold, salt and obstacles
// =============================================================================
// "Can the rider see what is coming?" (sight.js). It is told how the rider sits
// in the cart, so its answers match what the camera really shows.
const sight = makeSight(track, {
  eyeHeight: EYE_HEIGHT,
  cartNose: CART_NOSE,
  maxSlide: MAX_SLIDE,
  slowestSpeed: SLOWEST_RIDE_SPEED,
}, OBSTACLE);

// Where everything sits; the same for every player. There are two layouts:
// the ordinary one, and EXTREME MODE's, which is the same except that on the
// fast finish every row of obstacles leaves only one lane open (items.js).
// `course` is the one in use: resetRide picks it as each ride begins.
const ordinaryCourse = buildCourse(track, sight);
const extremeCourse = buildCourse(track, sight, true);
let course = ordinaryCourse;
const itemView = new ItemView(scene, course, {
  gold: CONTENT.pickups.gold.color,
  salt: CONTENT.pickups.salt.color,
  hazard: CONTENT.hazard.color,
}, obstacleShapes(OBSTACLE, new THREE.Color(CONTENT.hazard.color), PAINT));
const score = new Score();

// The detour's own gold and salt: exactly as much as the stretch of main track
// it skips (detour.js counts it from the course). ItemView draws them with
// the rest, during extreme rides (resetRide hands them over).
detour.layItems(extremeCourse);
const detourView = new DetourView(scene, detour, {
  deck: PAINT.detourDeck,
  side: PAINT.detourSide,
  post: PAINT.detourPost,
  spray: PAINT.spray,
});
// …and the pineapple that floats halfway along it (pineapple.js).
const pineappleView = new PineappleView(scene, { body: PAINT.pineapple, leaf: PAINT.pineappleLeaf, flesh: PAINT.pineappleFlesh });
pineappleView.place(detour.pineapple.position, detour.pineapple.up);

// EXTREME MODE ONLY: books that fly off the library's shelves and land on the
// track (books.js). Where and when is worked out once, here, from the course.
const books = new BookView(scene, track, planBooks(track, ordinaryCourse, { maxSlide: MAX_SLIDE, slideSpeed: SLIDE_SPEED }), CONTENT.world.books, CONTENT.hazard.color);
books.onLaunch = () => audio.effect('bookFlies');     // a whoosh as each one leaves its shelf: a warning for the ears as well as the eyes

// Extreme mode's monkeys (monkeys.js): they swing in on green branches when
// the jar reaches RULES.extreme.monkeysAt, and go after a thrown pineapple,
// or carry off the salt.
const monkeys = new MonkeyView(scene, track, {
  fur: PAINT.monkeyFur,
  face: PAINT.monkeyFace,
  branch: PAINT.branch,
  leaves: PAINT.leaf,
  salt: new THREE.Color(CONTENT.pickups.salt.color),
});

// THE FORK. Which track is the cart on? `road` is the one it is riding: the
// main track, or the detour. Both answer frameAt(distance) in the same way,
// with `distance` counted along the MAIN track (detour.js explains), so the
// rest of the game never needs to ask which it is. On the detour, ride.slide
// is measured from the detour's own middle.
let road = track;
let onDetour = false;
const aimShift = new THREE.Vector3();       // just after the fork: how far the camera's aim still has to swing (see takeDetour)

// THE MONKEYS' SCENE: where it has got to (see "The monkeys' scene").
const monkeyScene = {
  phase: 'none',                    // 'none', 'alert', 'throw', 'thrown' or 'resume'
  clock: 0,                         // seconds since this phase began
  taps: 0,                          // taps so far in the throwing game
  ticking: false,                   // has its clock started?
  left: 0,                          // …and the seconds left on it
  timeScale: 1,                     // how fast the ride is running: 1, or SLOW_MOTION during the scene
  left2: false,                     // (thrown) have the monkeys been told to leave?
  from: new THREE.Vector3(),        // the thrown pineapple's flight: from here…
  to: new THREE.Vector3(),          // …to here
  up: new THREE.Vector3(0, 1, 0),
  hand: new THREE.Vector3(),
};
// While the alert shows, the throwing game is up, or the camera is looking
// back, the cart steers nowhere, collects nothing and can hit nothing.
const monkeysHold = () => monkeyScene.phase === 'alert' || monkeyScene.phase === 'throw' || monkeyScene.phase === 'thrown';

// THE CHASE FOR THE PINEAPPLE: where it has got to (see "The chase for the pineapple").
const pursuit = {
  armed: false,                     // the pineapple has been picked up, and the chase is still to come this ride
  at: 0,                            // where it begins, meters along the main track (drawn at random as the pineapple is picked up)…
  latest: 0,                        // …and the last place it could have begun
  forceAt: null,                    // (for tests: a number here is used in place of the random one)
  phase: 'none',                    // 'none', 'approach', 'banner', 'taps', 'unlocked', 'boost', 'grab', 'lost' or 'resume'
  clock: 0,                         // seconds since this phase began
  taps: 0,                          // taps so far in the tapping game
  ticking: false,                   // has its clock started?
  left: 0,                          // …and the seconds left on it
  timeScale: 1,                     // how fast the ride is running: 1, SLOW_MOTION during the scene, up to RULES.extreme.boost after it
  outside: 0,                       // how far out of the cart the camera is: 0 (at the rider's eye) to 1 (the outside view)
  round: 0,                         // …and where the outside view is: 0 (behind the cart) to 1 (ahead of it, looking back)
  near: 0,                          // how near the monkeys have come: 0 (far behind) to 1 (at the pineapple)
  fire: 0,                          // the exhaust flames: 0 = none, 1 = burning steadily, more as they light
  side: 1,                          // which side of the cart the outside view is on: 1 = its right, -1 = its left
  boostAt: 0,                       // where the boost was set off…
  fadesFrom: 0,                     // …where it begins to fade (the foot of the lift hill, or where it was set off if that is further on)…
  fadesTo: 0,                       // …and where it is over
  bites: 0,                         // bites the monkeys have taken out of the pineapple
  fled: -1,                         // seconds since the monkeys began to swing away with it (-1 = not yet)
};
// While the monkeys close in, the tapping game is up, the button waits, or
// the monkeys are at the pineapple, the cart steers nowhere. (It still
// collects the gold and salt it rolls into: it is crawling along its own
// lane. An obstacle it rolls into simply goes.)
const chaseHolds = () => pursuit.phase === 'approach' || pursuit.phase === 'banner' || pursuit.phase === 'taps' || pursuit.phase === 'unlocked' || pursuit.phase === 'grab' || pursuit.phase === 'lost';
const sceneHolds = () => monkeysHold() || chaseHolds();

// =============================================================================
// Scenery and landmarks
// =============================================================================
// zones.js builds everything that gives each zone its look, and keeps it out
// of the rider's lines of sight (it asks `sight` where those are).
const scenery = new Scenery(scene, track, sight, {
  colors: PAINT,
  labels: CONTENT.zones.map((zone) => zone.landmark),
  keepsOut: (x, z, radius, top) => detour.keepsOut(x, z, radius, top),      // nothing may stand in the way of extreme mode's detour
});
// The detour is fitted by hand to run through the giant scale (detour.js). If
// the scale ever stands somewhere else (the track was reshaped), say so.
{
  const scale = scenery.landmarks[1];
  if (scale && Math.hypot(scale.x - SCALE_STANDS.x, scale.z - SCALE_STANDS.z) > 1) {
    console.warn(`detour.js expects the giant scale at ${SCALE_STANDS.x}, ${SCALE_STANDS.z}, but it stands at ${scale.x.toFixed(1)}, ${scale.z.toFixed(1)}: refit the detour.`);
  }
}

// How much gold and salt the whole ride holds (shown on the end screen). It is
// counted afresh as each ride begins (resetRide), because the extreme course
// does not hold exactly what the ordinary one does.
const available = { gold: 0, salt: 0 };
function countAvailable() {
  available.gold = 0;
  available.salt = 0;
  for (const holds of course.totals) {  // one entry per zone: how much that zone holds
    available.gold += holds.gold;
    available.salt += holds.salt;
  }
}
countAvailable();

// =============================================================================
// Fact banners
// =============================================================================
// Each zone's facts are shown on that zone's calm stretches of track (track.js
// marks them; no obstacles ever stand on one): the first fact on the zone's
// first calm stretch, the second on its second. Find those stretches now.
const factStops = [];                   // for each fact: { zone, text, source, from, to } (meters along the track) and whether it has been shown this ride
{
  const stretches = [];                 // every calm stretch before the finish line: { zone, from, to }
  let open = null;                      // the stretch being walked along
  for (let i = 0; i <= track.count; i++) {
    const distance = i * track.spacing;
    const calm = i < track.count && track.calm[i] === 1 && distance < track.finishDistance;
    if (open && (!calm || track.zone[i] !== open.zone)) {     // it ends here (a stretch never runs on into the next zone)
      stretches.push({ zone: open.zone, from: open.from, to: distance });
      open = null;
    }
    if (calm && !open) open = { zone: track.zone[i], from: distance };
  }
  CONTENT.zones.forEach((zone, zoneIndex) => {
    const calmHere = stretches.filter((stretch) => stretch.zone === zoneIndex);
    zone.facts.forEach((fact, factIndex) => {
      // content.js and track.js must agree here too. Say so plainly if they do not.
      if (!calmHere[factIndex]) {
        throw new Error(`content.js has ${zone.facts.length} facts for zone ${zoneIndex + 1}, but track.js gives that zone ${calmHere.length} calm stretch(es). Each fact needs a calm stretch to be shown on.`);
      }
      factStops.push({ zone: zoneIndex, text: fact.text, source: fact.source, from: calmHere[factIndex].from, to: calmHere[factIndex].to, shown: false });
    });
  });
}
// THE LAST ZONE IS DIFFERENT. After the look at the tomb the cart travels 1.5
// times as fast (the fast finish), and nobody could read a banner at that
// speed. So that zone's facts are all shown before the speed-up, on the lift
// hill, where there is nothing to dodge: the last of them while the camera
// looks at the tomb, and the ones before it share the climb up to that look.
// (With two facts: the first on the way up, the second while looking at the
// tomb, which is what it is about.)
const fastZone = track.zone[Math.floor(sight.fastFrom / track.spacing)];      // the zone the fast finish is in (the last one)
{
  const stops = factStops.filter((stop) => stop.zone === fastZone);
  const look = sight.lookAway;          // where the camera looks at the tomb: from look.begins to look.ends
  const climbFrom = track.zoneStart[fastZone], climbTo = look.begins;
  stops.forEach((stop, index) => {
    const last = index === stops.length - 1;
    stop.from = last ? look.begins : climbFrom + (climbTo - climbFrom) * index / (stops.length - 1);
    stop.to = last ? look.ends : climbFrom + (climbTo - climbFrom) * (index + 1) / (stops.length - 1);
    stop.wholeStretch = true;           // short stretches: the banner may start anywhere on them (see showFacts)
  });
}
const FAST_ZONE_BONUS_SECONDS = 3;      // the bonus message as that zone begins is kept short, so that on a very small screen
                                        //   (where the bonus and the fact take turns) the first fact still has time to be read
let factShowing = null;                 // the fact stop whose banner is up, if any
let factShownFor = 0;                   // seconds it has been up
let factReadFor = 0;                    // …and the least it must stay up, seconds (0, but for a fact that came up during extreme mode's Nitrogen Boost)

// =============================================================================
// The look at the tomb: where it happens, and what must fit in the picture
// =============================================================================
// (What the look IS is explained beside TOMB_LOOK_LEAN at the top of this
// file; the camera work is in turnToTomb below.) sight.js says where along the
// track it happens, in meters: the camera
//   begins to turn at `begins`, has the tomb in the picture from `full`,
//   starts to turn back at `eases` and faces forward again by `ends`.
// zones.js says what has to fit in the picture.
const tombLook = {
  ...sight.lookAway,                    // begins, full, eases, ends (and clearTo: how far the track is kept empty of gold and salt)
  outline: scenery.tombLook.outline,    // the corners of the tomb: x, y, z, x, y, z, …
  label: scenery.tombLook.label,        // the point its label floats from: [x, y, z]
};

// THE LIFT HILL: the long climb beside the Tomb of Askia that the look at
// the tomb crowns. Extreme mode's chase for the pineapple needs to know
// where it begins and ends: the chase happens before it, and the Nitrogen
// Boost is over on it (see "The chase for the pineapple").
const liftHill = { foot: track.zoneStart[fastZone], top: tombLook.begins - CHASE.hillShortOf };
{
  const frame = makeFrame();
  for (let distance = track.zoneStart[fastZone] - 80; distance < tombLook.begins; distance += 1) {
    if (track.frameAt(distance, frame).tangent.y >= CHASE.hillFrom) {
      liftHill.foot = distance;
      break;
    }
  }
}

// =============================================================================
// Game state
// =============================================================================
// 'title'     the start screen is showing, cart parked at the station
// 'starting'  Start was tapped; waiting for the iPhone motion prompt to be answered
// 'howto'     the how-to screen is showing
// 'countdown' 3-2-1
// 'riding'    the ride itself
// 'finished'  the cart crossed the finish line; the end screen is showing
// 'void'      the operator declared the ride invalid (admin.js); the "Invalid attempt" screen is showing
let state = 'title';
let paused = false;                 // true while the "Paused" screen is up
let turnedWhilePlaying = false;     // true if the phone was turned since tilt was last centered (see "Turning the phone")
let countdownLeft = 0;
let countdownShown = 0;
let worldTime = 0;                  // seconds the world has been running (spins the gold and salt)
let hitGrace = 0;                   // seconds left in which another obstacle does not count
let shakeLeft = 0;                  // seconds of camera shake left
let scaleShown = 0;                 // the tilt the HUD's scale is showing; it swings toward the real tilt
let jarWasFull = false;             // has the candy jar reached the winning number yet this ride? (it is celebrated once)
let startedOnce = false;            // has Start been tapped on this visit? (That tap asks for the tilt sensor and shows the how-to screen.)
let extremeChosen = false;          // EXTREME MODE: is it switched on for the next ride? (The banner on the start screen and the switch on the end screen change it; a ride under way keeps the mode it began in.)
let roadIndex = 0;                  // the first thing on the track that the cart has not yet passed (see keepMessagesOffRoad)
let asideLeft = 0;                  // seconds the message panel must still keep out of the way
const cued = { look: false, fast: false };     // which of the music's two mid-ride cues have been given this ride (see cueMusic)

const ride = {
  distance: track.startDistance,    // meters travelled along the track
  speed: 0,                         // meters per second, on the cart's own clock (see "The fast finish" in update)
  pace: 1,                          // how fast that clock is running: 1, or up to 1.5 on the fast finish. The ground goes by at speed × pace
  slide: 0,                         // sideways position on the deck: 0 = center, + = right
  zone: -1,                         // which zone the cart is in (0 = the first; -1 = not riding yet)
  time: 0,                          // seconds since the ride began
  zoneBeganAt: [],                  // the ride time at which each zone was entered
};

// Reusable scratch objects, so the game loop never creates garbage.
const here = makeFrame();
const ahead = makeFrame();
const eye = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const cameraUp = new THREE.Vector3();
const gaze = new THREE.Vector3();
const facing = new THREE.Quaternion();          // which way the camera is turned
const tombFacing = new THREE.Quaternion();      // …and which way it turns to look at the tomb
const outsideFacing = new THREE.Quaternion();   // …and which way it faces from outside the cart (extreme mode's chase for the pineapple)
const turning = new THREE.Matrix4();
const basisRight = new THREE.Vector3(), basisUp = new THREE.Vector3(), basisBack = new THREE.Vector3();
const cartEye = new THREE.Vector3();            // the view from the cart: where the rider's eye is…
const cartFacing = new THREE.Quaternion();      // …and which way the cart is facing

function resetRide() {
  ride.distance = track.startDistance;
  ride.speed = 0;
  ride.pace = 1;
  ride.slide = 0;
  ride.zone = -1;
  ride.time = 0;
  ride.zoneBeganAt = [];
  hitGrace = 0;
  shakeLeft = 0;
  scaleShown = 0;
  jarWasFull = false;
  roadIndex = 0;
  asideLeft = 0;
  cued.look = false;
  cued.fast = false;
  course = extremeChosen ? extremeCourse : ordinaryCourse;      // the ride's mode (ordinary or extreme) is settled here: its course…
  itemView.course = course;
  countAvailable();                   // (how much gold and salt this course holds, for the end screen)
  course.reset();                     // put every piece of gold, salt and every obstacle back
  books.reset();                      // …every flying book back on its shelf (they only fly in extreme mode)…
  monkeys.reset();                    // …every monkey away, and no salt stolen…
  for (const item of extremeCourse.items) item.stolen = false;
  // …and extreme mode's detour: open and in sight for an extreme ride, shut
  // and out of sight for an ordinary one; its gold, salt and pineapple back.
  road = track;
  onDetour = false;
  aimShift.set(0, 0, 0);
  detour.reset();
  detourView.shown = extremeChosen;
  trackView.openGaps(extremeChosen);
  itemView.extra = extremeChosen ? detour.items : [];
  pineappleView.waits = extremeChosen;
  pineappleView.land();
  monkeyScene.phase = 'none';
  monkeyScene.timeScale = 1;
  stopChase();
  ui.setPineapple(false);
  ui.showAlarm(false);
  ui.showThrow(false);
  // …and the operator's menu (admin.js): a new ride is a real ride again, on the track.
  testRide = false;
  ui.setTest(false);
  fly.on = false;
  admin.showFly(false);
  score.reset(course.totals[0], extremeChosen);     // …and its score: 0, streak 0, empty scale, empty candy jar
  for (const stop of factStops) stop.shown = false;     // every fact is there to be shown again
  factShowing = null;
  ui.hideMessages();
  ui.setProgress(0);
  ui.emptyJar();                      // the HUD's jar starts again from nothing (without a spill)
  showScore();
}

// Copy the score, the streak, the scale and the candy jar to the HUD.
function showScore() {
  ui.setScore(score.total);
  ui.setStreak(score.multiplier, score.stepProgress);
  ui.setScale(scaleShown, score.pranked ? 'prank' : score.heavy);     // heavy: null while the scale is level, or 'gold' / 'salt' ('prank': gold, for good, once extreme mode's monkeys have taken the salt)
  ui.setJar(score.jar);                       // (the HUD notices by itself when a candy went in or some spilled)
}

// =============================================================================
// State changes
// =============================================================================

// Start button tapped.
ui.onStart = async () => {
  if (state !== 'title' || admin.open) return;      // (admin.open: one of the operator's panels is up, and nothing behind it may be pressed)
  state = 'starting';               // ignore double taps while the permission prompt is open
  startedOnce = true;

  // 1. Ask for the motion sensor FIRST, if the player chose to steer by
  //    tilting (the start screen's "Tilt | Buttons"). iPhones only allow
  //    this directly inside a tap, before anything else happens. With the
  //    buttons chosen, the sensor is not asked for at all.
  const tiltRequest = input.choice === 'tilt' ? input.requestTilt() : null;
  // 2. Sound, too, may only be started from inside a tap. (If the player has
  //    switched sound on, this makes sure the phone's sound system is awake.)
  audio.wake();
  // 3. Keep the screen from dimming while nobody is touching it.
  keepScreenAwake();

  ui.hideStart();
  try {
    await tiltRequest;              // on iPhone: wait for the player to answer the prompt
  } catch (error) {
    // Whatever went wrong with the sensor, the ride still starts: the buttons and the keys work.
  }
  // 4. Explain the game. (By now the steering method is known, or will be in
  //    a moment, so the how-to screen can show the right steering tip.)
  state = 'howto';
  ui.showHowTo(true);
};

// The button on the how-to screen.
ui.onGo = () => {
  if (state !== 'howto' || admin.open) return;
  audio.wake();
  ui.showHowTo(false);
  beginCountdown();
};

ui.onPlayAgain = () => {
  if (state !== 'finished' || admin.open) return;
  audio.wake();
  ui.showEnd(false);
  if (!startedOnce) {
    // No ride has begun on this visit: the end screen that is up was shown
    // from the operator's menu, straight from the start screen. So go back
    // there, and let Start do its work (the tilt sensor, the how-to screen).
    state = 'title';
    audio.rideStops();
    resetRide();
    ui.showStart();
    draw();
    return;
  }
  keepScreenAwake();
  beginCountdown();
};

// EXTREME MODE. The explosive banner on the start screen, or the Extreme
// switch on the end screen, was tapped: switch the mode on, or off again, for
// the next ride. (Only between rides. The ride itself is the same; what
// changes is how many candies win (RULES.extreme in score.js) and which prize
// a win earns (big candy, not small: the words are in content.js).) The choice is not remembered from one visit to
// the next: every visit begins in the ordinary mode.
ui.onExtreme = () => {
  if ((state !== 'title' && state !== 'finished') || admin.open) return;
  extremeChosen = !extremeChosen;
  ui.setExtreme(extremeChosen, true);                     // true: just switched, so the banner goes off with a flash
  audio.effectOnTap(extremeChosen ? 'boom' : 'fizzle');   // (if sound is on: an explosion, or a little sigh)
};

// A Sound button was tapped (there is one on the start screen, one in the
// ride's HUD, one on the Paused screen and one on the end screen): switch
// sound on or off. Whether sound starts on is set in content.js (it does); the
// player's own choice is remembered on this device.
ui.onSound = () => {
  if (admin.open) return;
  audio.setOn(!audio.on);             // (inside the tap, as phones require)
  ui.setSound(audio.on);
};

function beginCountdown() {
  resetRide();
  state = 'countdown';
  audio.rideBegins();                 // the slow song, from the top
  if (extremeChosen) audio.prankSoon();     // (extreme mode: have the monkeys' call ready, in case the jar gets that far)
  restartCountdown();

  // Is the page hidden at this moment (the player switched apps while a screen
  // was up)? Then do not start counting: pause, and wait for Continue.
  if (document.hidden) pauseRide();
}

function restartCountdown() {
  countdownLeft = COUNTDOWN_SECONDS;
  countdownShown = COUNTDOWN_SECONDS;
  ui.showCountdown(countdownShown);
  ui.showGoal();                      // the sign beside the candy jar: how many candies win this ride (it goes when the countdown does)
  audio.effect('count');
}

function startRide() {
  // However the phone is being held at this instant becomes "straight".
  input.calibrate();
  turnedWhilePlaying = false;
  state = 'riding';
  audio.effect('go');
  ui.hideCountdown();
  ui.showHud(true);
  ui.showSteeringHint();              // the first fact waits until this hint has gone (FACT_WAITS)
}

function finishRide() {
  state = 'finished';
  score.finishZone(ride.zone);        // the last zone's bonuses go straight into the final score
  const won = score.jarFull;          // THE WIN RULE: is the candy jar full, here at the finish line?
  if (!testRide) tally.add(score.jar, score.extreme);     // remembered on this device, for tuning (see the bottom of score.js). (Not a ride the operator's tools touched: its jar says nothing)
  audio.rideEnds(won);                // the song fades out; the winning or the losing clip plays
  ui.showHud(false);
  ui.hideMessages();
  ui.showAlarm(false);                // (extreme mode's alert and throwing game, if the finish line came in the middle of them)
  ui.showThrow(false);
  pineappleView.land();
  monkeyScene.phase = 'none';
  monkeyScene.timeScale = 1;
  stopChase();
  factShowing = null;
  ui.showEnd(true, {
    test: testRide,                   // (the operator's tools were used on this ride: its end screen is stamped TEST)
    won,
    jar: score.jar,
    extreme: score.extreme,           // was this ride in extreme mode? (it needed more candies, and a win is worth more)
    tip: won ? null : score.tip,      // for a player who did not win: 'gold', 'salt', 'crash' or 'more'; after an extreme ride also 'extreme', 'noPineapple', 'lostPineapple' or 'tooSlow'
    total: score.total,
    pickupPoints: score.pickupPoints,
    balancePoints: score.balancePoints,
    cleanPoints: score.cleanPoints,
    gold: score.collected.gold,
    goldAvailable: available.gold,
    salt: score.collected.salt,
    saltAvailable: available.salt,
    hits: score.hits,
    bookHits: score.bookHits,         // (flying books run into: extreme mode)
    zones: score.zoneResults,         // how the scale ended each zone: the "balance result"
  });
  releaseScreen();
}

// The cart crossed the stripe into a zone (or the ride just began).
function enterZone(zone) {
  if (ride.zone >= 0) {
    // A zone just ended: hand out its bonuses, announce them, and empty the
    // scale for the zone ahead.
    ui.showBonus(score.finishZone(ride.zone, course.totals[zone]), zone === fastZone ? FAST_ZONE_BONUS_SECONDS : undefined);
  }
  ride.zone = zone;
  ride.zoneBeganAt[zone] = ride.time;
  ui.setZone(CONTENT.zones[zone].name);
  // The last zone begins with the long climb: a quiet moment for audio.js to
  // get the fast song ready for the fast finish.
  if (zone === fastZone) audio.fastSoon();
}

// The front of the cart touched something on the track.
function touch(item) {
  if (item.stolen) return;            // (extreme mode's monkeys: this slab of salt is a monkey's now, and stays where it is until the monkey comes)
  if (item.kind === 'hazard' && chaseHolds()) {
    item.taken = true;                // (the chase for the pineapple: the cart is crawling, with nobody steering. An obstacle it reaches simply goes)
    return;
  }
  if (monkeysHold()) {
    // The monkeys' scene: the cart is crawling by in slow motion with nobody
    // steering. An obstacle it reaches simply goes; gold and salt stay where
    // they are, uncollected.
    if (item.kind === 'hazard') item.taken = true;
    return;
  }
  item.taken = true;                  // collected or smashed: either way it is gone
  if (item.kind === 'hazard') {
    if (hitGrace > 0) return;         // two obstacles side by side count as one hit
    hitGrace = HIT_GRACE;
    shakeLeft = SHAKE_SECONDS;
    ride.speed *= HIT_SPEED_KEPT;     // costs speed, but never ends the ride
    score.hit();                      // the streak starts again, and candy spills from the jar
    ui.flashHit();
    audio.effect('crash');
  } else {
    score.collect(item.kind);         // 'gold' or 'salt': points, streak, onto the scale, and (if the scale is level) a candy in the jar
    audio.effect(item.kind);
    if (score.jarFull && !jarWasFull) {
      // The jar has just reached the winning number for the first time this
      // ride. Celebrate, and warn: a crash can still spill it.
      jarWasFull = true;
      ui.celebrateJar();
      audio.effect('jarFull');
      audio.winLikely();              // (the winning clip may well be wanted: get it ready)
    }
  }
}

// EXTREME MODE'S NITROGEN BOOST (see "The chase for the pineapple"). While
// it lasts the game looks at everything the cart passes, in every lane
// (`ranInto`: did the cart itself run into it?):
//   • an obstacle the cart runs into is knocked out of the way, and nothing
//     spills (RULES.extreme.boostSmashes);
//   • a piece of gold or salt flies to the cart from whichever lane it is in,
//     if it leaves the scale level. So each one is a candy, and the boost
//     never tips the scale. A piece that would tip it is left where it is
//     (RULES.extreme.boostMagnet).
// With either rule switched off in score.js, that part goes by the ordinary
// rules: whatever the cart runs into, it hits or collects.
function touchBoosted(item, ranInto) {
  const rules = RULES.extreme;
  if (item.kind === 'hazard') {
    if (!ranInto) return;
    if (!rules.boostSmashes) {
      touch(item);
      return;
    }
    item.taken = true;
    shakeLeft = Math.max(shakeLeft, SHAKE_SECONDS / 2);
    audio.effect('smash');
    return;
  }
  if (!rules.boostMagnet) {
    if (ranInto) touch(item);
    return;
  }
  if (item.stolen) return;
  const after = score.difference + (item.kind === 'gold' ? RULES.weight.gold : -RULES.weight.salt);
  if (Math.abs(after) <= RULES.levelWithin) touch(item);
}

// The cart ran into a book that had flown off a shelf (extreme mode). A small
// crash: fewer candies spill than for an obstacle, and the cart barely slows.
function touchBook() {
  if (hitGrace > 0) return;           // (just after another hit, it does not count)
  hitGrace = BOOK_GRACE;
  shakeLeft = SHAKE_SECONDS / 2;
  ride.speed *= BOOK_SPEED_KEPT;
  score.hitBook();                    // the streak starts again, and a few candies spill from the jar
  ui.flashHit();
  audio.effect('book');
}

// =============================================================================
// EXTREME MODE: the fork, the pineapple, and the monkeys' scene
// =============================================================================
// (All of it a joke, like the candy: none of it is history.)

// --- The fork -----------------------------------------------------------------------
// Where the camera would aim from `distance`, on the track `way`, at sideways
// position `slide` (the same sum as poseCamera's, for the ordinary pace).
const aimFrame = makeFrame();
function aimOn(way, distance, slide, speed, out) {
  way.frameAt(distance + LOOK_AHEAD + speed * LOOK_AHEAD_PER_SPEED, aimFrame);
  return out.copy(aimFrame.pos).addScaledVector(aimFrame.right, slide).addScaledVector(aimFrame.up, LOOK_HEIGHT);
}

// The cart reached the fork hard against the right-hand side of the main
// track: it rolls onto the detour. Its place on the ground does not change at
// all; only how that place is counted does (ride.slide is now measured from
// the detour's middle, and speeds are in main-track meters: see detour.js).
// The camera has been aiming down the main track, which bends away here, so
// its aim would jump: the difference is noted in aimShift and eased away.
const aimBefore = new THREE.Vector3(), aimAfter = new THREE.Vector3();
function takeDetour() {
  const slideOn = clamp(ride.slide - DETOUR.startAcross, -DETOUR_MAX_SLIDE, DETOUR_MAX_SLIDE);
  aimOn(track, ride.distance, ride.slide, ride.speed, aimBefore);
  aimOn(detour, ride.distance, slideOn, ride.speed, aimAfter);
  aimShift.subVectors(aimBefore, aimAfter);
  onDetour = true;
  road = detour;
  ride.slide = slideOn;
  ride.speed /= detour.stretch;
}

// …and at its far end it rolls back onto the main track, the same way.
function leaveDetour() {
  onDetour = false;
  road = track;
  ride.slide = clamp(ride.slide + DETOUR.endAcross, -MAX_SLIDE, MAX_SLIDE);
  ride.speed *= detour.stretch;
}

// --- The pineapple -----------------------------------------------------------------
// The cart reached the pineapple, halfway along the detour: it goes into the
// bubble in the top left corner.
function gotPineapple() {
  score.takePineapple();
  pineappleView.waits = false;
  ui.setPineapple(true, true);
  ui.notice(CONTENT.candy.extreme.gotPineapple, 3);
  audio.effect('pineapple');
  // …and the monkeys will come for it: somewhere between here and the foot
  // of the lift hill, at a place picked at random now (see "The chase for
  // the pineapple").
  const spots = chaseSpots(ride.distance + CHASE.earliest);
  if (spots.length === 0) return;     // (the pineapple was picked up beyond the hill: only the operator's tools could do that)
  const room = spots.reduce((sum, [from, to]) => sum + to - from, 0);
  let pick = Math.random() * room;
  pursuit.at = spots[0][0];
  for (const [from, to] of spots) {
    if (pick <= to - from) {
      pursuit.at = from + pick;
      break;
    }
    pick -= to - from;
  }
  if (typeof pursuit.forceAt === 'number') pursuit.at = pursuit.forceAt;
  pursuit.latest = liftHill.foot;
  pursuit.armed = true;
  audio.boostSoon();                  // (get the rocket's sound ready)
}

// Where the chase for the pineapple may begin, for a cart that is `from`
// meters along the track now: a list of stretches, [from, to] each. Anywhere
// up to the foot of the lift hill, except
//   • where the side track comes back onto the main one (the scene would
//     straddle the two), and
//   • where a fact is shown, or just before (the scene would take the fact's
//     place, and each fact is shown only once a ride).
function chaseSpots(from) {
  let spots = from < liftHill.foot ? [[from, liftHill.foot]] : [];
  const keepOff = (a, b) => {
    spots = spots.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([x, y]) => y - x > 1)));
  };
  keepOff(DETOUR.rejoin - CHASE.rejoin[0], DETOUR.rejoin + CHASE.rejoin[1]);
  for (const stop of factStops) keepOff(stop.from - CHASE.keepsOff, stop.to);
  return spots;
}

// --- The monkeys' scene -------------------------------------------------------------
// The jar has just reached RULES.extreme.monkeysAt (score.js says 'coming').
//
//     'alert'   The red alert, their call, and the ride drops into mega slow
//               motion; the monkeys hang over the track ahead. Then:
//
//   WITH THE PINEAPPLE
//     'throw'   The throwing game: the screen goes dark and every tap counts
//               (ui.js). RULES.extreme.throwTaps taps within
//               RULES.extreme.throwSeconds seconds throw the pineapple. The
//               clock starts with the first tap (or after THROW_WAITS).
//     'thrown'  Done in time: the camera looks back; the pineapple flies off
//               the back of the cart, the monkeys swing over the cart and
//               down to it, and leave with it. Then…
//     'resume'  …the ride comes back up to speed, and goes on as before.
//     Too slow: the monkeys take the salt (below), and 'resume'.
//
//   WITHOUT IT
//     The monkeys take the salt (below), and 'resume'.
//
// TAKING THE SALT: score.js puts a pile of gold on the scale, which stays
// tipped for the rest of the ride; every slab of salt still ahead becomes a
// monkey's (the cart can no longer collect it: see touch) and they swing in
// for it (monkeys.js). From here on nothing goes into the jar.
function monkeysCome(noseNow) {
  monkeyScene.clock = 0;
  audio.prank();                      // their call (the sound file, if it is on the site)
  audio.effect('alarm');
  ui.showAlarm(true);
  monkeyScene.phase = 'alert';
  monkeys.wait(noseNow);
}

function monkeysSteal(noseNow, words) {
  score.monkeysRob();
  const stolen = [];
  for (const item of course.items) {
    if (item.kind !== 'salt' || item.taken || item.distance <= noseNow) continue;
    item.stolen = true;
    stolen.push(item);
  }
  monkeys.reset();
  monkeys.start(noseNow, stolen, Math.max(ride.speed, SLOWEST_RIDE_SPEED) * ride.pace);
  ui.notice(words, 5);
}

// One tap in the throwing game (a finger, a click or a key: ui.js). The
// chase for the pineapple uses the same game, and keeps a count of its own.
ui.onThrowTap = () => {
  if (state !== 'riding' || paused) return;
  const game = monkeyScene.phase === 'throw' ? monkeyScene : pursuit.phase === 'taps' ? pursuit : null;
  if (!game) return;
  game.taps += 1;
  if (game.taps % 2 === 1) audio.effect('tap');      // (a tick for every other tap: all of them at once would be a buzz)
};

// The pineapple is thrown: it flies from the cart to the track behind it.
function throwPineapple() {
  const scene = monkeyScene;
  score.monkeysFed();
  ui.setPineapple(false);
  ui.showThrow(false);
  audio.effect('thrown');
  scene.phase = 'thrown';
  scene.clock = 0;
  scene.left2 = false;
  road.frameAt(ride.distance, here);
  scene.up.copy(here.up);
  scene.from.copy(here.pos).addScaledVector(here.right, ride.slide).addScaledVector(here.up, 1.5).addScaledVector(here.tangent, -0.9);
  track.frameAt(ride.distance - PINEAPPLE_LANDS, aimFrame);
  scene.to.copy(aimFrame.pos).addScaledVector(aimFrame.up, 1.05);
  monkeys.chase(ride.distance);
  pineappleView.fly(scene.from, 0);
}

// Call every frame of an extreme ride: moves the scene along. `dt`: seconds
// on the player's own watch. Sets monkeyScene.timeScale for the NEXT frame.
function runMonkeyScene(dt, noseNow) {
  const scene = monkeyScene, rules = RULES.extreme;
  if (scene.phase === 'none') return;
  scene.clock += dt;
  if (scene.phase === 'alert') {
    scene.timeScale = lerp(1, SLOW_MOTION, smoothStep(scene.clock / SLOWS_OVER));
    monkeys.animate(dt);
    if (scene.clock >= ALERT_SECONDS) {
      ui.showAlarm(false);
      scene.clock = 0;
      if (score.pineapple) {
        ui.showThrow(true);
        scene.phase = 'throw';
        scene.taps = 0;
        scene.ticking = false;
        scene.left = rules.throwSeconds;
      } else {
        monkeysSteal(noseNow, CONTENT.candy.extreme.noPineapple);
        scene.phase = 'resume';
        hitGrace = SAFE_SECONDS;
      }
    }
  } else if (scene.phase === 'throw') {
    scene.timeScale = SLOW_MOTION;
    monkeys.animate(dt);
    if (!scene.ticking && (scene.taps > 0 || scene.clock >= THROW_WAITS)) scene.ticking = true;
    if (scene.ticking) scene.left -= dt;
    ui.setThrow(scene.taps / rules.throwTaps, scene.left);
    if (scene.taps >= rules.throwTaps) {
      throwPineapple();
    } else if (scene.left <= 0) {
      ui.showThrow(false);
      audio.effect('tooSlow');
      monkeysSteal(noseNow, CONTENT.candy.extreme.tooSlow);
      scene.phase = 'resume';
      scene.clock = 0;
      hitGrace = SAFE_SECONDS;
    }
  } else if (scene.phase === 'thrown') {
    scene.timeScale = SLOW_MOTION;
    monkeys.animate(dt);
    // The pineapple: along its arc, tumbling; then lying where it landed,
    // until the first monkey has it in its hand.
    const flown = Math.min(1, scene.clock / PINEAPPLE_FLIES);
    if (monkeys.holdPoint(scene.hand)) {
      pineappleView.fly(scene.hand, PINEAPPLE_FLIES * 7);
    } else {
      aimBefore.lerpVectors(scene.from, scene.to, flown).addScaledVector(scene.up, PINEAPPLE_ARC * 4 * flown * (1 - flown));
      pineappleView.fly(aimBefore, Math.min(scene.clock, PINEAPPLE_FLIES) * 7);
    }
    if (!scene.left2 && scene.clock >= MONKEYS_LEAVE_AT) {
      scene.left2 = true;
      monkeys.leave();
    }
    if (scene.clock >= CUT_SECONDS) {
      pineappleView.land();
      monkeys.reset();
      ui.notice(CONTENT.candy.extreme.thrown, 4);
      scene.phase = 'resume';
      scene.clock = 0;
      hitGrace = SAFE_SECONDS;
    }
  } else if (scene.phase === 'resume') {
    scene.timeScale = lerp(SLOW_MOTION, 1, smoothStep(scene.clock / RESUME_SECONDS));
    if (scene.clock >= RESUME_SECONDS) {
      scene.phase = 'none';
      scene.timeScale = 1;
    }
  }
}

// --- The chase for the pineapple ----------------------------------------------------
// (A joke too: none of it is history.) Once on every extreme ride on which
// the pineapple is picked up, the monkeys come for it. WHERE is picked at
// random as the pineapple is picked up (gotPineapple, chaseSpots): anywhere
// from just past the pineapple to the foot of the LIFT HILL, the long climb
// beside the tomb, some 900 m on. So it may happen on the rest of the side
// track, or on the main track after it. It always happens.
//
//     'approach'  The ride drops into mega slow motion, and stays there for
//                 the whole scene. The camera steps outside the cart: the
//                 whole cart is seen (cart.js), with the pineapple standing
//                 on its back, and nobody in it. The monkeys swing up behind
//                 it, with their call.
//     'banner'    SAVE THE PINEAPPLE!
//     'taps'      The tapping game, as when the pineapple is thrown (ui.js),
//                 but harder: RULES.extreme.saveTaps taps within
//                 RULES.extreme.saveSeconds seconds. Behind the dark screen
//                 the monkeys come nearer as the clock runs down.
//
//   DONE IN TIME
//     'unlocked'  The Nitrogen Boost button unlocks. (It cannot be pressed in
//                 its first moment, so that a tap meant for the bar does not
//                 set it off; left alone, it goes off by itself.)
//     'boost'     It is pressed: fire shoots out of the exhaust, with the
//                 rocket's sound; the ride goes from slow motion to
//                 RULES.extreme.boost times its speed; the monkeys are left
//                 behind; and the camera moves slowly back into the cart.
//                 The cart keeps that speed until it starts up the lift
//                 hill, which slows it down again over its first meters.
//                 (A boost set off at the foot of the hill carries on up
//                 it: it always lasts at least CHASE.runs meters. It is
//                 always over before the camera turns to the tomb.) The
//                 player keeps the pineapple.
//                 NOBODY CAN STEER AT THAT SPEED, so while it lasts
//                 (score.js: boostSmashes, boostMagnet):
//                   • the cart goes straight through obstacles, and nothing
//                     spills;
//                   • gold and salt fly to it from every lane, but only the
//                     pieces that leave the scale level. So the boost never
//                     tips the scale, and each piece it brings is a candy;
//                   • a fact that comes up stays long enough to be read.
//
//   TOO SLOW
//     'grab'      The first monkey swings in over the back of the cart and
//                 takes the pineapple in its hand, lifts it to its mouth for
//                 two bites, and they all begin to swing away. Then…
//     'lost'      …the camera cuts back into the cart: YOU LOST THE
//                 PINEAPPLE!, and the pineapple's bubble is empty. And…
//     'resume'    …the ride comes back up to speed.
//                 (Without the pineapple there is nothing to throw to the
//                 monkeys when they come for the salt: see above.)
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const chaseFrame = makeFrame();
const chaseLevel = new THREE.Vector3();
const chaseCart = { spot: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() };
const chaseHow = { near: 0, stage: 'come', clock: 0 };
const chaseHand = new THREE.Vector3(), chaseLean = new THREE.Vector3();
const heldFacing = new THREE.Quaternion(), heldSpin = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function beginChase() {
  const scene = pursuit;
  scene.armed = false;
  scene.phase = 'approach';
  scene.clock = 0;
  scene.near = 0;
  scene.fire = 0;
  scene.bites = 0;
  scene.fled = -1;
  // The outside view goes round the cart on the side with more room: on the
  // main track, the side nearer the middle of the deck.
  scene.side = !onDetour && ride.slide > 0 ? -1 : 1;
  if (factShowing) {
    ui.hideFact();
    factShowing = null;
  }
  ui.setScene(true);
  audio.prank();                      // the monkeys' call (the same sound file as when they come for the salt)
  monkeys.hunt();
}

// The scene is over, or the ride is: everything of it away.
function stopChase() {
  const scene = pursuit;
  const was = scene.phase !== 'none';
  scene.armed = false;
  scene.phase = 'none';
  scene.timeScale = 1;
  scene.outside = 0;
  scene.round = 0;
  scene.fire = 0;
  scene.fled = -1;
  cartModel.shown = false;
  hood.visible = true;
  pineappleView.putAway();
  ui.setScene(false);
  if (was) {
    monkeys.reset();
    ui.showAlarm(false);
    ui.showThrow(false);
  }
}

// The Nitrogen Boost button was pressed (or a key was), or its time ran out.
function fireBoost() {
  const scene = pursuit;
  if (scene.phase !== 'unlocked') return;
  ui.showThrow(false);
  ui.setScene(false);
  ui.notice(CONTENT.candy.extreme.boosted, 3);
  audio.boost();                      // the rocket (its sound file, played as it is; a whoosh of audio.js's own if the file is not on the site)
  scene.phase = 'boost';
  scene.clock = 0;
  scene.boostAt = ride.distance;
  scene.fadesFrom = Math.max(ride.distance, liftHill.foot);
  scene.fadesTo = Math.max(scene.fadesFrom + 1, clamp(ride.distance + CHASE.runs, liftHill.foot + CHASE.slowsOver, liftHill.top));
  hitGrace = SAFE_SECONDS;
}
ui.onBoost = () => {
  if (state !== 'riding' || paused || admin.open || pursuit.phase !== 'unlocked' || pursuit.clock < CHASE.guard) return;
  fireBoost();
};

// Call every frame of an extreme ride: moves the chase along, and draws
// what belongs to it. `dt`: seconds on the player's own watch. Sets
// pursuit.timeScale for the NEXT frame.
function runChase(dt) {
  const scene = pursuit, rules = RULES.extreme, words = CONTENT.candy.extreme;
  if (scene.phase === 'none') return;
  scene.clock += dt;
  const still = settings.reducedMotion;     // (less motion: the camera cuts where it would glide)
  let stage = 'come', stageClock = 0;
  if (scene.phase === 'approach') {
    scene.timeScale = lerp(1, SLOW_MOTION, smoothStep(scene.clock / SLOWS_OVER));
    scene.outside = still ? 1 : smoothStep(scene.clock / OUTSIDE.out);
    scene.round = still ? 1 : smoothStep((scene.clock - OUTSIDE.roundFrom) / OUTSIDE.roundFor);
    scene.near = CHASE.near[0] * smoothStep(scene.clock / CHASE.swingUp);
    if (scene.clock >= CHASE.swingUp) {
      scene.phase = 'banner';
      scene.clock = 0;
      ui.hideMessages();                // ("You found the pineapple!", if it is still up)
      ui.showAlarm(true, words.saveAlert);
      audio.effect('alarm');
    }
  } else if (scene.phase === 'banner') {
    scene.timeScale = SLOW_MOTION;
    scene.outside = 1;
    scene.round = 1;
    scene.near = lerp(CHASE.near[0], CHASE.near[1], smoothStep(scene.clock / CHASE.banner));
    if (scene.clock >= CHASE.banner) {
      ui.showAlarm(false);
      ui.showThrow(true, 'save');
      scene.phase = 'taps';
      scene.clock = 0;
      scene.taps = 0;
      scene.ticking = false;
      scene.left = rules.saveSeconds;
    }
  } else if (scene.phase === 'taps') {
    scene.timeScale = SLOW_MOTION;
    if (!scene.ticking && (scene.taps > 0 || scene.clock >= THROW_WAITS)) scene.ticking = true;
    if (scene.ticking) scene.left -= dt;
    scene.near = lerp(CHASE.near[1], CHASE.near[2], 1 - clamp(scene.left / rules.saveSeconds, 0, 1));
    ui.setThrow(scene.taps / rules.saveTaps, scene.left);
    if (scene.taps >= rules.saveTaps) {
      ui.unlockBoost();
      audio.effect('unlock');
      scene.phase = 'unlocked';
      scene.clock = 0;
    } else if (scene.left <= 0) {
      ui.showThrow(false);
      audio.effect('tooSlow');
      scene.phase = 'grab';
      scene.clock = 0;
    }
  } else if (scene.phase === 'unlocked') {
    scene.timeScale = SLOW_MOTION;
    if (scene.clock >= CHASE.goesOff) fireBoost();
  } else if (scene.phase === 'boost') {
    // Out of slow motion, up to the boost. On the lift hill the boost fades (fireBoost worked out where).
    const launch = lerp(SLOW_MOTION, rules.boost, Math.pow(clamp(scene.clock / CHASE.launch, 0, 1), 2));
    const faded = clamp((ride.distance - scene.fadesFrom) / (scene.fadesTo - scene.fadesFrom), 0, 1);
    scene.timeScale = Math.min(launch, 1 + (rules.boost - 1) * (1 - Math.pow(faded, CHASE.fades)));
    // The camera goes back round the cart and into it: slowly, but it is there well before the top of the hill.
    const back = Math.max(scene.clock / CHASE.cameraBack, (ride.distance - scene.boostAt) / Math.max(liftHill.top - scene.boostAt, 1));
    // (Less motion: it stays where it is for the first part, to show the fire, and then cuts back in.)
    scene.round = still ? (back < CHASE.stepsIn ? 1 : 0) : 1 - smoothStep(back / CHASE.roundBack);
    scene.outside = still ? (back < CHASE.stepsIn ? 1 : 0) : 1 - smoothStep((back - CHASE.stepsIn) / (1 - CHASE.stepsIn));
    scene.fire = 1 + (CHASE.burst - 1) * Math.exp(-scene.clock * 4);
    stage = 'left';
    stageClock = scene.clock;
    if (ride.distance >= scene.fadesTo) {
      hitGrace = SAFE_SECONDS;          // (obstacles count again from here: not in the very first moment)
      stopChase();
      return;
    }
  } else if (scene.phase === 'grab') {
    scene.timeScale = SLOW_MOTION;
    scene.outside = 1;
    scene.near = lerp(scene.near, 1, 1 - Math.exp(-dt * 8));
    stage = 'grab';
    stageClock = scene.clock;
    // Two bites: the first monkey's hand goes to its mouth for each.
    let atMouth = false;
    CHASE.bites.forEach((moment, index) => {
      if (scene.clock >= moment - CHASE.atMouth[0] && scene.clock < moment + CHASE.atMouth[1]) atMouth = true;
      if (scene.bites === index && scene.clock >= moment) {
        scene.bites = index + 1;
        audio.effect('bite');
        pineappleView.bite(monkeys.handPoint(chaseHand, true), chaseCart.forward, CHASE.pineapple);
      }
    });
    monkeys.eating = atMouth;
    if (scene.fled < 0 && scene.clock >= CHASE.flees) scene.fled = 0;
    if (scene.clock >= CHASE.cut) {
      // The camera cuts back into the cart; the pineapple is gone.
      scene.phase = 'lost';
      scene.clock = 0;
      scene.outside = 0;
      scene.round = 0;
      score.losePineapple();
      ui.losePineapple();
      ui.showAlarm(true, words.lostAlert);
      audio.effect('lost');
    }
  } else if (scene.phase === 'lost') {
    scene.timeScale = SLOW_MOTION;
    if (scene.clock >= CHASE.lostFor) {
      ui.showAlarm(false);
      ui.setScene(false);
      scene.phase = 'resume';
      scene.clock = 0;
      hitGrace = SAFE_SECONDS;
    }
  } else if (scene.phase === 'resume') {
    scene.timeScale = lerp(SLOW_MOTION, 1, smoothStep(scene.clock / RESUME_SECONDS));
    if (scene.clock >= RESUME_SECONDS) {
      stopChase();
      return;
    }
  }
  if (scene.fled >= 0) {
    scene.fled += dt;
    stage = 'flee';
    stageClock = scene.fled;
  }

  // --- What is seen of it: the cart from outside, the pineapple, the monkeys, the fire.
  road.frameAt(ride.distance, chaseFrame);
  const outside = scene.outside > CHASE.cartShows;
  cartModel.place(chaseFrame, ride.slide, sceneHolds() ? 0 : input.lean);
  cartModel.shown = outside;
  hood.visible = !outside;
  cartModel.fire(scene.phase === 'boost' ? scene.fire : 0, ride.time);
  // Where the pineapple stands on the back of the cart (its middle).
  cartModel.point(CART.backDeck, chaseCart.spot).addScaledVector(chaseFrame.up, PINEAPPLE_FOOT * CHASE.pineapple);
  // (The monkeys hang straight down, however the track is banked or climbs:
  // they are told the cart's directions as if it stood level.)
  chaseLevel.copy(chaseFrame.tangent).setY(0).normalize();
  chaseCart.forward.copy(chaseLevel);
  chaseCart.up.copy(WORLD_UP);
  chaseCart.right.crossVectors(chaseLevel, WORLD_UP);
  chaseHow.near = scene.near;
  chaseHow.stage = stage;
  chaseHow.clock = stageClock;
  monkeys.pursue(dt, chaseCart, chaseHow);
  const taken = scene.phase === 'lost' || scene.phase === 'resume' || (scene.phase === 'grab' && scene.clock >= CHASE.takes);
  if (taken) {
    // In the first monkey's hand: lowered, or at its mouth. It turns it over as it holds it.
    monkeys.handPoint(chaseHand, monkeys.eating);
    chaseLean.copy(WORLD_UP).multiplyScalar(0.5).addScaledVector(chaseCart.right, scene.side * (monkeys.eating ? 0.8 : 0.45)).addScaledVector(chaseCart.forward, monkeys.eating ? 0.25 : 0.6).normalize();
    heldFacing.setFromUnitVectors(Y_AXIS, chaseLean).multiply(heldSpin.setFromAxisAngle(Y_AXIS, monkeys.eating ? 1.2 : 1.2 + scene.clock * 1.7));
    if (scene.fled < 0 || scene.fled < 0.7) pineappleView.carry(chaseHand, heldFacing, CHASE.pineapple, scene.bites);
    else pineappleView.putAway();
    pineappleView.crumble(dt);
  } else if (scene.outside > CHASE.pineappleShows) {
    pineappleView.carry(chaseCart.spot, cartModel.facing, CHASE.pineapple, 0);
  } else {
    pineappleView.putAway();
  }
}

// =============================================================================
// THE OPERATOR'S MENU (admin.js): what its tools do to the ride
// =============================================================================
// Tools for the person running the booth, behind a code (admin.js explains;
// none of it is history, and none of it is part of the game). admin.js is
// the lock, the menu and the map; the work is done here, where the ride is.
//
// EVERY TOOL THAT TOUCHES A RIDE MARKS IT "TEST" (markTest). The mark shows
// on the score for the rest of the ride and is stamped on its end screen; a
// marked ride is left out of the candy tally; and only a new ride clears it
// (resetRide). Nothing here can change a ride without the mark.
const JETPACK = {
  speed: 34,                        // flying forward, meters per second…
  back: 14,                         // …and backward
  climb: 14,                        // straight up or down
  turn: 1.5,                        // how fast it turns at full lean, radians per second
  quickens: 3,                      // how quickly it reaches those speeds (higher = snappier)
  looksDown: 0.14,                  // the view tips down a little, to see the ground, radians…
  tips: 0.2,                        // …and tips up or down by as much as this as it climbs or drops
  lowest: -20, highest: 260,        // how low and how high it can go, meters
  strays: 350,                      // how far beyond the track's furthest reach it can fly, meters
};
const TELEPORT_SHORT_OF_FINISH = 20;    // the cart can be put no nearer the finish line than this, meters
const DETOUR_ENDS = 30;                 // …and on extreme mode's side track, no nearer its two ends than this (there it lies on the main track anyway)

let testRide = false;               // has one of the operator's tools been used on this ride?
const fly = {
  on: false,                        // is the cart flying?
  pos: new THREE.Vector3(),         // where the rider's eye is
  yaw: 0,                           // which way it faces: round to the right from "north", radians
  speed: 0,                         // forward, meters per second (negative: backward)
  climb: 0,                         // upward, meters per second
};
// How far it may fly: a box around the whole track.
const flyBox = { west: Infinity, east: -Infinity, north: Infinity, south: -Infinity };
for (let i = 0; i < track.count; i++) {
  flyBox.west = Math.min(flyBox.west, track.pos[i * 3] - JETPACK.strays);
  flyBox.east = Math.max(flyBox.east, track.pos[i * 3] + JETPACK.strays);
  flyBox.north = Math.min(flyBox.north, track.pos[i * 3 + 2] - JETPACK.strays);
  flyBox.south = Math.max(flyBox.south, track.pos[i * 3 + 2] + JETPACK.strays);
}

function markTest() {
  testRide = true;
  ui.setTest(true);
}

// Whatever is on screen, take it down and stop the ride where it is, so
// that another screen can take its place (Invalid attempt, or a win or lose
// screen shown as a test).
function leaveRide() {
  if (paused) {
    paused = false;
    ui.showPaused(false);
    audio.resume();
  }
  fly.on = false;
  admin.showFly(false);
  ui.hideStart();
  ui.showHowTo(false);
  ui.hideCountdown();
  ui.showHud(false);
  ui.hideMessages();
  ui.showAlarm(false);
  ui.showThrow(false);
  ui.showEnd(false);
  ui.showInvalid(false);
  pineappleView.land();
  monkeyScene.phase = 'none';
  monkeyScene.timeScale = 1;
  stopChase();
  factShowing = null;
  ride.speed = 0;
  releaseScreen();
}

// --- Invalid attempt ---------------------------------------------------------------
// The ride on this phone does not count, and the screen says so. (Nothing is
// added to the candy tally: the ride never reached the finish line as a ride.)
function voidRide() {
  leaveRide();
  state = 'void';
  audio.rideStops();
  ui.showInvalid(true);
}

// The button on that screen: back to the start screen, with everything in place for a new ride.
ui.onInvalidDone = () => {
  if (state !== 'void' || admin.open) return;
  ui.showInvalid(false);
  state = 'title';
  resetRide();
  ui.showStart();
  draw();
};

// --- The win and lose screens, as a test ---------------------------------------------
// Show the end screen of the ordinary or the extreme mode, won or not, to
// look at it. It is stamped TEST. Its numbers are plain samples, not
// anybody's ride: a winning jar holds exactly the number that wins, a losing
// one holds nothing, and the rest is empty.
function showTestEnd(won, extreme) {
  leaveRide();
  state = 'finished';
  audio.wake();
  audio.endScreenTest(won);           // (the winning or the losing clip, as at a real finish)
  const holds = { gold: 0, salt: 0 };
  for (const zone of (extreme ? extremeCourse : ordinaryCourse).totals) {
    holds.gold += zone.gold;
    holds.salt += zone.salt;
  }
  ui.showEnd(true, {
    test: true,
    won,
    extreme,
    jar: won ? (extreme ? RULES.extreme.jarToWin : RULES.jarToWin) : 0,
    tip: 'more',
    total: 0, pickupPoints: 0, balancePoints: 0, cleanPoints: 0,
    gold: 0, goldAvailable: holds.gold, salt: 0, saltAvailable: holds.salt,
    hits: 0, bookHits: 0,
    zones: [],
  });
}

// --- Candy count ---------------------------------------------------------------------
// Put this many candies in the jar. From here the ride goes on by its usual
// rules (in extreme mode, a jar that now holds enough brings the monkeys).
function setCandy(count) {
  score.setJar(count);
  if (!score.jarFull) jarWasFull = false;       // (if it fills again, that is celebrated again)
  ui.putJar(score.jar);
  markTest();
  ui.notice(CONTENT.operator.candySet.replace('{count}', String(score.jar)), 3);
}

// --- Teleport, and landing -----------------------------------------------------------
// Put the cart down `distance` meters along the main track (or, on an extreme
// ride, at the place on the side track that counts as that far along: see
// detour.js), `slide` meters across the deck. The ride then goes on from
// there by its usual rules: it meets whatever lies ahead, the scale starts
// the zone empty if the zone changed, and the music is whichever belongs to
// that part of the ride.
function placeCart(distance, onTheDetour, slide) {
  fly.on = false;
  admin.showFly(false);
  onDetour = onTheDetour === true && score.extreme;
  road = onDetour ? detour : track;
  ride.distance = onDetour
    ? clamp(distance, DETOUR.leave + DETOUR_ENDS, DETOUR.rejoin - DETOUR_ENDS)
    : clamp(distance, track.startDistance, track.finishDistance - TELEPORT_SHORT_OF_FINISH);
  const slideMost = onDetour ? DETOUR_MAX_SLIDE : MAX_SLIDE;
  ride.slide = clamp(slide, -slideMost, slideMost);
  road.frameAt(ride.distance, here);
  ride.speed = Math.max(here.speed, SLOWEST_RIDE_SPEED);
  aimShift.set(0, 0, 0);
  shakeLeft = 0;
  hitGrace = SAFE_SECONDS;            // (nothing can hit the cart in its first moment there)

  // The zone it is in now.
  const zone = onDetour ? detour.zone : track.zone[Math.min(Math.floor(ride.distance / track.spacing), track.count - 1)];
  if (zone !== ride.zone) {
    ride.zone = zone;
    ride.zoneBeganAt[zone] = ride.time;
    ui.setZone(CONTENT.zones[zone].name);
    score.jumpToZone(zone, course.totals[zone]);
    if (zone === fastZone) audio.fastSoon();
  }
  // No fact banner comes along, and the messages look at the road afresh.
  if (factShowing) {
    ui.hideFact();
    factShowing = null;
  }
  roadIndex = 0;
  // The music: the slow song before the look at the tomb, the fast one after
  // it. If the cart has crossed from one part to the other, start that
  // part's song (cueMusic gives the cues again from here on).
  const fastPart = ride.distance >= tombLook.ends;
  if (fastPart !== cued.fast || (cued.look && !cued.fast && ride.distance < tombLook.full)) {
    audio.rideBegins();
    cued.look = fastPart;
    cued.fast = fastPart;
    if (fastPart) audio.fastBegins();
  }
  markTest();
  draw();                             // (one picture of the new place, to sit behind the Paused screen)
}

// The nearest place on the track to `point` (where the flying rider's eye
// is): { distance, detour, slide }. On an extreme ride the side track counts
// too.
function nearestRoad(point) {
  let best = { far: Infinity, distance: track.startDistance, detour: false, slide: 0 };
  const look = (way, i, distance, onTheDetour) => {
    const a = i * 3;
    const x = point.x - way.pos[a], y = point.y - EYE_HEIGHT - way.pos[a + 1], z = point.z - way.pos[a + 2];
    const far = x * x + y * y + z * z;
    if (far < best.far) best = { far, distance, detour: onTheDetour, slide: x * way.right[a] + y * way.right[a + 1] + z * way.right[a + 2] };
  };
  const first = Math.ceil(track.startDistance / track.spacing);
  const last = Math.floor((track.finishDistance - TELEPORT_SHORT_OF_FINISH) / track.spacing);
  for (let i = first; i <= last; i++) look(track, i, i * track.spacing, false);
  if (score.extreme) {
    for (let i = 0; i < detour.count; i++) {
      const distance = detour.leave + i * detour.spacing / detour.stretch;
      if (distance >= DETOUR.leave + DETOUR_ENDS && distance <= DETOUR.rejoin - DETOUR_ENDS) look(detour, i, distance, true);
    }
  }
  return best;
}

// What the map needs to know about the ride (admin.js draws it).
function mapOfRide() {
  const cart = fly.on ? fly.pos : road.frameAt(ride.distance, here).pos;
  return {
    main: { pos: track.pos, count: track.count, spacing: track.spacing, from: track.startDistance, to: track.finishDistance - TELEPORT_SHORT_OF_FINISH },
    finish: track.finishDistance,
    zones: CONTENT.zones.map((zone, index) => ({ name: zone.name, color: zone.color, from: track.zoneStart[index] })),
    // (The side track is only there, and only shown, on an extreme ride.)
    detour: score.extreme ? {
      pos: detour.pos, count: detour.count, spacing: detour.spacing, stretch: detour.stretch,
      leave: detour.leave, from: DETOUR.leave + DETOUR_ENDS, to: DETOUR.rejoin - DETOUR_ENDS, zone: detour.zone,
    } : null,
    here: { x: cart.x, z: cart.z },
  };
}

// --- Jetpack ---------------------------------------------------------------------------
// The cart lifts off from where it is, facing the way it was going. While it
// flies the ride waits (update): nothing is collected and nothing can be hit,
// and it passes through everything. Steering turns it; admin.js says whether
// GO, back, up or down is held (admin.fly).
function takeOff() {
  road.frameAt(ride.distance, here);
  fly.pos.copy(here.pos).addScaledVector(here.right, ride.slide).addScaledVector(here.up, EYE_HEIGHT);
  fly.yaw = Math.atan2(here.tangent.x, -here.tangent.z);
  fly.speed = 0;
  fly.climb = 0;
  fly.on = true;
  if (factShowing) {
    ui.hideFact();
    factShowing = null;
  }
  admin.showFly(true);
  markTest();
  ui.notice(input.mode === 'keyboard' ? CONTENT.operator.flyHowKeys : CONTENT.operator.flyHowTouch, 6);
}

// …and comes down on the nearest piece of track, where the ride goes on.
function land() {
  const spot = nearestRoad(fly.pos);
  placeCart(spot.distance, spot.detour, spot.slide);
  ui.notice(CONTENT.operator.landed, 2);
}

// One frame of flying.
function flyStep(dt) {
  const toward = (rate) => 1 - Math.exp(-dt * rate);
  fly.yaw += input.lean * JETPACK.turn * dt;
  const wanted = admin.fly.forward > 0 ? JETPACK.speed : admin.fly.forward < 0 ? -JETPACK.back : 0;
  fly.speed += (wanted - fly.speed) * toward(JETPACK.quickens);
  fly.climb += (admin.fly.climb * JETPACK.climb - fly.climb) * toward(JETPACK.quickens * 2);
  fly.pos.x = clamp(fly.pos.x + Math.sin(fly.yaw) * fly.speed * dt, flyBox.west, flyBox.east);
  fly.pos.z = clamp(fly.pos.z - Math.cos(fly.yaw) * fly.speed * dt, flyBox.north, flyBox.south);
  fly.pos.y = clamp(fly.pos.y + fly.climb * dt, JETPACK.lowest, JETPACK.highest);
}

// The camera while flying: at the rider's eye, facing the way the cart
// faces, tipped down a little. (The cart's hood goes with it: placeCamera.)
function poseFlight() {
  const motion = settings.reducedMotion ? MOTION.reduced : MOTION.full;
  const fov = baseFov + SPEED_FOV_BOOST * (motion.zoomWithSpeed ? clamp(Math.abs(fly.speed) / TOP_SPEED, 0, 1) : 1);
  if (Math.abs(fov - camera.fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  const pitch = -JETPACK.looksDown + JETPACK.tips * fly.climb / JETPACK.climb;
  const sinB = Math.sin(fly.yaw), cosB = Math.cos(fly.yaw), sinP = Math.sin(pitch), cosP = Math.cos(pitch);
  turning.makeBasis(
    basisRight.set(cosB, 0, sinB),
    basisUp.set(-sinB * sinP, cosP, cosB * sinP),
    basisBack.set(-cosP * sinB, -sinP, cosP * cosB),
  );
  facing.setFromRotationMatrix(turning);
  camera.position.copy(fly.pos);
  camera.quaternion.copy(facing);
  cartEye.copy(fly.pos);
  cartFacing.copy(facing);
}

// THE MUSIC'S CUES. The ride's soundtrack changes twice on the way round, both
// times at the look at the tomb (audio.js has the whole plan):
//   • when the camera has turned to the tomb, the short transition clip plays
//     and the slow song fades away under it;
//   • when the camera faces forward again, at the top of the big drop, the
//     fast song begins. That is the very spot where the cart speeds up (the
//     fast finish), so the music and the ride change pace together.
// Each cue is given once a ride, as the cart passes the spot.
function cueMusic() {
  if (!cued.look && ride.distance >= tombLook.full) {
    cued.look = true;
    // (How long until the fast song is due? audio.js times the clip to end as
    // it begins. The clock of a clean ride knows: nothing on the climb can
    // have slowed the cart.)
    audio.lookBegins(sight.timeAt(tombLook.ends) - sight.timeAt(ride.distance));
  }
  if (!cued.fast && ride.distance >= tombLook.ends) {
    cued.fast = true;
    audio.fastBegins();
  }
}

// The steering method was decided, or changed mid-ride. Tell the player.
input.onModeChange = (mode) => {
  ui.setSteering(mode, input.tiltDenied);
  showSteerChoice();
  if (state === 'riding') ui.showSteeringHint();
};

// THE CHOICE OF STEERING (a phone or tablet): by tilting, or with the two
// buttons on the screen. The player picks on the start screen, and the pick
// is remembered on this device for next time (in the browser's own storage,
// like the Sound setting). Until they pick, it is tilt.
const STEERING_KEY = 'songhai-ride-steering';
function rememberedSteering() {
  try {
    const kept = window.localStorage.getItem(STEERING_KEY);
    return kept === 'tilt' || kept === 'buttons' ? kept : null;
  } catch (error) {
    return null;                      // (private browsing, or storage switched off: nothing is remembered)
  }
}
// Show the choice as it stands. If the motion sensor was asked for and
// refused, or is not there, tilt cannot be chosen: the buttons are in use.
function showSteerChoice() {
  ui.setSteerChoice(input.tiltPossible ? input.choice : 'buttons', input.tiltPossible);
}
ui.onSteerChoice = (way) => {
  if (state !== 'title' || admin.open) return;
  input.choose(way);
  try {
    window.localStorage.setItem(STEERING_KEY, way);
  } catch (error) { /* not remembered, that is all */ }
  showSteerChoice();
};

ui.onRecenter = () => {
  input.calibrate();
  ui.notice(CONTENT.text.recentered, 1.5);
};

// --- Pausing ---------------------------------------------------------------------
// The ride pauses if the player switches tabs or apps, or turns their phone
// onto its side (or back upright) mid-ride. It only resumes when they tap
// Continue, so nobody comes back to a ride that is already hurtling along.
function pauseRide() {
  if (paused || (state !== 'riding' && state !== 'countdown')) return;
  paused = true;
  audio.pause();                      // the music stops exactly where it is, and carries on from there
  ui.showPaused(true);
  draw();                             // one more picture, without the landmarks' labels, to sit behind the Paused screen
}

ui.onResume = () => {
  if (!paused || admin.open) return;
  paused = false;
  audio.wake();
  audio.resume();
  ui.showPaused(false);
  keepScreenAwake();
  // Was the phone turned while the ride was under way? Then "straight" has to
  // be found again: however the phone is being held NOW is straight. (Every
  // reading from before the turn was thrown away when the turn happened, so
  // this can only go by readings taken since.)
  if (turnedWhilePlaying && state === 'riding') {
    turnedWhilePlaying = false;
    input.calibrate();
    if (input.mode === 'tilt') ui.notice(CONTENT.text.recentered, 1.5);
  }
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseRide();
    audio.pause();                    // no sound from a page nobody is looking at (the end screen's clip, for one)
  } else if (!paused) {
    audio.resume();                   // (a paused ride stays silent until Continue is tapped)
  }
});

// --- Turning the phone ------------------------------------------------------------
// The game plays with the phone upright or on its side, and style.css fits
// every screen to either shape. But a turn in the middle of a ride changes
// everything at once: the picture is redrawn in a new shape, the HUD moves,
// and tilting "left" and "right" now means a different pair of the phone's
// edges. So a turn during the countdown or the ride pauses the game, and
// Continue re-centers tilt (see ui.onResume above).
//
// HOW A TURN IS DETECTED. The browser reports which way up the SCREEN is, as
// an angle: 0 with the phone upright, 90 or 270 with it on one side or the
// other. A turn is that angle changing. It is not the picture changing shape:
// dragging a laptop window from wide to tall changes the shape, but the angle
// stays 0, so resizing a window never pauses the game. (Nor does a phone's
// address bar sliding away, which also changes the shape and not the angle.)
// Only devices with a touch screen are watched at all.
//
// The game never tries to lock the screen one way up or to go full-screen
// (most phones refuse both): it simply plays in whichever shape it is given.
const touchDevice = navigator.maxTouchPoints > 0 || window.matchMedia('(any-pointer: coarse)').matches;

// Which way up is the screen, in degrees? null if this browser cannot say.
function screenAngle() {
  const orientation = window.screen && window.screen.orientation;
  if (orientation && typeof orientation.angle === 'number') return orientation.angle;
  if (typeof window.orientation === 'number') return window.orientation;      // older iPhones
  return null;
}
const pictureIsWide = () => window.innerWidth > window.innerHeight;
let lastScreenAngle = screenAngle();
let pictureWasWide = pictureIsWide();

// Called whenever a turn might have happened. Browsers announce a turn in up
// to three ways, so all three lead here; whichever arrives first finds the
// angle changed, and the others then find nothing new.
function lookForTurn() {
  const angle = screenAngle(), wide = pictureIsWide();
  // A very old browser that reports no angle: go by the picture changing
  // between tall and wide instead (still on touch devices only).
  const turned = angle !== null ? angle !== lastScreenAngle : wide !== pictureWasWide;
  lastScreenAngle = angle;
  pictureWasWide = wide;
  if (turned && touchDevice) phoneTurned();
}
if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
  window.screen.orientation.addEventListener('change', lookForTurn);
}
window.addEventListener('orientationchange', lookForTurn);
window.addEventListener('resize', lookForTurn);

function phoneTurned() {
  // Whatever the tilt sensor said before the turn no longer means anything.
  input.forgetTilt();
  if (state === 'riding' || state === 'countdown') {
    turnedWhilePlaying = true;
    if (state === 'countdown') restartCountdown();      // 3-2-1 again from the top, once Continue is tapped
    pauseRide();                                        // (already paused? then it stays paused)
  }
}

// --- Screen wake lock ---------------------------------------------------------------
// With tilt steering nobody touches the screen, so phones would dim and lock
// mid-ride. A wake lock asks the phone to stay on. Not every browser has it;
// where it is missing the ride still works.
let wakeLock = null;
async function keepScreenAwake() {
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
  } catch (error) {
    // Refused (low battery mode, for example). Nothing to do.
  }
}
function releaseScreen() {
  if (wakeLock) wakeLock.release().catch(() => {});
  wakeLock = null;
}

// --- Block scrolling, zooming and menus -----------------------------------------------
// (Anything that needs to scroll opts out by having the class "scrollable".)
document.addEventListener('touchmove', (event) => {
  if (!event.target.closest || !event.target.closest('.scrollable')) event.preventDefault();
}, { passive: false });
document.addEventListener('gesturestart', (event) => event.preventDefault());   // iPhone pinch
document.addEventListener('dblclick', (event) => event.preventDefault());       // double-tap zoom
if (window.matchMedia('(pointer: coarse)').matches) {
  // The long-press menu, on touch devices only (right-click still works on a
  // laptop). Anything with the class "selectable" keeps it, so its text can be
  // copied: that is the debug error box.
  document.addEventListener('contextmenu', (event) => {
    if (!event.target.closest || !event.target.closest('.selectable')) event.preventDefault();
  });
}

// =============================================================================
// The game loop
// =============================================================================

// One step of game time. `dt` is the seconds since the last frame, so the ride
// runs at the same real-world speed on a 30, 60 or 120 frames-per-second screen.
function update(dt) {
  input.update(dt);
  ui.setSteerHeld(input.pressing);    // (lights the steering button that is being held, if the buttons are on screen)
  ui.update(dt);                      // counts down the notice on screen, if there is one
  worldTime += dt * monkeyScene.timeScale * Math.min(1, pursuit.timeScale);      // (the gold and salt turn slowly too, in the monkeys' slow motion)

  if (state === 'countdown') {
    countdownLeft -= dt;
    const number = Math.ceil(countdownLeft);
    if (number !== countdownShown && number > 0) {
      countdownShown = number;
      ui.showCountdown(number);
    }
    if (countdownLeft <= 0) startRide();
  }

  // THE OPERATOR'S JETPACK (admin.js): the cart is off the track, flying, and
  // the ride waits for it to land. Nothing is collected and nothing is hit.
  if (state === 'riding' && fly.on) {
    flyStep(dt);
    return;
  }

  if (state === 'riding' || state === 'finished') {
    road.frameAt(ride.distance, here);
    const noseBefore = ride.distance + CART_NOSE;     // where the front of the cart was
    const distanceBefore = ride.distance;

    // THE FAST FINISH. After the look at the tomb the cart travels 1.5 times
    // as fast (sight.js says where, and how much: FAST_FINISH). It is done by
    // letting the cart's own clock run fast: in this frame `dt` seconds have
    // passed on the player's watch, and `step` seconds on the cart's clock.
    // Everything about moving ALONG the track uses `step`. Everything else
    // (steering, messages, the pause after a hit) uses `dt`, so it feels and
    // reads exactly as it did before the speed-up.
    // (Extreme mode's monkeys bring MEGA SLOW MOTION: during their scene the
    // cart's clock barely moves at all. See "The monkeys' scene". So does
    // their chase for the pineapple, which may end in the Nitrogen Boost:
    // then the cart's clock runs three times as fast for a moment.)
    ride.pace = sight.paceAt(ride.distance);
    const step = dt * ride.pace * monkeyScene.timeScale * pursuit.timeScale;

    // Speed: chase the track's cruising speed. After the finish line, brake to a stop.
    if (state === 'riding') {
      ride.speed = followSpeed(ride.speed, Math.max(here.speed, SLOWEST_RIDE_SPEED), here.tangent.y, step);
    } else {
      ride.speed = Math.max(0, ride.speed - FINISH_BRAKING * step);
    }
    ride.distance = Math.min(ride.distance + ride.speed * step, track.length - 2);
    hitGrace = Math.max(0, hitGrace - dt);
    shakeLeft = Math.max(0, shakeLeft - dt);

    if (state === 'riding') {
      ride.time += dt;

      // Steering: lean slides the cart sideways, up to the rails. (The detour
      // is much narrower. And nobody steers during the monkeys' scene.)
      const slideMost = onDetour ? DETOUR_MAX_SLIDE : MAX_SLIDE;
      if (!sceneHolds()) ride.slide = clamp(ride.slide + input.lean * SLIDE_SPEED * dt, -slideMost, slideMost);

      // THE FORK (extreme mode): a cart that passes it hard against the
      // right-hand side rolls onto the detour, and at its far end rolls back.
      if (score.extreme && !onDetour && distanceBefore < DETOUR.leave && ride.distance >= DETOUR.leave && ride.slide >= DETOUR_ENTER_FROM) takeDetour();
      else if (onDetour && ride.distance >= DETOUR.rejoin) leaveDetour();
      aimShift.multiplyScalar(Math.exp(-dt / AIM_SETTLES));

      // What did the front of the cart reach during this frame? If it crossed
      // the stripe into the next zone, deal with everything before the stripe
      // first, then change zone, so each pickup lands on the right zone's scale.
      // (During extreme mode's Nitrogen Boost everything it PASSED is looked
      // at, in every lane: see touchBoosted.)
      const noseNow = ride.distance + CART_NOSE;
      const boosted = pursuit.phase === 'boost';
      const reached = boosted ? touchBoosted : touch;
      let swept = noseBefore;
      while (ride.zone + 1 < track.zoneStart.length && noseNow >= track.zoneStart[ride.zone + 1]) {
        const justBeforeStripe = track.zoneStart[ride.zone + 1] - 0.000001;
        if (justBeforeStripe > swept) {
          course.sweep(swept, justBeforeStripe, ride.slide, reached, boosted);
          swept = justBeforeStripe;
        }
        enterZone(ride.zone + 1);
      }
      // (On the detour the cart meets the detour's own gold and salt, and its
      // pineapple; what lies on the main track meanwhile is out of reach.)
      if (onDetour) detour.sweep(swept, noseNow, ride.slide, reached, gotPineapple, boosted);
      else course.sweep(swept, noseNow, ride.slide, reached, boosted);

      // Extreme mode: books fly off the library's shelves onto the track.
      if (score.extreme) {
        books.update(noseNow, dt);
        books.sweep(noseBefore, noseNow, ride.slide, touchBook);
        // …the detour's spray where it skims the river, and its pineapple…
        const wasSkimming = detourView.skimming;
        detourView.update(onDetour, ride.distance, ride.slide, ride.speed * ride.pace * (onDetour ? detour.stretch : 1) * pursuit.timeScale, dt * Math.min(1, pursuit.timeScale));
        if (detourView.skimming && !wasSkimming) audio.effect('splash');
        pineappleView.update(ride.time);
        // …and the monkeys: the jar has just reached the number at which they
        // come (score.js), or their scene is under way, or they are stealing.
        // (They wait for the chase for the pineapple to be over.)
        if (score.monkeys === 'coming' && monkeyScene.phase === 'none' && pursuit.phase === 'none') monkeysCome(noseNow);
        runMonkeyScene(dt, noseNow);
        if (score.pranked) monkeys.update(noseNow, dt, Math.max(ride.speed, SLOWEST_RIDE_SPEED) * ride.pace * monkeyScene.timeScale);
        // …and their chase for the pineapple: it begins when the cart reaches
        // the place picked for it as the pineapple was picked up. (If the
        // cart is already on the lift hill, or has nothing left for them to
        // take, it is called off: only the operator's tools can do that.)
        if (pursuit.armed && pursuit.phase === 'none' && monkeyScene.phase === 'none' && score.monkeys !== 'coming') {
          if (!score.pineapple || score.monkeys !== 'none' || ride.distance > pursuit.latest + 8) pursuit.armed = false;
          else if (ride.distance >= pursuit.at) beginChase();
        }
        runChase(dt);
      }

      // Keep the HUD up to date. The scale swings smoothly toward its new position.
      scaleShown += (score.tilt - scaleShown) * (1 - Math.exp(-dt * SCALE_SETTLE));
      showScore();
      ui.setProgress((ride.distance - track.startDistance) / (track.finishDistance - track.startDistance));
      showFacts(dt);
      keepMessagesOffRoad(dt);
      cueMusic();

      if (ride.distance >= track.finishDistance) finishRide();
    }
  }
}

// Fact banners. A banner goes up as the cart rolls onto the calm stretch its
// fact belongs to, and comes down when the cart leaves that stretch (or after
// FACT_SECONDS_MOST, if the cart is dawdling). Each fact is shown once a ride.
function showFacts(dt) {
  if (factShowing) {
    factShownFor += dt;
    const left = ride.distance < factShowing.from || ride.distance >= factShowing.to;
    // (A fact that came up during extreme mode's Nitrogen Boost stays long
    // enough to be read, however fast its stretch of track went by.)
    const stillRead = factShownFor < factReadFor;
    if ((left && !stillRead) || factShownFor >= FACT_SECONDS_MOST) {
      ui.hideFact();
      factShowing = null;
    }
  }
  // (None begins while the monkeys chase the cart for the pineapple: the
  // camera is outside the cart, or the tapping game is up.)
  if (!factShowing && ride.time >= FACT_WAITS && !chaseHolds() && pursuit.outside === 0) {
    for (const stop of factStops) {
      if (stop.shown || ride.distance < stop.from || ride.distance > stop.to - (stop.wholeStretch ? 0 : FACT_NEEDS)) continue;
      stop.shown = true;
      factShowing = stop;
      factShownFor = 0;
      factReadFor = pursuit.phase === 'boost' ? CHASE.factReads : 0;
      ui.showFact(stop.text, CONTENT.zones[stop.zone].color, stop.source);     // (the source is shown under the fact once content.js has one)
      break;
    }
  }
}

// Messages keep off the road. Facts and bonuses are only ever shown where the
// road ahead is clear. But a few messages can turn up anywhere ("Jar full!",
// "Tilt re-centered"), and one of those must not hide what is coming. So,
// while a message is showing: look at everything on the track that the cart
// will reach in the next couple of seconds, and if the message panel is in
// front of any of it, the panel steps aside until it is not.
//   • On a phone held sideways the panel is at the top of the screen, in the
//     sky. There it keeps clear of obstacles, gold and salt alike. (It matters
//     in the few places where the track ahead climbs up the picture: the foot
//     of the big drop is the main one.)
//   • On an upright phone or a laptop the panel sits low, just above the cart,
//     where gold and salt slide under it in their last moment before the cart
//     scoops them up. That is how it has always been, and it stays. There the
//     panel steps aside only for an obstacle.
const ROAD_PICKUP_SIZE = 0.6;         // gold and salt fill a space this far each way from their middle, meters
const ROAD_MARGIN = 0.03;             // room to spare around each thing, in picture units (the whole picture is 2 across)
const roadSpot = new THREE.Vector3(), roadRight = new THREE.Vector3(), roadUp = new THREE.Vector3(), roadBack = new THREE.Vector3();
function keepMessagesOffRoad(dt) {
  if (pursuit.phase === 'boost') {
    // (Extreme mode's Nitrogen Boost: nothing on the road can hurt the cart
    // and nothing needs dodging, so a message stays where it can be read.)
    asideLeft = 0;
    ui.stepAside(false);
    return;
  }
  const box = ui.messagesBox();       // where the panel is in the picture; null while no message is showing
  asideLeft = box ? Math.max(0, asideLeft - dt) : 0;
  // (Extreme mode: while a book is flying in or lying on the track ahead, a
  // panel that sits low on the screen steps aside for it, as for an obstacle.)
  if (box && !box.atTop && score.extreme && books.active) asideLeft = ASIDE_SECONDS;
  if (box) {
    const items = course.items;       // everything on the track, in the order the cart meets it
    if (roadIndex > 0 && items[roadIndex - 1].distance > ride.distance + 1) roadIndex = 0;     // the cart jumped backwards (a debug key)
    while (roadIndex < items.length && items[roadIndex].distance < ride.distance) roadIndex++;
    const speed = Math.max(ride.speed, SLOWEST_RIDE_SPEED) * ride.pace;      // how fast the ground is going by
    const from = ride.distance + CART_NOSE + ROAD_AHEAD[0] * speed, to = ride.distance + CART_NOSE + ROAD_AHEAD[1] * speed;
    for (let i = roadIndex; i < items.length && items[i].distance <= to; i++) {
      const item = items[i];
      if (item.taken || item.distance < from) continue;
      if (!box.atTop && item.kind !== 'hazard') continue;      // low down, only obstacles count (see above)
      // Where is it in the picture? Find the box that holds all eight corners
      // of the space it fills. (An item's matrix says where its middle is and
      // which way is "across", "up" and "back" there; the camera's matrices are
      // as last drawn.)
      const hazard = item.kind === 'hazard';
      const across = hazard ? OBSTACLE.wide / 2 : ROAD_PICKUP_SIZE, up = hazard ? OBSTACLE.tall / 2 : ROAD_PICKUP_SIZE, deep = hazard ? OBSTACLE.deep / 2 : ROAD_PICKUP_SIZE;
      roadRight.setFromMatrixColumn(item.matrix, 0);
      roadUp.setFromMatrixColumn(item.matrix, 1);
      roadBack.setFromMatrixColumn(item.matrix, 2);
      let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity, behind = false;
      for (let corner = 0; corner < 8 && !behind; corner++) {
        roadSpot.setFromMatrixPosition(item.matrix)
          .addScaledVector(roadRight, corner & 1 ? across : -across)
          .addScaledVector(roadUp, corner & 2 ? up : -up)
          .addScaledVector(roadBack, corner & 4 ? deep : -deep)
          .applyMatrix4(camera.matrixWorldInverse);
        if (roadSpot.z > -camera.near) {
          behind = true;              // (beside or behind the camera: not in the picture at all)
        } else {
          roadSpot.applyMatrix4(camera.projectionMatrix);
          left = Math.min(left, roadSpot.x);
          right = Math.max(right, roadSpot.x);
          bottom = Math.min(bottom, roadSpot.y);
          top = Math.max(top, roadSpot.y);
        }
      }
      // (ROAD_MARGIN: a little room to spare, because the picture moves on a frame before the panel can react.)
      if (!behind && left - ROAD_MARGIN < box.right && right + ROAD_MARGIN > box.left && bottom - ROAD_MARGIN < box.top && top + ROAD_MARGIN > box.bottom) {
        asideLeft = ASIDE_SECONDS;    // the panel is in front of it
        break;
      }
    }
  }
  ui.stepAside(asideLeft > 0);
}

// Put a camera in the cart: where the rider's eye is, looking down the track.
// The real camera is posed like this every frame. The sight check poses a
// stand-in camera the same way, to ask "what would the picture show from here?"
//   distance, slide : where the cart is (meters along the track, meters across the deck)
//   speed           : how fast it is going (the camera looks further ahead at speed)
//   lean            : how hard the player is steering, -1 to 1 (the camera tips a touch)
//   shake           : 0, or how strongly the camera is shaking after a hit (1 = this instant)
// Returns how far into the look at the tomb the camera is: 0 (not at all) to 1.
function poseCamera(cam, distance, slide, speed, lean, shake) {
  const motion = settings.reducedMotion ? MOTION.reduced : MOTION.full;
  const way = cam === camera ? road : track;       // (the real camera rides whichever track the cart is on; the sight check always rides the main one)

  // Where the cart is: on the deck, slid sideways, with the eye raised above it.
  way.frameAt(distance, here);
  eye.copy(here.pos)
    .addScaledVector(here.right, slide)
    .addScaledVector(here.up, EYE_HEIGHT);

  // Where to look: a point further down the track, slid sideways by the same
  // amount. Looking ahead (further at speed) swings the view into curves early,
  // which is both more comfortable and easier to play.
  // (On the fast finish it looks further still: LOOK_AHEAD_FAST. That comes
  // on, like the speed-up itself, over a few meters.)
  const fast = (sight.paceAt(distance) - 1) / (FAST_FINISH.pace - 1 || 1);      // 0 = ordinary speed … 1 = the full fast finish
  const further = cam === camera ? 1 + (BOOST_LOOKS_AHEAD - 1) * boosting() : 1;   // (the real camera, in extreme mode's Nitrogen Boost)
  way.frameAt(distance + (LOOK_AHEAD + speed * LOOK_AHEAD_PER_SPEED) * (1 + (LOOK_AHEAD_FAST - 1) * fast) * further, ahead);
  lookTarget.copy(ahead.pos)
    .addScaledVector(ahead.right, slide)
    .addScaledVector(ahead.up, LOOK_HEIGHT);
  if (cam === camera) lookTarget.add(aimShift);    // (just after extreme mode's fork: see takeDetour)

  // Widen the view slightly with speed (or, with reduced motion, hold it wide).
  // (The real camera's view widens further in extreme mode's Nitrogen Boost,
  // but never beyond the widest any screen is given.)
  let fov = baseFov + SPEED_FOV_BOOST * (motion.zoomWithSpeed ? clamp(speed / TOP_SPEED, 0, 1) : 1);
  if (cam === camera && motion.zoomWithSpeed) fov = Math.min(fov + BOOST_FOV * boosting(), Math.max(fov, WIDEST_VERTICAL_FOV));
  if (Math.abs(fov - cam.fov) > 0.01) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }

  // Roll: the camera tips with a fraction of the track's banking, plus a touch
  // more when the player leans. here.up is already tipped by the FULL bank, so
  // rotate it back by the difference.
  let roll = here.bank * motion.bankRoll + lean * motion.leanRoll;

  // Just hit an obstacle? Shake: a quick side-to-side rattle that dies away.
  if (shake > 0) {
    eye.addScaledVector(here.right, Math.sin(worldTime * 83) * SHAKE_SLIDE * shake);
    roll += Math.sin(worldTime * 67 + 1.7) * SHAKE_ROLL * shake;
  }
  const twist = roll - here.bank;
  cameraUp.copy(here.up).multiplyScalar(Math.cos(twist)).addScaledVector(here.right, Math.sin(twist));

  // That is the view from the cart: the eye at `eye`, facing `lookTarget`, with
  // `cameraUp` up. Keep a note of it (the cart's hood is drawn from here)…
  facing.setFromRotationMatrix(turning.lookAt(eye, lookTarget, cameraUp));
  cartEye.copy(eye);
  cartFacing.copy(facing);

  // …and then, at the top of the lift hill, the camera leaves it to look at the tomb.
  const look = turnToTomb(distance, slide, cam);

  cam.position.copy(eye);
  cam.quaternion.copy(facing);
  return look;
}

// The look at the tomb (explained beside TOMB_LOOK_LEAN at the top of this
// file). poseCamera has just worked out the view from the cart: the eye is at
// `eye`, looking at `lookTarget`, turned as `facing` says. This changes `eye`
// and `facing` to lean out and look at the tomb, and returns how far into the
// look the camera is: 0 (not at all: nothing is changed) to 1 (fully).
function turnToTomb(distance, slide, cam) {
  if (distance <= tombLook.begins || distance >= tombLook.ends) return 0;
  // It eases in as the cart nears the top of the hill, and out again at the top.
  const strength = THREE.MathUtils.smoothstep(distance, tombLook.begins, tombLook.full) *
                   (1 - THREE.MathUtils.smoothstep(distance, tombLook.eases, tombLook.ends));

  // Which way the cart view faces, as two angles: round to the right from
  // "north" (the bearing), and up from level (the pitch).
  gaze.copy(lookTarget).sub(eye).normalize();
  let bearing = Math.atan2(gaze.x, -gaze.z);
  let pitch = Math.asin(clamp(gaze.y, -1, 1));

  // Lean out: the eye goes across to the right-hand rail, and up a little.
  eye.addScaledVector(here.right, (TOMB_LOOK_LEAN - slide) * strength);
  eye.y += TOMB_LOOK_RISE * strength;

  // Half the picture's height and width, as slopes. This is where the shape
  // of the screen comes in: an upright phone's picture is narrow and tall, a
  // sideways phone's is wide and short.
  const slopeUp = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), slopeAcross = slopeUp * cam.aspect;
  const edgeAcross = Math.atan(LOOK_FITS_ACROSS * slopeAcross);
  const edgeUp = Math.atan(LOOK_FITS_UP * slopeUp), edgeDown = Math.atan(LOOK_FITS_DOWN * slopeUp);
  const labelUp = Math.atan(LOOK_LABEL_UP * slopeUp);

  // Find the LEAST turn (and tip) from the cart view that fits the tomb in.
  // Each pass: see where the tomb's outline and its label would be in the
  // picture, then turn just far enough to bring in whatever is outside. (One
  // pass is nearly right; a few more make it exact.)
  const outline = tombLook.outline, label = tombLook.label;
  for (let pass = 0; pass < 5; pass++) {
    const sinB = Math.sin(bearing), cosB = Math.cos(bearing), sinP = Math.sin(pitch), cosP = Math.cos(pitch);
    // How far left, right, down and up of the picture's middle the tomb
    // reaches, as angles; and how far above the middle its label's point is.
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity, labelAt = 0;
    for (let k = 0; k <= outline.length; k += 3) {
      const isLabel = k === outline.length;             // after the last corner, the label's point
      const x = (isLabel ? label[0] : outline[k]) - eye.x;
      const y = (isLabel ? label[1] : outline[k + 1]) - eye.y;
      const z = (isLabel ? label[2] : outline[k + 2]) - eye.z;
      const depth = Math.max(x * cosP * sinB + y * sinP - z * cosP * cosB, 1);     // meters ahead of the camera
      const across = Math.atan((x * cosB + z * sinB) / depth);
      const up = Math.atan((-x * sinB * sinP + y * cosP + z * cosB * sinP) / depth);
      left = Math.min(left, across);
      right = Math.max(right, across);
      if (isLabel) {
        labelAt = up;
      } else {
        low = Math.min(low, up);
        high = Math.max(high, up);
      }
    }
    // Turning right by an angle moves everything in the picture left by it.
    // It must be at least `right - edge` (to bring the right side in) and at
    // most `left + edge` (or the left side goes out).
    bearing += leastOf(right - edgeAcross, left + edgeAcross);
    // Tipping down by an angle moves everything up by it. It must be enough to
    // bring the tomb's foot in and to lift the label's point above the middle,
    // but not so much that the tomb's top goes out.
    pitch -= leastOf(Math.max(-edgeDown - low, labelUp - labelAt), edgeUp - high);
  }

  // That bearing and pitch, as a way of facing (level: no roll)…
  const sinB = Math.sin(bearing), cosB = Math.cos(bearing), sinP = Math.sin(pitch), cosP = Math.cos(pitch);
  turning.makeBasis(
    basisRight.set(cosB, 0, sinB),
    basisUp.set(-sinB * sinP, cosP, cosB * sinP),
    basisBack.set(-cosP * sinB, -sinP, cosP * cosB),
  );
  tombFacing.setFromRotationMatrix(turning);
  // …and the camera swings from the cart view toward it.
  facing.slerp(tombFacing, strength);
  return strength;
}

// The smallest change that is at least `atLeast` and at most `atMost`: none at
// all if 0 is between them. (If they cannot both be met, split the difference.)
function leastOf(atLeast, atMost) {
  if (atLeast > atMost) return (atLeast + atMost) / 2;
  return clamp(0, atLeast, atMost);
}

// How much of extreme mode's Nitrogen Boost is on: 0 (none: the ordinary
// speed, or slower) to 1 (the full boost).
function boosting() {
  return clamp((pursuit.timeScale - 1) / Math.max(RULES.extreme.boost - 1, 0.001), 0, 1);
}

// Put the real camera in the cart, with everything that travels with it.
let tombLookNow = 0;                  // how far into the look at the tomb the camera is at this moment, 0 to 1 (for the debug readout)
function placeCamera() {
  // (No shaking with reduced motion; the red flash and the lost speed still tell the story.)
  // (Extreme mode's Nitrogen Boost rattles the camera: most as it is set off, a little from then on.)
  const rattle = pursuit.phase === 'boost' ? boosting() * lerp(BOOST_RATTLE[1], BOOST_RATTLE[0], Math.exp(-pursuit.clock)) : 0;
  const shake = settings.reducedMotion ? 0 : Math.max(shakeLeft > 0 ? shakeLeft / SHAKE_SECONDS : 0, rattle);
  if (fly.on) {
    poseFlight();                     // (the operator's jetpack: the camera is wherever the cart has flown to)
    tombLookNow = 0;
  } else {
    tombLookNow = poseCamera(camera, ride.distance, ride.slide, ride.speed * (onDetour ? detour.stretch : 1) * Math.max(1, pursuit.timeScale), input.lean, shake);
  }

  // EXTREME MODE: the pineapple has just been thrown. The camera cuts to look
  // BACK down the track from the cart, at the pineapple and the monkeys.
  if (monkeyScene.phase === 'thrown' && !fly.on) {
    track.frameAt(ride.distance - LOOK_BACK, ahead);
    lookTarget.copy(ahead.pos).addScaledVector(ahead.up, LOOK_BACK_UP);
    eye.copy(cartEye).addScaledVector(here.up, 0.7);
    camera.position.copy(eye);
    camera.quaternion.setFromRotationMatrix(turning.lookAt(eye, lookTarget, here.up));
  }

  // EXTREME MODE: the chase for the pineapple. The camera steps outside the
  // cart, to a place behind it; walks round its right-hand side to a place
  // ahead of it, from where it looks back over the cart; and at the end
  // goes back the same way. (pursuit.outside says how far out of the cart
  // it is, and pursuit.round how far round: see OUTSIDE, at the top.)
  if (pursuit.outside > 0 && !fly.on) {
    road.frameAt(ride.distance, here);
    const a = OUTSIDE.behind, b = OUTSIDE.ahead, w = pursuit.round, side = pursuit.side;      // (side: round the cart's right, or its left)
    const round = THREE.MathUtils.degToRad(lerp(a.round, b.round, w)), far = lerp(a.far, b.far, w);
    eye.copy(here.pos)
      .addScaledVector(here.right, ride.slide + side * Math.sin(round) * far)
      .addScaledVector(here.up, lerp(a.up, b.up, w))
      .addScaledVector(here.tangent, -Math.cos(round) * far);
    lookTarget.copy(here.pos)
      .addScaledVector(here.right, ride.slide + side * lerp(a.look[0], b.look[0], w))
      .addScaledVector(here.up, lerp(a.look[1], b.look[1], w))
      .addScaledVector(here.tangent, lerp(a.look[2], b.look[2], w));
    outsideFacing.setFromRotationMatrix(turning.lookAt(eye, lookTarget, WORLD_UP));
    const swerve = Math.sin(Math.PI * pursuit.outside);
    camera.position.lerp(eye, pursuit.outside).addScaledVector(here.right, side * OUTSIDE.swerve[0] * swerve).addScaledVector(here.up, OUTSIDE.swerve[1] * swerve);
    camera.quaternion.slerp(outsideFacing, pursuit.outside);
  }

  // The cart's hood goes where the view from the cart is (poseCamera noted
  // it): just peeking in at the bottom of that view, and tipped with the lean.
  cartView.matrix.compose(cartEye, cartFacing, cartView.scale);
  cartView.matrixWorldNeedsUpdate = true;
  hood.position.y = -HOOD_DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * HOOD_PEEK;
  hood.rotation.z = -input.lean * 0.05;

  // The sky and ground travel with the camera, so their edges are never reached.
  sky.position.copy(camera.position);
  ground.position.set(camera.position.x, 0, camera.position.z);
}

// --- Fitting the picture to the screen -------------------------------------------------
let viewWidth = 0, viewHeight = 0, pixelRatio = 0;
let baseFov = 70;

// Checked every frame, because phones change size without warning (rotation,
// the address bar sliding away). Returns true if the size changed.
function fitToScreen() {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  if (width === viewWidth && height === viewHeight && ratio === pixelRatio) return false;
  if (width === 0 || height === 0) return false;
  viewWidth = width;
  viewHeight = height;
  pixelRatio = ratio;
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);

  // Field of view. A tall phone screen is narrow, so on phones we guarantee a
  // minimum side-to-side view; on wide laptop screens, a minimum up-down view.
  camera.aspect = width / height;
  const halfWidthAngle = THREE.MathUtils.degToRad(MIN_HORIZONTAL_FOV / 2);
  const fitted = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfWidthAngle) / camera.aspect));
  // How tall may the picture get? MAX_VERTICAL_FOV, on every screen down to
  // the shape TALLEST_SHAPE. A screen taller than that would lose view at the
  // sides (and with it, sight of obstacles in the outer lanes on a bend), so
  // there the picture is allowed to grow taller instead: exactly as much as
  // keeps the side-to-side view that the TALLEST_SHAPE screen has.
  let tallest = MAX_VERTICAL_FOV;
  if (camera.aspect < TALLEST_SHAPE) {
    const sideSlope = Math.tan(THREE.MathUtils.degToRad(MAX_VERTICAL_FOV / 2)) * TALLEST_SHAPE;     // half the side-to-side view, as a slope
    tallest = Math.min(THREE.MathUtils.radToDeg(2 * Math.atan(sideSlope / camera.aspect)), WIDEST_VERTICAL_FOV);
  }
  baseFov = clamp(fitted, MIN_VERTICAL_FOV, tallest);
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  if (DEBUG) checkSightSoon();        // a new shape of picture: check again that every obstacle is seen in time
  return true;
}

// Place the camera, stream the world, draw one picture.
function draw() {
  placeCamera();
  trackView.update(camera.position, VIEW_DISTANCE);          // build track coming into view, delete track left behind
  itemView.update(camera.position, VIEW_DISTANCE, worldTime, pursuit.outside > 0 ? CHASE.lensClear * pursuit.outside : 0);     // show the gold, salt and obstacles in view (but none right in front of a camera that is outside the cart)
  // …and the scenery, landmarks and labels. (Labels keep clear of the HUD, and are left out of the picture behind the Paused screen.)
  scenery.update(camera, VIEW_DISTANCE, SCENERY_DENSITY, ui.hudReach(), !paused && pursuit.outside === 0);     // (nor while the camera is outside the cart, in the chase for the pineapple)
  renderer.render(scene, camera);
}

// --- The loop itself -----------------------------------------------------------------------
let lastTime = 0;
let smoothedFrameTime = 1 / 60;
let debugTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);

  // Seconds since the last frame. Capped, so that returning from another tab
  // (when a lot of time has passed) doesn't fling the cart down the track.
  const dt = lastTime === 0 ? 0 : Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  const resized = fitToScreen();
  if (!paused) update(dt);

  // Only redraw when something can have changed. Sitting on the start, paused
  // or end screen costs nothing, which keeps phones cool before the ride.
  const moving = !paused && (state === 'countdown' || state === 'riding' || ride.speed > 0);
  if (moving || resized) draw();

  if (DEBUG) showDebugReadout(dt);
}

// =============================================================================
// Debug tools (only with ?debug=1 in the page address)
// =============================================================================
// The readout is one short line in the corner, so that it never covers the
// track ahead. Tap it for the full readout; tap again to shrink it.
function showDebugReadout(dt) {
  if (dt > 0) smoothedFrameTime += (dt - smoothedFrameTime) * 0.05;
  debugTimer += dt;
  if (debugTimer < 0.25) return;      // refresh four times a second
  debugTimer = 0;
  const info = renderer.info.render;
  const sightShort = sightReport === null ? 'sight …' : (sightReport.ok ? 'sight ok' : 'SIGHT FAIL');
  const fine = sightReport === null ? null : sightReport.ok;      // colors the readout's small tab on the start and end screens: green, or red
  const angle = screenAngle();
  ui.showDebug(
    // The short line. (The sight result comes first: on a narrow screen the end of the line is cut off.)
    `${sightShort} · jar ${score.jar} · ${(1 / smoothedFrameTime).toFixed(0)} fps · ${info.calls} draws · ${(info.triangles / 1000).toFixed(1)}k tris`,
    // The rest:
    `Niger Rush, ${BUILD}\n` +
    `state ${state}${paused ? ' (paused)' : ''}   zone ${ride.zone + 1} of ${track.zoneStart.length}${testRide ? '   TEST RIDE (operator tools used)' : ''}${fly.on ? '   FLYING' : ''}\n` +
    `ride time ${ride.time.toFixed(1)} s   zones began at ${ride.zoneBeganAt.map((t) => t.toFixed(1)).join(', ')} s\n` +
    `dist ${ride.distance.toFixed(0)} / ${track.finishDistance} m   speed ${(ride.speed * ride.pace).toFixed(1)} m/s${ride.pace > 1 ? ` (pace ×${ride.pace.toFixed(2)})` : ''}\n` +
    `lean ${input.lean.toFixed(2)}   slide ${ride.slide.toFixed(1)} m${onDetour ? '  ON THE DETOUR' : ''}${score.pineapple ? '  has the pineapple' : ''}${monkeyScene.phase !== 'none' ? `  monkeys: ${monkeyScene.phase}` : ''}${pursuit.phase !== 'none' ? `  chase: ${pursuit.phase} ×${pursuit.timeScale.toFixed(2)}` : pursuit.armed ? `  chase at ${pursuit.at.toFixed(0)} m` : ''}\n` +
    `screen ${viewWidth}×${viewHeight}, turned ${angle === null ? '?' : angle + '°'}   look at tomb ${Math.round(tombLookNow * 100)}%\n` +
    `score ${score.total}   x${score.multiplier} (streak ${score.streak})   hits ${score.hits}${score.extreme ? ` books ${score.bookHits}` : ''}\n` +
    `scale: gold ${score.pan.gold}  salt ${score.pan.salt}  ${score.heavy ? score.heavy + ' too heavy' : 'level'}  (zone would end ${score.balance})\n` +
    `candy jar ${score.jar} of ${score.target}${score.extreme ? ' EXTREME' : ''} (most ${score.jarBest})   not counted: ${score.lost.gold} gold-heavy, ${score.lost.salt} salt-heavy   spilled ${score.lost.crash}\n` +
    `${describeTally()}\n` +
    `${describeSight()}\n` +
    `${audio.describe()}\n` +
    input.describe(),
    fine,
  );
}

// The candy tally (see the bottom of score.js): every finished ride on this
// device. The open readout also has a Clear button for it (ui.js shows it).
function describeTally() {
  const { rides, wins, topFifth, extremeRides, extremeBest, extremeWins, extremeAtMonkeys } = tally.summary();
  const many = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const ordinary = rides === 0
    ? 'candy tally: no finished rides on this device yet'
    : `candy tally: ${many(rides, 'ride')}, ${many(wins, 'win')}; the top fifth reached a jar of ${topFifth} (${RULES.jarToWin} wins today)`;
  // Extreme rides are counted apart: that ride is harder, so its jars say nothing about the ordinary one.
  const extreme = extremeRides === 0
    ? 'extreme tally: no finished rides yet'
    : `extreme tally: ${many(extremeRides, 'ride')}, ${many(extremeWins, 'win')}; the best jar was ${extremeBest}; ${extremeAtMonkeys} reached the monkeys' ${RULES.extreme.monkeysAt} (${RULES.extreme.jarToWin} wins today)`;
  return `${ordinary}\n${extreme}`;
}

// The sight check (see sight.js): can every row of obstacles be seen for its
// last 2 seconds? That means not hidden by the track or by scenery, AND inside
// the picture this screen shows. The second part depends on the shape of the
// screen, so the check runs a moment after start-up (so that it does not hold
// up the first picture) and again whenever the picture changes shape: a phone
// turned on its side, a laptop window resized.
let sightReport = null;               // null while a check is waiting to run
let sightShape = '';                  // the screen shape the last check was made for
let sightTimer = 0;

// For the check: "the picture", as the real camera would show it. A stand-in
// camera (it never draws anything) is posed exactly as the real one would be.
const standIn = new THREE.PerspectiveCamera(70, 1, 0.3, 800);
const spot = new THREE.Vector3();
const picture = {
  // Stand the camera where the rider's eye is when the cart is at `distance`,
  // slid `slide` meters across the deck, on a clean ride.
  from(distance, slide) {
    poseCamera(standIn, distance, slide, sight.speedAt(distance), 0, 0);
    standIn.updateMatrixWorld();
  },
  // Is this point of the world inside the picture from there?
  holds(x, y, z) {
    spot.set(x, y, z).applyMatrix4(standIn.matrixWorldInverse);
    if (spot.z > -standIn.near) return false;                         // behind the camera
    spot.applyMatrix4(standIn.projectionMatrix);                      // where in the picture: -1 to 1 across, -1 to 1 up
    return Math.abs(spot.x) <= PICTURE_EDGE && Math.abs(spot.y) <= PICTURE_EDGE;
  },
};

function checkSightSoon() {
  sightReport = null;
  window.clearTimeout(sightTimer);
  sightTimer = window.setTimeout(checkSight, 300);
}

function checkSight() {
  standIn.aspect = camera.aspect;     // the same shape of picture as the real camera…
  standIn.fov = 0;                    // …and its view angle is set afresh by the first pose
  sightShape = `${viewWidth}×${viewHeight}${settings.reducedMotion ? ', reduced motion' : ''}`;
  // (Extreme mode's course is checked: it has every obstacle the ordinary one has, and more.)
  sightReport = checkSightLines(sight, extremeCourse, (ax, ay, az, bx, by, bz) => scenery.blocks(ax, ay, az, bx, by, bz), picture);
  // If scenery, the track or the edge of the picture hides a row, say so
  // loudly: console.error puts it in the red error box on screen.
  if (!sightReport.ok) console.error(describeSight());
}

function describeSight() {
  if (sightReport === null) return 'sight lines: checking…';
  const { rows, shortest, least, hidden } = sightReport;
  if (hidden.length > 0) {
    // Name each hidden row by how far along the track it is, with how long it is in view.
    return `SIGHT LINES: on a ${sightShape} screen, ${hidden.length} of ${rows.length} rows are in view for less than ${SIGHT_SECONDS} s: ` +
      hidden.map((row) => `${row.distance.toFixed(0)} m (${row.clearFor} s)`).join(', ');
  }
  return `sight lines ok on a ${sightShape} screen: ${rows.length} rows, each in view for its last ${SIGHT_SECONDS} s` +
    (shortest ? ` (least: ${shortest.clearFor} s at ${shortest.distance.toFixed(0)} m;` +
                ` least of an obstacle on screen: ${Math.round(least.onScreen * 100)}% at ${least.distance.toFixed(0)} m)` : '');
}

if (DEBUG) {
  // Number keys jump straight to a zone (1, 2 or 3 for the three zones), handy
  // for testing or demonstrating one part. Jumping makes the ride clock and the
  // score meaningless.
  window.addEventListener('keydown', (event) => {
    const zone = Number(event.key) - 1;
    if (state === 'riding' && zone >= 0 && zone < track.zoneStart.length) {
      stopChase();                      // (the chase for the pineapple, if it was under way or still to come)
      ride.distance = Math.max(track.zoneStart[zone], track.startDistance);
      road = track;                     // (every zone begins on the main track)
      onDetour = false;
      ride.slide = clamp(ride.slide, -MAX_SLIDE, MAX_SLIDE);
      ride.speed = track.frameAt(ride.distance, here).speed;
      if (zone !== ride.zone) enterZone(zone);
      // Every zone begins before the look at the tomb: so the slow song, from the top, with both music cues still to come.
      cued.look = false;
      cued.fast = false;
      audio.rideBegins();
    }
  });
  // Lets the browser console (and automated tests) peek at the game.
  window.__ride = {
    ride, track, trackView, get course() { return course; }, ordinaryCourse, extremeCourse, books, monkeys, itemView, scenery, score, sight, input, ui, audio, settings, renderer, scene, camera, hood,
    detour, detourView, pineappleView, monkeyScene, isOnDetour: () => onDetour, detourRules: { enterFrom: DETOUR_ENTER_FROM, maxSlide: DETOUR_MAX_SLIDE, leave: DETOUR.leave, rejoin: DETOUR.rejoin },
    factStops, picture, checkSight, tombLook, tally, rules: RULES,
    getState: () => state, isPaused: () => paused, getExtreme: () => extremeChosen, getSightReport: () => sightReport,
    getTombLook: () => tombLookNow,
    admin, fly, isTest: () => testRide,
    pursuit, cartModel, chase: CHASE, outsideView: OUTSIDE, liftHill, chaseSpots,
  };
  // The Clear button in the open readout empties the candy tally.
  ui.onClearTally = () => tally.clear();
}

// =============================================================================
// Start-up
// =============================================================================
// Is this the content.js that goes with these files? Stage D added two
// sections to it, and the music added a third and a line for the start
// screen. If the site still has an older content.js, say so in plain words
// (the safety net in index.html shows the message) instead of failing with a
// puzzling error.
for (const section of ['howTo', 'candy', 'sound', 'tagline']) {
  if (!CONTENT[section]) throw new Error(`content.js has no "${section}" section. Make sure the newest content.js is uploaded.`);
}
// (The newest content.js says whether sound starts on, and names the two end
// clips correctly. An older one would run, but with those two clips silent.)
if (typeof CONTENT.sound.startsOn !== 'boolean') {
  throw new Error('content.js has no "startsOn" setting in its "sound" section. Make sure the newest content.js is uploaded.');
}
// (And the newest content.js has the words for extreme mode, and the list of
// the prize pictures' names.)
if (!CONTENT.candy.extreme) {
  throw new Error('content.js has no "extreme" words in its "candy" section. Make sure the newest content.js is uploaded.');
}
if (!Array.isArray(CONTENT.candy.photos) || !Array.isArray(CONTENT.candy.smallPhotos)) {
  throw new Error('content.js has no "photos" and "smallPhotos" lists in its "candy" section. Make sure the newest content.js is uploaded.');
}
if (!CONTENT.candy.extreme.monkeysAlert || !CONTENT.candy.extreme.throwPrompt) {
  throw new Error('content.js has no words for extreme mode\'s monkeys ("monkeysAlert", "throwPrompt") in its "candy" section. Make sure the newest content.js is uploaded.');
}
// (And the words of the chase for the pineapple.)
if (!CONTENT.candy.extreme.saveAlert || !CONTENT.candy.extreme.savePrompt || !CONTENT.candy.extreme.boostButton || !CONTENT.candy.extreme.lostAlert) {
  throw new Error('content.js has no words for the chase for the pineapple ("saveAlert", "savePrompt", "boostButton", "lostAlert") in its "candy" section. Make sure the newest content.js is uploaded.');
}
// (And the words for the steering buttons and for choosing them.)
if (!CONTENT.text.steerButtons || !CONTENT.text.chooseTilt || !CONTENT.text.chooseButtons) {
  throw new Error('content.js has no words for the steering buttons ("steerButtons", "chooseTilt", "chooseButtons") in its "text" section. Make sure the newest content.js is uploaded.');
}
// (And the words of the operator's menu: admin.js.)
if (!CONTENT.operator || !CONTENT.operator.testTag) {
  throw new Error('content.js has no "operator" section (the words of the operator\'s menu). Make sure the newest content.js is uploaded.');
}
// The candy words mention the rule's numbers: how many candies win, how many
// a crash spills, how many win in extreme mode, how many a flying book knocks
// out, the jar count at which extreme mode's monkeys come, how many taps
// in how many seconds throw them the pineapple, how many in how many save
// it from them in their chase for it, and how fast the Nitrogen Boost is.
ui.init(BUILD_LABEL, {
  target: RULES.jarToWin,
  spill: RULES.jarSpill,
  extremeTarget: RULES.extreme.jarToWin,
  book: RULES.bookSpill,
  monkeys: RULES.extreme.monkeysAt,
  taps: RULES.extreme.throwTaps,
  seconds: RULES.extreme.throwSeconds,
  saveTaps: RULES.extreme.saveTaps,
  saveSeconds: RULES.extreme.saveSeconds,
  boost: RULES.extreme.boost,
});
ui.setReducedMotion(settings.reducedMotion);
audio.init(CONTENT.sound);            // (sound starts on unless content.js or the player says otherwise; nothing can sound before the first tap)
ui.setSound(audio.on);
// The operator's menu (admin.js): hand it the things this file does for its tools.
admin.init({
  canOpen: () => state === 'title' || state === 'finished' || ((state === 'riding' || state === 'countdown') && (paused || !sceneHolds())),
  opened: () => pauseRide(),          // (a ride under way waits behind the Paused screen, and goes on from Continue)
  status: () => ({ ride: state === 'riding' && monkeyScene.phase === 'none' && pursuit.phase === 'none', flying: fly.on }),
  invalid: voidRide,
  testEnd: showTestEnd,
  candy: setCandy,
  jetpack: () => { if (fly.on) land(); else takeOff(); },
  land: () => { if (state === 'riding' && fly.on && !paused) land(); },
  map: mapOfRide,
  teleport: (distance, onTheDetour) => {
    placeCart(distance, onTheDetour, 0);
    ui.notice(CONTENT.operator.teleported, 2.5);
  },
});
input.attach(canvas);
input.choose(rememberedSteering() || 'tilt');       // how this player steered last time (a phone or tablet): tilt, unless they chose the buttons
showSteerChoice();
resetRide();                          // score 0, empty scale, everything in place
fitToScreen();
draw();                               // one picture, so the track is visible behind the start screen

window.__gameReady = true;            // tells the safety net in index.html that loading worked
ui.hideLoading();
ui.showStart();
requestAnimationFrame(frame);
