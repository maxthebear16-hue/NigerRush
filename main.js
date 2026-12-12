// =============================================================================
// main.js — the game loop and the state machine
// =============================================================================
// This is the conductor. It owns:
//
//   • the STATE MACHINE: which part of the experience we are in
//         title → countdown → riding → finished → (Play Again) → countdown …
//
//   • the GAME LOOP: about 60 times a second it
//         1. reads the steering       (input.js)
//         2. moves the cart along     (using the lookup table from track.js)
//         3. collects and collides    (items.js says what was touched, score.js keeps count)
//         4. places the camera        (first-person, rolling with the banking)
//         5. draws the picture        (Three.js)
//
// Everything else lives in its own file: track.js (the track), items.js (gold,
// salt and obstacles), score.js (the scoring rules), zones.js (scenery and
// landmarks), sight.js (can the rider see what is coming?), input.js
// (steering), ui.js (screens and HUD), content.js (all words and colors).
// =============================================================================

import * as THREE from 'three';
import { CONTENT } from './content.js';
import { TRACK, buildTrack, makeFrame, followSpeed, TrackView, MeshBuilder } from './track.js';
import { buildCourse, ItemView, OBSTACLE } from './items.js';
import { Score } from './score.js';
import { makeSight, checkSightLines, SIGHT_SECONDS } from './sight.js';
import { Scenery, obstacleShapes } from './zones.js';
import { input } from './input.js';
import { ui } from './ui.js';

// Shown small on the start screen so you can tell which version is live.
const BUILD_LABEL = 'Stage C · scenery and landmarks';

// --- Tuning: the numbers that shape how the ride feels -------------------------
const MAX_PIXEL_RATIO = 2;          // never draw more than 2x pixels (saves phone GPUs)
const VIEW_DISTANCE = 320;          // only the world within this many meters of the cart exists
const SCENERY_DENSITY = 1;          // 1 = all the scenery. (Stage E will lower this on slow phones.)
const FOG_START = 0.3;              // fog begins at 30% of the view distance…
const FOG_END = 0.95;               // …and hides everything by 95% of it

const EYE_HEIGHT = 1.9;             // camera height above the deck, meters
const LOOK_AHEAD = 9;               // the camera looks at a point this far down the track…
const LOOK_AHEAD_PER_SPEED = 0.22;  // …plus this many meters for every m/s of speed
const LOOK_HEIGHT = 0;              // height of that point above the deck (lower = camera tips down more)

const SLIDE_SPEED = 11;             // sideways speed at full lean, meters per second
const MAX_SLIDE = TRACK.width / 2 - TRACK.railWidth - 0.9;   // how far from center the cart can slide
const SLOWEST_RIDE_SPEED = 6;       // the cart never crawls slower than this, so every ride finishes
const FINISH_BRAKING = 8;           // how hard the cart brakes after the finish line, m/s per second
const COUNTDOWN_SECONDS = 3;

const CART_NOSE = 1.5;              // the front of the cart is this far ahead of the rider's eye, meters
const HIT_SPEED_KEPT = 0.55;        // hitting an obstacle leaves the cart with this share of its speed
const HIT_GRACE = 0.7;              // seconds after a hit during which another obstacle does not count
const SHAKE_SECONDS = 0.4;          // how long the camera shakes after a hit
const SHAKE_SLIDE = 0.12;           // how far it shakes side to side, meters…
const SHAKE_ROLL = 0.03;            // …and how far it rocks, radians (about 2 degrees)
const SCALE_SETTLE = 9;             // how quickly the HUD's scale swings to a new position (higher = snappier)

const MIN_HORIZONTAL_FOV = 58;      // degrees. On tall phone screens, guarantee this much side-to-side view
const MIN_VERTICAL_FOV = 62;        // degrees. On wide laptop screens, guarantee this much up-down view
const MAX_VERTICAL_FOV = 100;
const SPEED_FOV_BOOST = 7;          // degrees of extra "zoom out" at top speed, for a rush
const TOP_SPEED = 42;

// Camera motion. The reduced-motion numbers are used when the player (or their
// phone's accessibility setting) asks for less motion. With reduced motion the
// camera also does not shake when an obstacle is hit.
const MOTION = {
  full:    { bankRoll: 0.5,  leanRoll: 0.06, fovBoost: 1 },
  reduced: { bankRoll: 0.15, leanRoll: 0.01, fovBoost: 0 },
};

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

const clamp = THREE.MathUtils.clamp;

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
scene.add(camera);                  // added to the scene so things attached to it (the cart) get drawn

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
// It is attached to the camera, so it is always in the same place on screen.
// It tips a little when you lean, which shows the steering is being heard.
const HOOD_DISTANCE = 1.55;         // how far in front of the eye its front edge sits
const HOOD_PEEK = 0.76;             // how far down the screen its front edge appears (1 = bottom edge)
const hood = buildHood();
hood.renderOrder = 3;               // painted last of all: nothing in the world may cover it (the full order is listed in zones.js)
camera.add(hood);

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

const trackView = new TrackView(scene, track, {
  rails: CONTENT.zones.map((zone) => zone.color),
  deck: WORLD.trackDeck,
  underside: WORLD.trackUnderside,
  pillar: WORLD.trackPillar,
  line: WORLD.trackLine,
});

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

const course = buildCourse(track, sight);    // where everything sits; the same for every player
const itemView = new ItemView(scene, course, {
  gold: CONTENT.pickups.gold.color,
  salt: CONTENT.pickups.salt.color,
  hazard: CONTENT.hazard.color,
}, obstacleShapes(OBSTACLE, new THREE.Color(CONTENT.hazard.color), PAINT));
const score = new Score();

// =============================================================================
// Scenery and landmarks
// =============================================================================
// zones.js builds everything that gives each zone its look, and keeps it out
// of the rider's lines of sight (it asks `sight` where those are).
const scenery = new Scenery(scene, track, sight, {
  colors: PAINT,
  labels: CONTENT.zones.map((zone) => zone.landmark),
});

// How much gold and salt the whole ride holds (shown on the end screen).
const available = { gold: 0, salt: 0 };
for (const holds of course.totals) {    // one entry per zone: how much that zone holds
  available.gold += holds.gold;
  available.salt += holds.salt;
}

// =============================================================================
// Game state
// =============================================================================
// 'title'     the start screen is showing, cart parked at the station
// 'starting'  Start was tapped; waiting for the iPhone motion prompt to be answered
// 'countdown' 3-2-1
// 'riding'    the ride itself
// 'finished'  the cart crossed the finish line; the end screen is showing
let state = 'title';
let paused = false;                 // true while the "Paused" screen is up
let countdownLeft = 0;
let countdownShown = 0;
let worldTime = 0;                  // seconds the world has been running (spins the gold and salt)
let hitGrace = 0;                   // seconds left in which another obstacle does not count
let shakeLeft = 0;                  // seconds of camera shake left
let scaleShown = 0;                 // the tilt the HUD's scale is showing; it swings toward the real tilt

const ride = {
  distance: track.startDistance,    // meters travelled along the track
  speed: 0,                         // meters per second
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

function resetRide() {
  ride.distance = track.startDistance;
  ride.speed = 0;
  ride.slide = 0;
  ride.zone = -1;
  ride.time = 0;
  ride.zoneBeganAt = [];
  hitGrace = 0;
  shakeLeft = 0;
  scaleShown = 0;
  course.reset();                     // put every piece of gold, salt and every obstacle back
  score.reset(course.totals[0]);      // score 0, streak 0, empty scale
  ui.setProgress(0);
  showScore();
}

// Copy the score, the streak and the scale to the HUD.
function showScore() {
  ui.setScore(score.total);
  ui.setStreak(score.multiplier, score.stepProgress);
  ui.setScale(scaleShown, score.balance === 'balanced', score.load);
}

// =============================================================================
// State changes
// =============================================================================

// Start button tapped.
ui.onStart = async () => {
  if (state !== 'title') return;
  state = 'starting';               // ignore double taps while the permission prompt is open

  // 1. Ask for the motion sensor FIRST. iPhones only allow this directly
  //    inside a tap, before anything else happens.
  const tiltRequest = input.requestTilt();
  // 2. Keep the screen from dimming while nobody is touching it.
  keepScreenAwake();

  ui.hideStart();
  try {
    await tiltRequest;              // on iPhone: wait for the player to answer the prompt
  } catch (error) {
    // Whatever went wrong with the sensor, the ride still starts: touch and keys work.
  }
  beginCountdown();
};

ui.onPlayAgain = () => {
  if (state !== 'finished') return;
  ui.showEnd(false);
  keepScreenAwake();
  beginCountdown();
};

function beginCountdown() {
  resetRide();
  state = 'countdown';
  countdownLeft = COUNTDOWN_SECONDS;
  countdownShown = COUNTDOWN_SECONDS;
  ui.showCountdown(countdownShown);

  // Is the phone sideways at this moment (it can be turned while the iPhone
  // motion prompt is open), or the page hidden? Then do not start counting:
  // pause, and wait for the player to turn it upright and tap Continue.
  if (sidewaysPhone.matches || document.hidden) pauseRide();
}

function startRide() {
  // However the phone is being held at this instant becomes "straight".
  input.calibrate();
  state = 'riding';
  ui.hideCountdown();
  ui.showHud(true);
  ui.showSteeringHint();
}

function finishRide() {
  state = 'finished';
  score.finishZone(ride.zone);        // the last zone's bonuses go straight into the final score
  ui.showHud(false);
  ui.hideToast();
  ui.showEnd(true, {
    total: score.total,
    pickupPoints: score.pickupPoints,
    balancePoints: score.balancePoints,
    cleanPoints: score.cleanPoints,
    gold: score.collected.gold,
    goldAvailable: available.gold,
    salt: score.collected.salt,
    saltAvailable: available.salt,
    hits: score.hits,
  });
  releaseScreen();
}

// The cart crossed the stripe into a zone (or the ride just began).
function enterZone(zone) {
  if (ride.zone >= 0) {
    // A zone just ended: hand out its bonuses, announce them, and empty the
    // scale for the zone ahead.
    ui.showBonus(score.finishZone(ride.zone, course.totals[zone]));
  }
  ride.zone = zone;
  ride.zoneBeganAt[zone] = ride.time;
  ui.setZone(CONTENT.zones[zone].name);
}

// The front of the cart touched something on the track.
function touch(item) {
  item.taken = true;                  // collected or smashed: either way it is gone
  if (item.kind === 'hazard') {
    if (hitGrace > 0) return;         // two obstacles side by side count as one hit
    hitGrace = HIT_GRACE;
    shakeLeft = SHAKE_SECONDS;
    ride.speed *= HIT_SPEED_KEPT;     // costs speed, but never ends the ride
    score.hit();                      // the streak starts again
    ui.flashHit();
  } else {
    score.collect(item.kind);         // 'gold' or 'salt': points, streak, and onto the scale
  }
}

// The steering method was decided, or changed mid-ride. Tell the player.
input.onModeChange = (mode) => {
  ui.setSteering(mode, input.tiltDenied);
  if (state === 'riding') ui.showSteeringHint();
};

ui.onRecenter = () => {
  input.calibrate();
  ui.toast(CONTENT.text.recentered, 1.5);
};

// --- Pausing ---------------------------------------------------------------------
// The ride pauses if the player switches tabs or apps, or turns a phone
// sideways. It only resumes when they tap Continue, so nobody comes back to a
// ride that is already hurtling along.
function pauseRide() {
  if (paused || (state !== 'riding' && state !== 'countdown')) return;
  paused = true;
  ui.showPaused(true);
}

ui.onResume = () => {
  if (!paused) return;
  paused = false;
  ui.showPaused(false);
  keepScreenAwake();
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseRide();
});

// Phone held sideways? (Small, finger-operated, wider than tall.) Laptops and
// tablets never match this, so they use the whole window.
const sidewaysPhone = window.matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 520px)');
function checkSideways() {
  ui.showRotate(sidewaysPhone.matches);
  if (sidewaysPhone.matches) pauseRide();
}
sidewaysPhone.addEventListener('change', checkSideways);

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
  worldTime += dt;

  if (state === 'countdown') {
    countdownLeft -= dt;
    const number = Math.ceil(countdownLeft);
    if (number !== countdownShown && number > 0) {
      countdownShown = number;
      ui.showCountdown(number);
    }
    if (countdownLeft <= 0) startRide();
  }

  if (state === 'riding' || state === 'finished') {
    track.frameAt(ride.distance, here);
    const noseBefore = ride.distance + CART_NOSE;     // where the front of the cart was

    // Speed: chase the track's cruising speed. After the finish line, brake to a stop.
    if (state === 'riding') {
      ride.speed = followSpeed(ride.speed, Math.max(here.speed, SLOWEST_RIDE_SPEED), here.tangent.y, dt);
    } else {
      ride.speed = Math.max(0, ride.speed - FINISH_BRAKING * dt);
    }
    ride.distance = Math.min(ride.distance + ride.speed * dt, track.length - 2);
    hitGrace = Math.max(0, hitGrace - dt);
    shakeLeft = Math.max(0, shakeLeft - dt);

    if (state === 'riding') {
      ride.time += dt;

      // Steering: lean slides the cart sideways, up to the rails.
      ride.slide = clamp(ride.slide + input.lean * SLIDE_SPEED * dt, -MAX_SLIDE, MAX_SLIDE);

      // What did the front of the cart reach during this frame? If it crossed
      // the stripe into the next zone, deal with everything before the stripe
      // first, then change zone, so each pickup lands on the right zone's scale.
      const noseNow = ride.distance + CART_NOSE;
      let swept = noseBefore;
      while (ride.zone + 1 < track.zoneStart.length && noseNow >= track.zoneStart[ride.zone + 1]) {
        const justBeforeStripe = track.zoneStart[ride.zone + 1] - 0.000001;
        if (justBeforeStripe > swept) {
          course.sweep(swept, justBeforeStripe, ride.slide, touch);
          swept = justBeforeStripe;
        }
        enterZone(ride.zone + 1);
      }
      course.sweep(swept, noseNow, ride.slide, touch);

      // Keep the HUD up to date. The scale swings smoothly toward its new position.
      scaleShown += (score.tilt - scaleShown) * (1 - Math.exp(-dt * SCALE_SETTLE));
      showScore();
      ui.setProgress((ride.distance - track.startDistance) / (track.finishDistance - track.startDistance));

      if (ride.distance >= track.finishDistance) finishRide();
    }
  }
}

// Put the camera in the cart.
function placeCamera() {
  const motion = settings.reducedMotion ? MOTION.reduced : MOTION.full;

  // Where the cart is: on the deck, slid sideways, with the eye raised above it.
  track.frameAt(ride.distance, here);
  eye.copy(here.pos)
    .addScaledVector(here.right, ride.slide)
    .addScaledVector(here.up, EYE_HEIGHT);

  // Where to look: a point further down the track, slid sideways by the same
  // amount. Looking ahead (further at speed) swings the view into curves early,
  // which is both more comfortable and easier to play.
  track.frameAt(ride.distance + LOOK_AHEAD + ride.speed * LOOK_AHEAD_PER_SPEED, ahead);
  lookTarget.copy(ahead.pos)
    .addScaledVector(ahead.right, ride.slide)
    .addScaledVector(ahead.up, LOOK_HEIGHT);

  // Roll: the camera tips with a fraction of the track's banking, plus a touch
  // more when the player leans. here.up is already tipped by the FULL bank, so
  // rotate it back by the difference.
  let roll = here.bank * motion.bankRoll + input.lean * motion.leanRoll;

  // Just hit an obstacle? Shake: a quick side-to-side rattle that dies away.
  // (Not with reduced motion; the red flash and the lost speed still tell the story.)
  if (shakeLeft > 0 && !settings.reducedMotion) {
    const strength = shakeLeft / SHAKE_SECONDS;                 // 1 at the moment of the hit, fading to 0
    eye.addScaledVector(here.right, Math.sin(worldTime * 83) * SHAKE_SLIDE * strength);
    roll += Math.sin(worldTime * 67 + 1.7) * SHAKE_ROLL * strength;
  }
  const twist = roll - here.bank;
  cameraUp.copy(here.up).multiplyScalar(Math.cos(twist)).addScaledVector(here.right, Math.sin(twist));

  camera.position.copy(eye);
  camera.up.copy(cameraUp);
  camera.lookAt(lookTarget);

  // Widen the view slightly with speed.
  const fov = baseFov + SPEED_FOV_BOOST * motion.fovBoost * clamp(ride.speed / TOP_SPEED, 0, 1);
  if (Math.abs(fov - camera.fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // Keep the cart's hood just peeking in at the bottom of the view, and tip it with the lean.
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
  baseFov = clamp(fitted, MIN_VERTICAL_FOV, MAX_VERTICAL_FOV);
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  return true;
}

// Place the camera, stream the world, draw one picture.
function draw() {
  placeCamera();
  trackView.update(camera.position, VIEW_DISTANCE);          // build track coming into view, delete track left behind
  itemView.update(camera.position, VIEW_DISTANCE, worldTime); // show the gold, salt and obstacles in view
  scenery.update(camera, VIEW_DISTANCE, SCENERY_DENSITY);     // …and the scenery, landmarks and labels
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
  ui.showDebug(
    // The short line:
    `${(1 / smoothedFrameTime).toFixed(0)} fps · ${info.calls} draws · ${(info.triangles / 1000).toFixed(1)}k tris · ${sightShort}`,
    // The rest:
    `state ${state}${paused ? ' (paused)' : ''}   zone ${ride.zone + 1} of ${track.zoneStart.length}\n` +
    `ride time ${ride.time.toFixed(1)} s   zones began at ${ride.zoneBeganAt.map((t) => t.toFixed(1)).join(', ')} s\n` +
    `dist ${ride.distance.toFixed(0)} / ${track.finishDistance} m   speed ${ride.speed.toFixed(1)} m/s\n` +
    `lean ${input.lean.toFixed(2)}   slide ${ride.slide.toFixed(1)} m\n` +
    `score ${score.total}   x${score.multiplier} (streak ${score.streak})   hits ${score.hits}\n` +
    `scale: gold ${score.pan.gold}  salt ${score.pan.salt}  tilt ${score.tilt.toFixed(2)}  ${score.balance}\n` +
    `${describeSight()}\n` +
    input.describe(),
  );
}

// The sight-line check (see sight.js): can every row of obstacles be seen for
// its last 2 seconds, with all the scenery in place? It runs once, a moment
// after start-up, so that it does not hold up the first picture.
let sightReport = null;

function describeSight() {
  if (sightReport === null) return 'sight lines: checking…';
  const { rows, shortest, hidden } = sightReport;
  if (hidden.length > 0) {
    // Name each hidden row by how far along the track it is, with how long it is in view.
    return `SIGHT LINES: ${hidden.length} of ${rows.length} rows are in view for less than ${SIGHT_SECONDS} s: ` +
      hidden.map((row) => `${row.distance.toFixed(0)} m (${row.clearFor} s)`).join(', ');
  }
  return `sight lines ok: ${rows.length} rows, each in view for its last ${SIGHT_SECONDS} s` +
    (shortest ? ` (least: ${shortest.clearFor} s at ${shortest.distance.toFixed(0)} m)` : '');
}

if (DEBUG) {
  // Number keys jump straight to a zone (1, 2 or 3 for the three zones), handy
  // for testing or demonstrating one part. Jumping makes the ride clock and the
  // score meaningless.
  window.addEventListener('keydown', (event) => {
    const zone = Number(event.key) - 1;
    if (state === 'riding' && zone >= 0 && zone < track.zoneStart.length) {
      ride.distance = Math.max(track.zoneStart[zone], track.startDistance);
      ride.speed = track.frameAt(ride.distance, here).speed;
      if (zone !== ride.zone) enterZone(zone);
    }
  });
  // Lets the browser console (and automated tests) peek at the game.
  window.__ride = {
    ride, track, trackView, course, itemView, scenery, score, sight, input, settings, renderer, scene, camera, hood,
    getState: () => state, isPaused: () => paused, getSightReport: () => sightReport,
  };

  // Run the sight-line check. If scenery (or the track) hides a row, say so
  // loudly: console.error puts it in the red error box on screen.
  setTimeout(() => {
    sightReport = checkSightLines(sight, course, (ax, ay, az, bx, by, bz) => scenery.blocks(ax, ay, az, bx, by, bz));
    if (!sightReport.ok) console.error(describeSight());
  }, 300);
}

// =============================================================================
// Start-up
// =============================================================================
ui.init(BUILD_LABEL);
ui.setReducedMotion(settings.reducedMotion);
input.attach(canvas);
resetRide();                          // score 0, empty scale, everything in place
checkSideways();
fitToScreen();
draw();                               // one picture, so the track is visible behind the start screen

window.__gameReady = true;            // tells the safety net in index.html that loading worked
ui.hideLoading();
ui.showStart();
requestAnimationFrame(frame);
