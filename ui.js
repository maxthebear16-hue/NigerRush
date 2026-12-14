// =============================================================================
// ui.js — screens, HUD and messages
// File version: 15  (Do not change this line. index.html reads it, to tell you
//                    if an older copy of this file has been left on the site.)
// =============================================================================
// Everything the player reads or taps that is not part of the 3D world: the
// start screen (with the candy badge), the how-to screen, the countdown, the
// ride HUD (zone, score, streak, balance scale, candy jar), the messages during
// the ride (hints, bonuses, fact banners), the Paused screen, the end screen
// (which says whether the player has won candy), the Sound buttons, and the
// explosive banner that switches EXTREME MODE on and off (with extreme
// mode's own pieces: the pineapple's bubble, the monkeys' comic alert, the
// tapping game, and the Nitrogen Boost button). Two more things
// belong to the operator's menu (admin.js: tools for the person running the
// booth) but are shown here, because players see them: the TEST marks on
// anything those tools made, and the "Invalid attempt" screen.
//
// main.js decides WHEN things happen ("the ride just started", "gold was
// picked up", "the cart is on a calm stretch: show the zone's fact"). This file
// only knows HOW to show them. Every word it shows comes from content.js:
// there is no player-facing text written in this file, only symbols such as
// × + − / and —, numbers, and the time on the device's own clock.
//
// WHERE things sit on the screen is decided in style.css, which lays the same
// pieces out differently on an upright phone, a laptop and a phone held
// sideways. This file never needs to know which of those it is on.
// =============================================================================

import { CONTENT } from './content.js';

const element = (id) => document.getElementById(id);
const setVisible = (node, visible) => node.classList.toggle('hidden', !visible);
const isVisible = (node) => !node.classList.contains('hidden');

// On a laptop, put the keyboard focus on a screen's main button so pressing
// Enter or Space works. (Phones have no keyboard, so skip it there.)
const hasKeyboard = !window.matchMedia('(pointer: coarse)').matches;
const focusButton = (id) => { if (hasKeyboard) element(id).focus({ preventScroll: true }); };

// 12345 → "12,345"
const withCommas = (number) => Math.round(number).toLocaleString('en-US');

// Make a piece of page: a tag, a class (or '' for none), and its words.
function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

// Put numbers into a sentence from content.js: every {name} in `text` is
// replaced by values[name]. fillIn('Your jar: {jar} of {target}', { jar: 96,
// target: 210 }) gives 'Your jar: 96 of 210'.
function fillIn(text, values) {
  return text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole));
}

// Play a one-shot animation from style.css again from its beginning.
function replay(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;                 // makes the browser notice the class went away
  node.classList.add(className);
}

const TEXT = CONTENT.text;             // buttons, headings and hints, from content.js
const CANDY = CONTENT.candy;           // everything about the candy prize (not history), from content.js
const EXTREME = CANDY.extreme;         // …and the words and colors of its extreme mode
const SOUND = CONTENT.sound;           // the Sound button's words (and the music files' names, which audio.js reads)
const OPERATOR = CONTENT.operator;     // the operator's menu (admin.js): of its words, this file shows the TEST marks and the Invalid attempt screen

// The pictures of the real prizes, named in content.js (in the candy
// section): "smallPhotos" for the small candy, which an ordinary ride wins,
// and "photos" for the big candy, which an extreme ride wins; up to six of
// each. Those that are found beside index.html are shown on the badge, on
// the win screen and on the sign at the start of each ride, and always the
// ones that go with the mode in question; if there are none, the drawn
// sweets do the job (see lookForPhotos at the bottom of this file). A
// picture may end in any of these:
const PHOTO_ENDINGS = ['.jpg', '.jpeg', '.png'];
const prizePhotos = { small: [], big: [] };     // the pictures that were found, for each prize: { src, aspect } (aspect = width ÷ height)
const photosFor = (extreme) => (extreme ? prizePhotos.big : prizePhotos.small);
let photosOnShow = false;              // whose pictures are on the badge and the win screen now: false = the small candy's, true = the big candy's
// The drawn sweets (index.html draws them once, as symbols), each with the class that colors it.
const DRAWN_SWEETS = [['sweet-wrap', 'sweet-1'], ['sweet-lolly', 'sweet-2'], ['sweet-drop', 'sweet-3'], ['sweet-mint', 'sweet-4'], ['sweet-bean', 'sweet-5']];

// One-line steering instructions for each way of steering.
const STEERING_HINTS = {
  tilt: TEXT.steerTilt,
  buttons: TEXT.steerButtons,
  keyboard: TEXT.steerKeyboard,
};
// What the countdown says. With tilt, the phone's position at the end of the
// countdown becomes "straight", so the player is asked to hold it still.
const COUNTDOWN_HINTS = {
  tilt: TEXT.holdSteady,
  buttons: TEXT.steerButtons,
  keyboard: TEXT.steerKeyboard,
};
// What to say about the scale as each zone ends (and, zone by zone, on the end screen).
const BALANCE_LABELS = {
  balanced: TEXT.bonusBalanced,
  near: TEXT.bonusNear,
  tipped: TEXT.bonusTipped,
  light: TEXT.bonusLight,
};

const SCALE_SWING = 20;                // degrees the HUD scale's beam tips when one side is far too heavy
const JAR_FLOOR = 48.5, JAR_ROOM = 34.5;   // the candy jar's drawing: where its floor is, and how tall the inside is (in the drawing's own units)
const TRACK_BAND = [0.46, 0.54];       // the strip across the middle of the screen where the track ahead meets the sky: messages keep out of it

let steeringHint = '';                 // empty until the steering method is known
let countdownHint = TEXT.getReady;
let noticeLeft = 0;                    // seconds of ride time before the notice goes away
let reach = null;                      // how far down the picture the HUD comes (see hudReach); null = measure it again
let messagesAt;                        // where the message panel is in the picture (see messagesBox); undefined = measure it again
let aside = false;                     // true while the message panel has stepped aside to keep off the road (see stepAside)
let factHidAt = -1000;                 // when the fact banner was last taken down, on the browser's own clock (see showFact)
// The HUD changed size or shape: measure it afresh the next time it is asked about.
function hudChanged() {
  reach = null;
  messagesAt = undefined;
}

// What the HUD is showing right now. The game loop reports the score, streak
// and scale every frame; the page is only touched when one of them changes.
let shownProgress = -1;
let shownScore = -1;
let shownMultiplier = -1;
let shownStep = -1;
let shownAngle = null;
let shownHeavy = '';                   // 'gold' or 'salt' while the scale is tipped ('prank': gold for good, once extreme mode's monkeys have taken the salt), null while it is level ('' = nothing shown yet)
let shownJar = -1;                     // candies in the HUD's jar (-1 = nothing shown yet)
// The candy rule's numbers, from score.js by way of main.js:
//   target        : candies that win an ordinary ride     spill : candies a crash spills
//   extremeTarget : candies that win in extreme mode
//   book          : candies a flying book knocks out (extreme mode)
//   monkeys       : the jar count at which extreme mode's monkeys come
//   taps, seconds : how many taps throw the pineapple, and how long the player has
//   saveTaps, saveSeconds : the same for saving the pineapple when the monkeys chase the cart for it
//   boost         : how many times as fast the Nitrogen Boost makes the cart
let rules = { target: 0, spill: 0, extremeTarget: 0, book: 0, monkeys: 0, taps: 1, seconds: 1, saveTaps: 1, saveSeconds: 1, boost: 1 };
let extremeOn = false;                 // is extreme mode switched on, for the next ride (and the one under way)?
// The numbers that the candy words mention ({target}, {spill}, {book},
// {monkeys}, {taps}, {seconds}, {saveTaps}, {saveSeconds}, {boost}), for an
// ordinary ride or an extreme one.
const numbersFor = (extreme) => ({
  target: extreme ? rules.extremeTarget : rules.target, spill: rules.spill, book: rules.book,
  monkeys: rules.monkeys, taps: rules.taps, seconds: rules.seconds,
  saveTaps: rules.saveTaps, saveSeconds: rules.saveSeconds, boost: rules.boost,
});
let numbers = numbersFor(false);       // …and those of the mode that is switched on now
let clockTimer = 0;                    // the ticking clock on the win screen
// Extreme mode's pineapple and throwing game:
let pineapplePhoto = 'drawn';          // 'photo' once pineapple.png has been found on the site; until then (and if it is not there) the small drawing is used
let throwing = false;                  // is the throwing game on screen, taking taps? (The chase for the pineapple uses the same game, with other words.)
let boostWaits = false;                // the chase: has the Nitrogen Boost button been unlocked, and not yet pressed?
let popsShown = 0;                     // how many pineapples are bursting out of taps right now
let shownThrow = -1;                   // the percentage the throwing game's bar is showing
let shownThrowTime = '';               // …and its clock
const POPS_AT_ONCE = 26;               // no more pineapples than this on screen at a time (the taps all still count)
const touchScreen = navigator.maxTouchPoints > 0 || window.matchMedia('(any-pointer: coarse)').matches;
let shownHeld = 0;                     // which steering button is lit: -1 the left one, 1 the right one, 0 neither

export const ui = {
  // main.js replaces these with its own functions, so it hears about taps.
  onStart: null,
  onGo: null,
  onPlayAgain: null,
  onResume: null,
  onRecenter: null,
  onSound: null,                         // any of the Sound buttons
  onSteerChoice: null,                   // "Tilt" or "Buttons" on the start screen (it is told which: 'tilt' or 'buttons')
  onExtreme: null,                       // the Extreme banner on the start screen, or the Extreme switch on the end screen
  onThrowTap: null,                      // one tap in extreme mode's throwing game (a finger, a click or a key)
  onBoost: null,                         // the Nitrogen Boost button was pressed, once it is unlocked (or a key was)
  onClearTally: null,                    // the Clear button in the debug readout
  onInvalidDone: null,                   // the button on the Invalid attempt screen

  // Fill in every word from content.js, then wire up the buttons.
  // (index.html holds the empty boxes; this puts the words in them.)
  // `candyRules` holds the candy rule's numbers, { target, spill,
  // extremeTarget, book, monkeys, taps, seconds, saveTaps, saveSeconds,
  // boost }: how many candies win, how many a crash spills, how many win in
  // extreme mode, how many a flying book knocks out, the jar count at which
  // extreme mode's monkeys come, how many taps in how many seconds throw
  // them the pineapple, how many in how many save it from them in their
  // chase for it, and how many times as fast the Nitrogen Boost is. They come from
  // score.js, and the candy words in content.js say {target}, {spill},
  // {taps}… where they belong.
  init(buildLabel, candyRules) {
    rules = candyRules;
    numbers = numbersFor(false);
    document.title = `${CONTENT.title}: ${CONTENT.tagline}`;      // the name on the browser's tab
    element('start-title').textContent = CONTENT.title;
    element('start-tagline').textContent = CONTENT.tagline;       // its own line, top center
    element('start-premise').textContent = CONTENT.premise;
    element('build-label').textContent = buildLabel;     // the version stamp, set in main.js

    // The candy badge. (The Start button's word, the one-line rule under the
    // badge, the how-to screen's line about winning and the jar's goal in the
    // HUD depend on whether extreme mode is on: setExtreme writes them, below.)
    writeBadge(CANDY.badge);

    // The Extreme banner: its words never change. (Its little tag does.)
    const extremeNumbers = numbersFor(true);
    element('extreme-name').textContent = EXTREME.name;
    element('extreme-prize').textContent = fillIn(EXTREME.prize, extremeNumbers);
    element('extreme-need').textContent = fillIn(EXTREME.need, extremeNumbers);

    element('howto-title').textContent = CONTENT.howTo.title;
    element('howto-collect-text').textContent = CONTENT.howTo.collect;
    element('howto-dodge-text').textContent = CONTENT.howTo.dodge;
    element('howto-level-text').textContent = fillIn(CANDY.howLevel, numbers);
    element('howto-tipped-text').textContent = fillIn(CANDY.howTipped, numbers);
    element('go-button').textContent = CONTENT.howTo.go;

    element('paused-title').textContent = TEXT.paused;
    element('resume-button').textContent = TEXT.resume;
    element('recenter-button').textContent = TEXT.recenter;
    element('hud-score-label').textContent = TEXT.score;
    element('hud-streak-label').textContent = TEXT.streak;

    element('end-title').textContent = TEXT.rideComplete;
    element('win-title').textContent = CANDY.youWin;
    element('lose-title').textContent = CANDY.notYet;
    element('end-score-label').textContent = TEXT.score;
    element('end-balance-title').textContent = TEXT.endBalance;
    element('end-facts-title').textContent = TEXT.endFacts;
    element('again-button').textContent = TEXT.playAgain;
    fillRecap();

    // The operator's marks (admin.js): the TEST stamp on the end screen, and
    // the Invalid attempt screen.
    element('end-test').textContent = OPERATOR.testTag;
    element('invalid-title').textContent = OPERATOR.invalidTitle;
    element('invalid-line').textContent = OPERATOR.invalidLine;
    element('invalid-button').textContent = OPERATOR.invalidButton;

    // Hand the gold, salt and obstacle colors to style.css (for the HUD's
    // scale, the how-to pictures and the hit flash), and the candy colors (for
    // the badge, the sweets, and the scale's level and tipped looks), so they
    // too are only written in content.js.
    const style = document.documentElement.style;
    style.setProperty('--gold', CONTENT.pickups.gold.color);
    style.setProperty('--salt', CONTENT.pickups.salt.color);
    style.setProperty('--hazard', CONTENT.hazard.color);
    style.setProperty('--badge', CANDY.badgeColor);
    style.setProperty('--badge-ink', CANDY.badgeInk);
    style.setProperty('--level', CANDY.levelColor);
    style.setProperty('--tipped', CANDY.tippedColor);
    style.setProperty('--frozen', CANDY.frozenColor);
    CANDY.sweetColors.forEach((color, index) => style.setProperty('--sweet-' + (index + 1), color));
    style.setProperty('--boom', EXTREME.blastColor);
    style.setProperty('--boom-flash', EXTREME.flashColor);
    style.setProperty('--boom-words', EXTREME.wordsColor);
    style.setProperty('--boom-ink', EXTREME.inkColor);
    EXTREME.rainbow.forEach((color, index) => style.setProperty('--rainbow-' + (index + 1), color));

    // Everything that depends on the mode, for the mode the game starts in: the ordinary one.
    this.setExtreme(false);

    // Are there pictures of the prize? (Nothing changes if there are none.)
    lookForPhotos();

    // Extreme mode's pineapple: its picture, if it is on the site (if not,
    // the small drawing in index.html is used, painted in content.js's colors).
    const pineColors = CONTENT.world, photo = element('pineapple-photo');
    style.setProperty('--pine-body-light', pineColors.pineapple[0]);
    style.setProperty('--pine-body', pineColors.pineapple[1]);
    style.setProperty('--pine-body-dark', pineColors.pineapple[2]);
    style.setProperty('--pine-leaf', pineColors.pineappleLeaf[0]);
    style.setProperty('--pine-leaf-dark', pineColors.pineappleLeaf[1]);
    photo.addEventListener('load', () => {
      pineapplePhoto = 'photo';
      this.setPineapple(element('hud-pineapple').classList.contains('has'));
    });
    photo.addEventListener('error', () => { pineapplePhoto = 'drawn'; });
    if (EXTREME.pineapplePicture) photo.src = EXTREME.pineapplePicture;
    this.setPineapple(false);

    // The throwing game takes every tap while it is on screen: each finger
    // that lands (several can land at once), each click, and each key (a key
    // held down counts once). Nothing else on the page reacts meanwhile.
    const throwBox = element('throw');
    const taking = () => throwing && !element('game').classList.contains('paused');     // (not behind the Paused screen)
    const tapped = (x, y) => {
      if (!taking()) return;
      popPineapple(x, y);
      if (this.onThrowTap) this.onThrowTap();
    };
    if (window.PointerEvent) {
      throwBox.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        tapped(event.clientX, event.clientY);
      });
    } else {
      throwBox.addEventListener('touchstart', (event) => {
        event.preventDefault();
        for (const touch of event.changedTouches) tapped(touch.clientX, touch.clientY);
      }, { passive: false });
      throwBox.addEventListener('mousedown', (event) => {
        event.preventDefault();
        tapped(event.clientX, event.clientY);
      });
    }
    // (Hammering fingers must never scroll, zoom or select anything, or bring up a menu.)
    for (const kind of ['touchstart', 'touchmove', 'touchend']) throwBox.addEventListener(kind, (event) => event.preventDefault(), { passive: false });
    for (const kind of ['contextmenu', 'dblclick', 'gesturestart', 'selectstart']) throwBox.addEventListener(kind, (event) => event.preventDefault());
    window.addEventListener('keydown', (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (boostWaits && !element('game').classList.contains('paused')) {
        // (The Nitrogen Boost button is unlocked: any key presses it.)
        event.preventDefault();
        event.stopImmediatePropagation();
        if (this.onBoost) this.onBoost();
        return;
      }
      if (!taking()) return;
      event.preventDefault();
      event.stopImmediatePropagation();     // (the keys steer nothing while the game is up)
      tapped(null, null);
    }, true);

    // The Nitrogen Boost button (the chase for the pineapple). It answers as
    // the finger lands, not when it lifts. (While it is locked it cannot be
    // pressed at all: style.css lets touches fall through it, to be counted.)
    element('boost-name').textContent = EXTREME.boostButton;
    const boostPressed = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (boostWaits && !element('game').classList.contains('paused') && this.onBoost) this.onBoost();
    };
    for (const kind of [window.PointerEvent ? 'pointerdown' : 'touchstart', 'click']) element('boost-button').addEventListener(kind, boostPressed, { passive: false });

    // The how-to screen's first tip shows how THIS player steers. A laptop
    // steers with keys from the start. A phone does not know yet whether tilt
    // will work, so its tip waits (blank) until setSteering() is told.
    if (hasKeyboard) showSteeringTip('keyboard', STEERING_HINTS.keyboard);

    // The start screen's choice of steering, "Tilt | Buttons": on a phone or
    // tablet whose browser has a motion sensor to offer. (A laptop steers
    // with its keys; a phone with no sensor gets the buttons, with nothing
    // to choose.)
    element('steer-choice').setAttribute('aria-label', TEXT.chooseSteering);
    element('steer-tilt').textContent = TEXT.chooseTilt;
    element('steer-buttons').textContent = TEXT.chooseButtons;
    setVisible(element('steer-choice'), !hasKeyboard && typeof DeviceOrientationEvent !== 'undefined');
    for (const [id, way] of [['steer-tilt', 'tilt'], ['steer-buttons', 'buttons']]) {
      element(id).addEventListener('click', () => { if (this.onSteerChoice) this.onSteerChoice(way); });
    }

    element('start-button').addEventListener('click', () => { if (this.onStart) this.onStart(); });
    element('go-button').addEventListener('click', () => { if (this.onGo) this.onGo(); });
    element('again-button').addEventListener('click', () => { if (this.onPlayAgain) this.onPlayAgain(); });
    element('resume-button').addEventListener('click', () => { if (this.onResume) this.onResume(); });
    element('recenter-button').addEventListener('click', () => { if (this.onRecenter) this.onRecenter(); });
    element('invalid-button').addEventListener('click', () => { if (this.onInvalidDone) this.onInvalidDone(); });
    // The Sound buttons. There are several (start screen, ride HUD, Paused
    // screen, end screen); they all do the same thing and always show the
    // same state (see setSound).
    for (const button of document.querySelectorAll('.sound-button')) {
      button.addEventListener('click', () => { if (this.onSound) this.onSound(); });
    }
    // The Extreme banner (start screen) and the Extreme switch (end screen)
    // do the same thing too, and always show the same state (see setExtreme).
    for (const id of ['extreme-banner', 'end-extreme']) {
      element(id).addEventListener('click', (event) => {
        if (this.onExtreme) this.onExtreme();
        // On a laptop: if it was clicked with the mouse (not chosen with the
        // keyboard), the keyboard goes back to the screen's big button, so
        // that Enter or Space still starts the ride.
        if (event.detail > 0) focusButton(id === 'extreme-banner' ? 'start-button' : 'again-button');
      });
    }

    // The HUD is laid out afresh whenever the screen changes shape, and the
    // end screen may gain or lose something to scroll to. The banner's
    // explosion is drawn again to fit the banner's new size.
    window.addEventListener('resize', () => {
      hudChanged();
      showMoreBelow();
      drawBoom();
      placeGoal();
      drawAlarm();
    });
    // (Where the browser can tell us that the banner itself changed size, it
    // does: that also catches a font arriving late, or words that wrap.)
    if (window.ResizeObserver) new window.ResizeObserver(drawBoom).observe(element('extreme-banner'));
    element('end-more').addEventListener('scroll', showMoreBelow, { passive: true });
  },

  // Less motion on screen: switches off the decorative animations in style.css.
  setReducedMotion(reduced) {
    document.documentElement.classList.toggle('reduced-motion', reduced);
  },

  // --- Sound buttons -----------------------------------------------------------
  // Show, on every Sound button, whether sound is on or off: its words, and
  // its little drawing of a loudspeaker (style.css draws waves coming out of
  // it while sound is on, and a cross beside it while it is off).
  setSound(on) {
    for (const button of document.querySelectorAll('.sound-button')) {
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.setAttribute('aria-label', on ? SOUND.on : SOUND.off);      // (the HUD's button shows no words, so it is named this way too)
      const words = button.querySelector('.sound-words');
      if (words) words.textContent = on ? SOUND.on : SOUND.off;
    }
    hudChanged();
  },

  // --- Extreme mode -------------------------------------------------------------
  // Show everywhere whether extreme mode is on: the banner on the start screen
  // and the switch on the end screen (pressed, or not), the Start button's
  // word, the line under the badge, the how-to screen's line about winning,
  // and the jar's goal in the HUD. style.css does the rest from the class
  // "extreme" on the game (Start, Go and Play Again turn the explosion's color).
  // `bang` is true when the player has just switched it: the banner goes off
  // with a flash. (The end screen's report on the ride just finished does not
  // change: that ride was ridden in the mode it was ridden in.)
  setExtreme(on, bang = false) {
    extremeOn = on === true;
    numbers = numbersFor(extremeOn);
    element('game').classList.toggle('extreme', extremeOn);

    const banner = element('extreme-banner');
    banner.setAttribute('aria-pressed', extremeOn ? 'true' : 'false');
    banner.setAttribute('aria-label', fillIn(extremeOn ? EXTREME.labelOn : EXTREME.labelOff, numbersFor(true)));
    element('extreme-tag').textContent = extremeOn ? EXTREME.tagOn : EXTREME.tagOff;
    const endSwitch = element('end-extreme');
    endSwitch.setAttribute('aria-pressed', extremeOn ? 'true' : 'false');
    element('end-extreme-words').textContent = fillIn(extremeOn ? EXTREME.switchOn : EXTREME.switchOff, numbersFor(true));

    element('start-button').textContent = extremeOn ? EXTREME.start : TEXT.start;
    element('candy-rule').textContent = fillIn(extremeOn ? EXTREME.rule : CANDY.rule, numbers);
    element('howto-win-text').textContent = fillIn(extremeOn ? EXTREME.howWin : CANDY.howWin, numbers);
    element('jar-goal').textContent = '/' + numbers.target;
    if (shownJar >= 0) drawJar(shownJar);                 // (the jar fills toward the new goal)
    // The badge shows the pictures of this mode's prize: the small candy, or
    // the big candy. (Not while the end screen is up: its pictures are of
    // the prize of the ride just ridden. See showEnd.)
    if (!isVisible(element('screen-end'))) showPhotos(extremeOn);

    if (bang) {
      const holder = element('start-extreme');
      holder.classList.remove('bang', 'fizzle');
      replay(holder, extremeOn ? 'bang' : 'fizzle');       // the banner jumps (on), or sags for a moment (off)
      replay(endSwitch, 'bang');
      if (extremeOn) replay(element('boom-flash'), 'flash');
    }
    hudChanged();
    showMoreBelow();                                      // (the end screen's switch may have changed width, and so the room above it)
  },

  // --- Loading -----------------------------------------------------------------
  hideLoading() {
    setVisible(element('loading'), false);
  },

  // --- Start screen ------------------------------------------------------------
  showStart() {
    setVisible(element('screen-start'), true);
    screensChanged();
    drawBoom();                             // the banner's explosion, to fit the banner now that it is on screen
    focusButton('start-button');
  },
  hideStart() {
    setVisible(element('screen-start'), false);
    screensChanged();
  },

  // --- How-to screen -----------------------------------------------------------
  showHowTo(visible) {
    setVisible(element('screen-howto'), visible);
    screensChanged();
    if (visible) focusButton('go-button');
  },

  // --- Steering method ---------------------------------------------------------
  // Called whenever the steering method is decided or changes. Remembers the
  // matching instructions, puts them (and the matching picture) on the how-to
  // screen, and shows the Re-center button only for tilt.
  setSteering(mode, tiltDenied) {
    const known = STEERING_HINTS[mode] ? mode : 'keyboard';
    const switchedOff = known === 'buttons' && tiltDenied ? TEXT.tiltOff + ' ' : '';
    steeringHint = switchedOff + STEERING_HINTS[known];
    countdownHint = switchedOff + COUNTDOWN_HINTS[known];
    element('countdown-hint').textContent = countdownHint;
    showSteeringTip(known, steeringHint);
    setVisible(element('recenter-button'), known === 'tilt');
    // The two steering buttons are on screen only while they are what steers
    // (style.css shows them from this class).
    element('game').classList.toggle('steer-keys-on', known === 'buttons');
    hudChanged();
  },
  // The start screen's "Tilt | Buttons": show which one is chosen. If tilt
  // cannot be had (the motion sensor was refused, or is not there), its half
  // is crossed out and cannot be pressed.
  setSteerChoice(choice, tiltPossible) {
    for (const [id, way] of [['steer-tilt', 'tilt'], ['steer-buttons', 'buttons']]) {
      const option = element(id);
      option.classList.toggle('is-on', way === choice);
      option.setAttribute('aria-checked', way === choice ? 'true' : 'false');
    }
    element('steer-tilt').disabled = !tiltPossible;
  },
  // Light the steering button that is being held (-1 the left one, 1 the
  // right one, 0 neither). main.js says so every frame; the page is only
  // touched when it changes.
  setSteerHeld(side) {
    if (side === shownHeld) return;
    shownHeld = side;
    element('steer-left').classList.toggle('down', side < 0);
    element('steer-right').classList.toggle('down', side > 0);
  },
  showSteeringHint() {
    if (steeringHint) this.notice(steeringHint);
  },

  // --- Countdown ---------------------------------------------------------------
  // While the 3-2-1 runs, the scale and the candy jar are already on screen
  // (style.css keeps the rest of the HUD back until the ride: "counting"), so
  // that the sign has something to point at.
  showCountdown(number) {
    element('countdown-number').textContent = String(number);
    element('countdown-hint').textContent = countdownHint;
    setVisible(element('countdown'), true);
    element('game').classList.add('counting');
    setVisible(element('hud'), true);
    hudChanged();
  },
  hideCountdown() {
    setVisible(element('countdown'), false);
    setVisible(element('goal-pop'), false);
    element('game').classList.remove('counting');
    hudChanged();
  },

  // The sign as a ride begins (main.js calls this when the 3-2-1 starts): a
  // comic explosion beside the candy jar that says how many candies win this
  // ride, with an arrow pointing at the jar's count, and two pictures of the
  // prize popping up on it: two of your pictures, picked at random each time,
  // or two of the drawn sweets if there are none. It goes when the countdown
  // does (hideCountdown, above).
  showGoal() {
    const lines = (extremeOn ? EXTREME.goal : CANDY.goal).map((line) => fillIn(line, numbers));
    element('goal-line-1').textContent = lines[0] || '';
    element('goal-line-2').textContent = lines[1] || '';
    fillGoalPictures();
    const pop = element('goal-pop');
    setVisible(pop, true);
    placeGoal();
    replay(pop, 'pop');                     // (plays its entrance from the start)
  },

  // --- Ride HUD ----------------------------------------------------------------
  showHud(visible) {
    setVisible(element('hud'), visible);
    hudChanged();
  },
  setZone(name) {
    element('hud-zone').textContent = name;
    hudChanged();
  },
  // progress runs from 0 (start) to 1 (finish line).
  setProgress(progress) {
    const rounded = Math.round(progress * 500) / 500;         // only touch the page when it visibly changes
    if (rounded === shownProgress) return;
    shownProgress = rounded;
    element('hud-progress-fill').style.transform = `scaleX(${rounded})`;
  },

  // The score. It gives a little pop each time it goes up.
  setScore(points) {
    if (points === shownScore) return;
    const value = element('hud-score-value');
    value.textContent = withCommas(points);
    if (points > shownScore && shownScore >= 0) replay(value, 'bump');
    shownScore = points;
  },

  // The streak: the multiplier (×1 … ×5) and a small bar showing how close the
  // next step up is. `step` runs from 0 to 1.
  setStreak(multiplier, step) {
    if (multiplier !== shownMultiplier) {
      shownMultiplier = multiplier;
      element('hud-multiplier').textContent = '×' + multiplier;
    }
    if (step !== shownStep) {
      shownStep = step;
      element('hud-streak-fill').style.transform = `scaleX(${step})`;
    }
  },

  // The balance scale.
  //   tilt  : which way the beam leans, -1 (salt side down) … 0 (level) … +1
  //           (gold side down). Gold is the left pan. (score.js makes the beam
  //           drop sharply the moment the scale stops being level.)
  //   heavy : null while the scale is LEVEL, or the side that is too heavy,
  //           'gold' or 'salt', while it is TIPPED. ('prank': tipped with gold
  //           for the rest of the ride, once extreme mode's monkeys have taken
  //           the salt. The words then say what the monkeys did.)
  // Level: the panel is calm and green, with a tick. Tipped: it is red and
  // shaking, the words say what to do about it, and the candy jar is frozen.
  // (How that looks is in style.css; this only switches the two classes.)
  setScale(tilt, heavy) {
    const angle = Math.round(-tilt * SCALE_SWING * 10) / 10;
    if (angle !== shownAngle) {
      shownAngle = angle;
      // Turn the beam about its middle, and each pan back the other way about
      // the point it hangs from, so the pans always hang straight down.
      element('scale-beam').setAttribute('transform', `rotate(${angle} 60 20)`);
      element('scale-pan-gold').setAttribute('transform', `rotate(${-angle} 16 20)`);
      element('scale-pan-salt').setAttribute('transform', `rotate(${-angle} 104 20)`);
    }
    if (heavy !== shownHeavy) {
      shownHeavy = heavy;
      const panel = element('hud-scale');
      panel.classList.toggle('level', !heavy);
      panel.classList.toggle('tipped', Boolean(heavy));
      const words = element('scale-words');
      words.textContent = heavy === 'prank' ? EXTREME.monkeysScale : heavy === 'gold' ? CANDY.tooMuchGold : heavy === 'salt' ? CANDY.tooMuchSalt : CANDY.level;
      replay(words, 'changed');                 // the words give a small jump, to catch the eye
      hudChanged();
    }
  },

  // The candy jar: how many candies are in it. The HUD notices the change by
  // itself: one more than before and a candy drops in; fewer than before (a
  // crash) and candies fly out, with the number lost shown for a moment.
  setJar(count) {
    if (count === shownJar) return;
    const jar = element('hud-jar');
    if (shownJar >= 0) {
      if (count > shownJar) {
        replay(jar, 'pop');
      } else {
        element('jar-lost').textContent = '−' + (shownJar - count);
        replay(jar, 'spill');
        replay(element('hud-scale'), 'spilled');      // the whole panel flashes and shudders
      }
    }
    shownJar = count;
    drawJar(count);
  },
  // A new ride: the jar starts empty again (quietly: nothing flies out).
  emptyJar() {
    element('hud-jar').classList.remove('pop', 'spill', 'celebrate');
    element('hud-scale').classList.remove('spilled');
    shownJar = 0;
    drawJar(0);
  },
  // THE OPERATOR'S MENU set the count (admin.js): show it, quietly. Nothing
  // drops in and nothing flies out, because nothing was won or spilled.
  putJar(count) {
    element('hud-jar').classList.remove('pop', 'spill');
    element('hud-scale').classList.remove('spilled');
    shownJar = count;
    drawJar(count);
  },
  // THE TEST MARK on the ride's HUD: the score turns yellow and its label
  // says TEST. main.js switches it on the moment one of the operator's tools
  // is used on a ride, and off only when a new ride begins.
  setTest(on) {
    element('hud-score').classList.toggle('test', on);
    element('hud-score-label').textContent = on ? OPERATOR.testTag : TEXT.score;
    hudChanged();
  },
  // The jar has just filled for the first time this ride: sparkles, and a
  // word of warning that a crash can still spill it.
  celebrateJar() {
    replay(element('hud-jar'), 'celebrate');
    this.notice(fillIn(CANDY.jarFull, numbers), 4);
  },

  // --- Extreme mode: the pineapple, the monkeys' alert, the throwing game ---------
  // The bubble in the top left corner: does it hold the pineapple? (`pop`:
  // it has just been picked up, so it pops in.)
  setPineapple(has, pop = false) {
    const bubble = element('hud-pineapple');
    bubble.classList.remove('gone');
    bubble.classList.toggle('photo', pineapplePhoto === 'photo');
    bubble.classList.toggle('drawn', pineapplePhoto !== 'photo');
    if (has && pop) replay(bubble, 'has');
    else bubble.classList.toggle('has', has);
    bubble.setAttribute('aria-label', has ? EXTREME.pineappleLabel : '');
  },

  // The red alert as the monkeys come: show it, or take it away. `words`:
  // what it says (the chase for the pineapple uses it for two messages of
  // its own, which are longer: those are lettered a little smaller).
  showAlarm(visible, words = EXTREME.monkeysAlert) {
    const alarm = element('alarm');
    if (visible) {
      setVisible(alarm, false);             // (so that it pops in afresh if another message was up)
      void alarm.offsetWidth;
      element('alarm-words').textContent = words;
      element('alarm-body').classList.toggle('wide', words !== EXTREME.monkeysAlert);
      setVisible(alarm, true);
      drawAlarm();
    } else {
      setVisible(alarm, false);
    }
  },

  // While the monkeys chase the cart for the pineapple nothing steers: the
  // two steering buttons are put away (style.css).
  setScene(on) {
    element('game').classList.toggle('scene', on);
  },

  // The monkeys took the pineapple from the cart: its bubble shudders and is empty.
  losePineapple() {
    this.setPineapple(false);
    replay(element('hud-pineapple'), 'gone');
  },

  // The throwing game: show it (empty bar, full clock), or take it away.
  // While it is up, every tap, click and key calls ui.onThrowTap.
  // `game`: 'throw' (throw the pineapple to the monkeys), or 'save' (the
  // chase for the pineapple: the same game with other
  // words, and under them the Nitrogen Boost button, locked).
  showThrow(visible, game = 'throw') {
    throwing = visible;
    boostWaits = false;
    const box = element('throw'), boost = element('boost-button');
    box.classList.remove('unlocked');
    boost.disabled = true;
    if (visible) {
      const save = game === 'save';
      element('throw-prompt').textContent = save ? EXTREME.savePrompt : EXTREME.throwPrompt;
      element('throw-how').textContent = touchScreen ? EXTREME.throwHowTouch : EXTREME.throwHowKeys;
      element('throw-pops').textContent = '';
      element('boost-tag').textContent = EXTREME.boostLocked;
      setVisible(boost, save);
      popsShown = 0;
      shownThrow = -1;
      shownThrowTime = '';
      this.setThrow(0, save ? rules.saveSeconds : rules.seconds);
    }
    setVisible(box, visible);
    element('game').classList.toggle('throwing', visible);     // (style.css puts the top of the HUD away meanwhile: the bar and its numbers take its place)
  },

  // The chase for the pineapple: the bar reached 100%. Taps no longer count;
  // the dark screen clears and the Nitrogen Boost button is unlocked. From
  // now on pressing it (or any key) calls ui.onBoost.
  unlockBoost() {
    throwing = false;
    boostWaits = true;
    this.setThrow(1, 0);
    element('boost-tag').textContent = EXTREME.boostReady;
    element('boost-button').disabled = false;
    element('throw').classList.add('unlocked');
  },

  // The throwing game's numbers: `share` of the taps done (0 to 1), and the
  // seconds that are left.
  setThrow(share, secondsLeft) {
    const percent = Math.min(100, Math.floor(share * 100 + 0.0001));
    if (percent !== shownThrow) {
      shownThrow = percent;
      element('throw-fill').style.transform = `scaleX(${Math.min(1, share).toFixed(3)})`;
      element('throw-percent').textContent = percent + '%';
      element('throw-bar').setAttribute('aria-valuenow', String(percent));
    }
    const time = Math.max(0, secondsLeft).toFixed(1) + ' s';
    if (time !== shownThrowTime) {
      shownThrowTime = time;
      const clock = element('throw-time');
      clock.textContent = time;
      clock.classList.toggle('late', secondsLeft < 1.5);
    }
  },

  // An obstacle was hit: the screen edges glow for a moment and the streak pill shudders.
  flashHit() {
    replay(element('hit-flash'), 'flash');
    replay(element('hud-streak'), 'lost');
  },

  // --- Messages during the ride --------------------------------------------------
  // One panel with two parts (see index.html):
  //   the NOTICE  a short game message that goes away by itself after a few
  //               seconds: how to steer, a bonus, "tilt re-centered";
  //   the FACT    a fact banner, which main.js shows and hides as the cart
  //               enters and leaves a calm stretch of track.
  // Either can be showing without the other, and when both are, they are
  // stacked inside the one panel. So they can never overlap each other.

  // Show a notice. `message` is a string, or a list of strings for a message
  // with more than one part. `seconds` is counted in ride time (see update).
  notice(message, seconds = 4) {
    const notice = element('notice');
    notice.textContent = '';
    for (const part of Array.isArray(message) ? message : [message]) notice.append(make('span', 'notice-part', part));
    noticeLeft = seconds;
    setVisible(notice, true);
    showMessages(true);
  },

  // A zone just ended: announce what its scale earned, and the clean-zone
  // bonus if nothing was hit. `result` comes from score.js. `seconds` is how
  // long the announcement stays.
  showBonus(result, seconds = 4.5) {
    const parts = [];
    const label = BALANCE_LABELS[result.balance];
    parts.push(result.balanceBonus > 0 ? `${label} +${withCommas(result.balanceBonus)}` : label);
    if (result.cleanBonus > 0) parts.push(`${TEXT.bonusClean} +${withCommas(result.cleanBonus)}`);
    this.notice(parts, seconds);
  },

  // Show a fact banner. `color` is its zone's color, for the bar down its side.
  // `source` is where the fact comes from: shown in small print under the
  // fact, or left out altogether while content.js has no source for it.
  showFact(text, color, source) {
    const banner = element('fact');
    // One fact straight after another? (main.js takes the first down and puts
    // the next up in the same moment.) Then the panel pops in afresh, so that
    // the change of words is noticed.
    const replacing = isVisible(banner) || performance.now() - factHidAt < 20;
    element('fact-text').textContent = text;
    element('fact-source').textContent = source ? '— ' + source : '';
    setVisible(element('fact-source'), Boolean(source));
    banner.style.setProperty('--zone-color', color);
    setVisible(banner, true);
    showMessages(replacing);
  },
  hideFact() {
    setVisible(element('fact'), false);
    factHidAt = performance.now();
    showMessages(false);
  },

  // Take every message down at once (the ride is over, or starting again).
  hideMessages() {
    noticeLeft = 0;
    setVisible(element('notice'), false);
    setVisible(element('fact'), false);
    showMessages(false);
  },

  // Called once per frame of the ride with the seconds since the last one. A
  // notice's time is counted here, in ride time, rather than by the clock on
  // the wall: while the game is paused no time passes, so a message is still
  // there to be read when the player comes back.
  // (Nor does it pass while the panel has stepped aside: see stepAside.)
  update(dt) {
    if (noticeLeft > 0 && !aside) {
      noticeLeft -= dt;
      if (noticeLeft <= 0) {
        setVisible(element('notice'), false);
        showMessages(false);
      }
    }
  },

  // How far down the picture does the HUD come? The answer is measured the
  // way zones.js measures heights in the picture: 1 = the top edge, 0 = the
  // middle. zones.js keeps the landmarks' floating labels below it. (On an
  // upright phone the HUD is a small strip of a tall screen. On a phone held
  // sideways it comes much further down a short one, and there the message
  // panel hangs under it too.) Measured only when something has changed.
  hudReach() {
    if (reach === null) {
      const height = element('game').clientHeight || 1;
      const top = element('hud-top');
      let bottom = top.offsetTop + top.offsetHeight;
      const messages = element('messages');
      if (isVisible(messages) && messages.offsetTop < height / 2) {     // only where the panel sits at the top of the screen
        bottom = Math.max(bottom, messages.offsetTop + messages.offsetHeight);
      }
      reach = 1 - 2 * (bottom + 4) / height;
    }
    return reach;
  },

  // Where is the message panel in the picture? Answered while the panel is
  // showing: its box, measured as the 3D picture is (-1 to 1 across, and -1,
  // the bottom edge, to 1, the top edge, up), and whether it is at the top of
  // the screen (a phone held sideways) or low down (everything else). While
  // no message is showing the answer is null.
  messagesBox() {
    if (messagesAt === undefined) {
      messagesAt = null;
      const panel = element('messages');
      const width = element('game').clientWidth || 1, height = element('game').clientHeight || 1;
      if (isVisible(element('hud')) && isVisible(panel)) {
        const atTop = panel.offsetTop + panel.offsetHeight / 2 < height / 2;
        // (Low down, style.css centers the panel across the screen; at the top it sits where the HUD's grid puts it.)
        const left = atTop ? panel.offsetLeft : (width - panel.offsetWidth) / 2;
        messagesAt = {
          atTop,
          left: 2 * left / width - 1,
          right: 2 * (left + panel.offsetWidth) / width - 1,
          top: 1 - 2 * panel.offsetTop / height,
          bottom: 1 - 2 * (panel.offsetTop + panel.offsetHeight) / height,
        };
      }
    }
    return messagesAt;
  },

  // main.js calls this with true when the message panel is in front of
  // something on the road ahead (see keepMessagesOffRoad there). The panel
  // disappears until the road behind it is clear, and a notice's seconds are
  // not used up meanwhile, so it is still there to be read afterwards.
  stepAside(yes) {
    if (yes === aside) return;
    aside = yes;
    element('messages').classList.toggle('aside', yes);
  },

  // --- End screen ----------------------------------------------------------------
  // `summary` (only needed when showing) holds the finished ride's numbers:
  //   { won, jar, tip, extreme,
  //     total, pickupPoints, balancePoints, cleanPoints,
  //     gold, goldAvailable, salt, saltAvailable, hits, bookHits,
  //     zones: for each finished zone, { zone, balance, balanceBonus } (from score.js) }
  //   won : true if the candy jar was full at the finish line
  //   jar : how many candies were in it
  //   tip : for a player who did not win, what cost them most: 'gold', 'salt',
  //         'crash' or 'more'; after an extreme ride also 'extreme' (the
  //         jar would have won an ordinary ride but not this one),
  //         'noPineapple' (the monkeys took the salt, and there was no
  //         pineapple to throw them), 'lostPineapple' (the same, because
  //         the monkeys had taken it in their chase for it) or
  //         'tooSlow' (there was one, but it was not thrown in time).
  //         (score.js decides)
  //   extreme : true if the ride was ridden in extreme mode (it needed more
  //         candies, and a win earns the big candy, not the small)
  //   test : true if the operator's tools made this screen (admin.js): a ride
  //         on which one was used, or a win or lose screen shown from the
  //         operator's menu. It is stamped TEST, and the line that says what
  //         to collect (or the tip) says "not a real result" instead.
  // The facts and the Leo Africanus line never change, so they were put in
  // place once, when the game started (see fillRecap below).
  showEnd(visible, summary) {
    window.clearInterval(clockTimer);       // the win screen's clock stops whenever the end screen changes
    if (visible && summary) {
      // The top of the screen: YOU WIN, or how close the player came.
      setVisible(element('end-win'), summary.won);
      setVisible(element('end-lose'), !summary.won);
      element('screen-end').classList.toggle('won', summary.won);
      // The ride's own mode and numbers. (The switch on this screen may change
      // the mode for the NEXT ride; this report is about the one just ridden.)
      const wasExtreme = summary.extreme === true;
      const theirs = { ...numbersFor(wasExtreme), jar: summary.jar };
      const test = summary.test === true;
      element('screen-end').classList.toggle('was-extreme', wasExtreme);
      element('screen-end').classList.toggle('test', test);
      setVisible(element('end-test'), test);
      showPhotos(wasExtreme);                 // the pictures of the prize of THAT ride: the small candy, or the big candy
      if (summary.won) {
        element('win-show').textContent = test ? OPERATOR.testNote : fillIn(wasExtreme ? EXTREME.showThis : CANDY.showThis, theirs);
        element('win-jar').textContent = fillIn(wasExtreme ? EXTREME.jarCount : CANDY.jarCount, theirs);
        // A clock that ticks, so that a screenshot from an earlier win is
        // obvious at the booth: its clock stands still and shows the wrong time.
        showClock();
        clockTimer = window.setInterval(showClock, 250);
      } else {
        element('lose-count').textContent = fillIn(wasExtreme ? EXTREME.jarGot : CANDY.jarGot, theirs);
        element('lose-jar-fill').style.transform = `scaleX(${Math.min(1, summary.jar / Math.max(theirs.target, 1))})`;
        const tips = {
          gold: CANDY.tipGold, salt: CANDY.tipSalt, crash: CANDY.tipCrash, more: CANDY.tipMore,
          extreme: EXTREME.tipClose, noPineapple: EXTREME.tipNoPineapple, tooSlow: EXTREME.tipTooSlow, lostPineapple: EXTREME.tipLostPineapple,
        };
        element('lose-tip').textContent = test ? OPERATOR.testNote : fillIn(tips[summary.tip] || CANDY.tipMore, theirs);
      }

      element('end-score-value').textContent = withCommas(summary.total);

      // How the score was earned: a label on the left, its points on the right.
      const rows = [
        [TEXT.totalPickups, summary.pickupPoints],
        [TEXT.totalBalance, summary.balancePoints],
        [TEXT.totalClean, summary.cleanPoints],
      ];
      const breakdown = element('end-breakdown');
      breakdown.textContent = '';
      for (const [label, points] of rows) breakdown.append(make('div', '', label), make('div', 'points', withCommas(points)));

      // How much was collected, and how many obstacles were hit (and, after
      // an extreme ride, how many flying books).
      const counts = [
        `${CONTENT.pickups.gold.label} ${summary.gold} / ${summary.goldAvailable}`,
        `${CONTENT.pickups.salt.label} ${summary.salt} / ${summary.saltAvailable}`,
        `${TEXT.obstaclesHit} ${summary.hits}`,
      ];
      if (summary.extreme) counts.push(`${TEXT.booksHit} ${summary.bookHits}`);
      const list = element('end-counts');
      list.textContent = '';
      for (const text of counts) list.append(make('span', '', text));

      // The balance result: how the scale ended each zone, and what that earned.
      const balance = element('end-balance');
      balance.textContent = '';
      for (const result of summary.zones) {
        const zone = CONTENT.zones[result.zone];
        const label = BALANCE_LABELS[result.balance];
        balance.append(
          zoneName(zone),
          make('div', 'result', result.balanceBonus > 0 ? `${label} +${withCommas(result.balanceBonus)}` : label),
        );
      }
    }
    setVisible(element('screen-end'), visible);
    if (!visible) showPhotos(extremeOn);      // (from here on: the pictures of the prize of the mode that is switched on)
    screensChanged();
    if (visible) {
      element('end-more').scrollTop = 0;
      showMoreBelow();
      focusButton('again-button');
    }
  },

  // --- Paused ----------------------------------------------------------------------
  // The class "paused" on the game lets style.css move the countdown and the
  // ride's messages out of the way while the Paused screen is up.
  showPaused(visible) {
    element('game').classList.toggle('paused', visible);
    setVisible(element('screen-paused'), visible);
    screensChanged();
    if (visible) focusButton('resume-button');
  },

  // --- Invalid attempt (the operator's menu: admin.js) --------------------------------
  // The screen that says the ride on this phone does not count, with one
  // button that goes back to the start screen (onInvalidDone).
  showInvalid(visible) {
    setVisible(element('screen-invalid'), visible);
    screensChanged();
    if (visible) focusButton('invalid-button');
  },

  // --- Debug readout (?debug=1) ----------------------------------------------------
  // `summary` is one short line that is always showing. `details` is the rest,
  // which only shows while the readout is open. Tapping the readout opens or
  // shuts it. (Shut, it is small enough never to cover the track ahead.)
  // While it is open it also has a button that clears the candy tally (the
  // tally itself is one of the lines main.js puts in `details`).
  // While a screen is up (start, how-to, Paused, end) and the readout is shut,
  // style.css shrinks it to a small tab in the screen's left margin, where it
  // cannot cover anything; `fine` colors that tab: true = green (the sight
  // check passed), false = red (it failed), null = no answer yet.
  showDebug(summary, details, fine = null) {
    const debug = element('debug');
    debug.classList.toggle('fine', fine === true);
    debug.classList.toggle('problem', fine === false);
    if (debug.classList.contains('hidden')) {             // the first call: switch it on
      setVisible(debug, true);
      debug.addEventListener('click', () => {
        debugOpen = !debugOpen;
        showDebugText();
      });
      element('debug-clear').addEventListener('click', (event) => {
        event.stopPropagation();                          // a tap on the button is not a tap on the readout
        if (this.onClearTally) this.onClearTally();
      });
    }
    debugText = { summary, details };
    showDebugText();
  },
};

// --- The candy badge's words ----------------------------------------------------
// The badge on the start screen is a drawing (see index.html), and its words
// are written into the drawing here, so that they grow and shrink with it.
// `lines` is the list of short lines from content.js. Each line is made as
// tall as it can be while still fitting across the badge, so a short line
// ("CANDY") comes out bigger than a long one ("WIN REAL").
function writeBadge(lines) {
  const WIDE = 156, TALL = 104;          // the room the words have, in the drawing's own units…
  const MIDDLE_X = 160, MIDDLE_Y = 121;  // …and the middle of that room
  const LETTER = 0.62;                   // a heavy capital letter is about this wide, as a share of its height
  const LINE = 0.96;                     // a line of letters takes up this much height, as a share of the letters' size
  const group = element('badge-words');
  group.textContent = '';
  let sizes = lines.map((line) => Math.min(WIDE / (Math.max(line.length, 3) * LETTER), 64));
  const tall = sizes.reduce((sum, size) => sum + size * LINE, 0);
  const shrink = Math.min(1, TALL / tall);                    // too many lines to fit? then all of them a little smaller
  sizes = sizes.map((size) => size * shrink);
  let top = MIDDLE_Y - tall * shrink / 2;
  lines.forEach((line, index) => {
    const size = sizes[index];
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', MIDDLE_X);
    text.setAttribute('y', (top + size * 0.84).toFixed(1));
    text.setAttribute('font-size', size.toFixed(1));
    // Exactly this wide, whatever font the phone has: letters are squeezed or spread a touch to fit.
    text.setAttribute('textLength', Math.min(WIDE, line.length * LETTER * size).toFixed(1));
    text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    text.textContent = line;
    group.append(text);
    top += size * LINE;
  });
  element('candy-badge').setAttribute('aria-label', lines.join(' '));
}

// --- The Extreme banner's explosion ------------------------------------------------
// The banner on the start screen is a button; behind its words is an
// explosion, as in a comic: a ring of uneven spikes, a yellow flash with the
// red blast on top of it. It is drawn here and not in index.html so that it
// always fits the banner exactly, whatever size the screen makes it (a wider
// banner gets more spikes, not fatter ones).
// It is drawn three times over, each a little different. style.css shows the
// second and third turn by turn on top of the first, so the explosion
// crackles, the way a hand-drawn GIF does. (No GIF or image file is used.)
// Nothing is left to chance: the spikes' lengths come from a fixed pattern of
// numbers, so the banner looks the same on every visit.
const SVG_SPACE = 'http://www.w3.org/2000/svg';
let boomDrawnFor = '';                 // the banner size the explosion was last drawn for

// A number from 0 to 1 that looks random but is always the same for the same `n`.
function scatter(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// One jagged outline around a box `width` by `height` whose top left corner is
// at 0,0. The box's corners are well rounded off. `shape` says the rest:
//   inset : the outline's middle line is this far inside the box's edge
//           (a negative number puts it outside)
//   tips  : how many points it has
//   out   : the longest tips reach this far beyond the middle line; every
//           third tip is a long one and the two between are shorter, each to
//           its own length, which is what makes it an explosion and not a saw
//   ends  : at the banner's two ends the tips are this many times longer
//           (there is room there: the screen's own margin)
//   dip   : between the tips the outline dips about this far inside the line
//   slide : moves every tip along the edge (0.5 = halfway to the next one)
//   seed  : picks the pattern of lengths
//   swell : 0 for the calm drawing; 2 or 3 makes some tips longer (the other
//           two drawings), but never longer than `out` allows
// Returns the corner points, ready for a <polygon>.
function burstOutline(width, height, shape) {
  const { inset, tips, out, ends, dip, slide, seed, swell } = shape;
  const a = Math.max(4, width / 2 - inset), b = Math.max(4, height / 2 - inset);
  const POWER = 0.36;                    // how square the rounded box is (1 would be an oval)
  // 1. Walk once around the smooth edge, noting how far has been travelled.
  const STEPS = 360, edge = [];
  let travelled = 0;
  for (let i = 0; i <= STEPS; i++) {
    const angle = (i / STEPS) * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle);
    const x = a * Math.sign(c) * Math.abs(c) ** POWER, y = b * Math.sign(s) * Math.abs(s) ** POWER;
    // which way is "straight out" from the edge here
    let outX = Math.sign(c) * Math.abs(c) ** (2 - POWER) / a, outY = Math.sign(s) * Math.abs(s) ** (2 - POWER) / b;
    const length = Math.hypot(outX, outY) || 1;
    outX /= length;
    outY /= length;
    if (i > 0) travelled += Math.hypot(x - edge[i - 1].x, y - edge[i - 1].y);
    edge.push({ x, y, outX, outY, at: travelled });
  }
  // 2. Put a tip, then a dip, then a tip… at even distances around it.
  const points = [];
  let index = 0;
  for (let k = 0; k < tips * 2; k++) {
    const isTip = k % 2 === 0;
    const wobble = (scatter(seed * 53 + k * 1.7) - 0.5) * 0.5;               // not quite evenly spaced
    let at = ((k + slide * 2 + wobble) / (tips * 2)) * travelled;
    at = ((at % travelled) + travelled) % travelled;
    if (at < edge[index].at) index = 0;
    while (index < STEPS - 1 && edge[index + 1].at < at) index += 1;
    const from = edge[index], to = edge[index + 1];
    const along = (at - from.at) / Math.max(to.at - from.at, 0.0001);
    const x = from.x + (to.x - from.x) * along, y = from.y + (to.y - from.y) * along;
    const outX = from.outX + (to.outX - from.outX) * along, outY = from.outY + (to.outY - from.outY) * along;
    let reachOut;
    if (isTip) {
      const long = (k / 2) % 3 === 0;                                        // long, short, short, long…
      let share = long ? 0.84 + 0.16 * scatter(seed * 31 + k) : 0.4 + 0.3 * scatter(seed * 31 + k);
      if (swell) share = Math.min(1, share * (1 + 0.7 * scatter(swell * 97 + k * 3.1)));
      reachOut = out * share * (1 + (ends - 1) * outX * outX);               // (outX is 1 at the banner's two ends and 0 along its top and bottom)
    } else {
      reachOut = -dip * (0.35 + 0.65 * scatter(seed * 17 + k));
    }
    points.push(`${(width / 2 + x + outX * reachOut).toFixed(1)},${(height / 2 + y + outY * reachOut).toFixed(1)}`);
  }
  return points.join(' ');
}

function svgPiece(tag, attributes) {
  const node = document.createElementNS(SVG_SPACE, tag);
  for (const name of Object.keys(attributes)) node.setAttribute(name, attributes[name]);
  return node;
}

// Draw an explosion in the drawing `art`, around a box `width` by `height`
// (the banner's button, or the sign's words). `spike` is how far its spikes
// reach above and below the box; `name` keeps this drawing's dots apart from
// the other one's.
function drawBurst(art, width, height, spike, name) {
  // The drawing is bigger than the box, so the spikes can poke out all
  // round: by `spike` above and below, and by more at the two ends.
  const ends = Math.max(1, Math.min(1.6, 11 / spike));                     // (to about 11 pixels at most: the screen's margin is not wide, and the banner swells a little as it moves)
  const sideways = Math.ceil(spike * ends) + 1, upDown = Math.ceil(spike) + 1;
  art.setAttribute('width', width + sideways * 2);
  art.setAttribute('height', height + upDown * 2);
  art.setAttribute('viewBox', `${-sideways} ${-upDown} ${width + sideways * 2} ${height + upDown * 2}`);
  art.style.left = `${-sideways}px`;
  art.style.top = `${-upDown}px`;
  art.textContent = '';

  // Dots, as in a printed comic: they fade in toward the right-hand end of the blast.
  const defs = svgPiece('defs', {});
  const dots = svgPiece('pattern', { id: `${name}-dots`, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(32)' });
  dots.append(svgPiece('circle', { cx: 3.5, cy: 3.5, r: 1.8, class: 'boom-dot' }));
  const fade = svgPiece('linearGradient', { id: `${name}-fade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  fade.append(svgPiece('stop', { offset: 0.3, 'stop-color': '#000' }), svgPiece('stop', { offset: 1, 'stop-color': '#fff' }));
  const whole = { x: -sideways, y: -upDown, width: width + sideways * 2, height: height + upDown * 2 };
  const mask = svgPiece('mask', { id: `${name}-mask`, maskUnits: 'userSpaceOnUse', ...whole });
  mask.append(svgPiece('rect', { ...whole, fill: `url(#${name}-fade)` }));
  defs.append(dots, fade, mask);
  art.append(defs);

  const around = 2 * (width + height);                                     // roughly how far it is around the box
  const tips = 3 * Math.max(4, Math.round(around / Math.max(22, spike * 2.6) / 3));   // the longer the spikes, the further apart (and a whole number of long-short-short)
  const size = Math.min(1.25, Math.max(0.7, height / 62));                 // a low box gets a finer blast
  for (let frame = 1; frame <= 3; frame++) {
    const swell = frame === 1 ? 0 : frame;                                 // the first drawing is the calm one
    // The yellow flash: just outside the box all round, with the long spikes.
    const flash = burstOutline(width, height, { inset: -2.5, tips, out: spike - 2.5, ends, dip: 0.8, slide: 0, seed: 1, swell });
    // The red blast: inside the box (so a band of yellow shows all round it), with short teeth.
    const blast = burstOutline(width, height, { inset: 5.5 * size, tips, out: 2.5 * size, ends: 1, dip: 3 * size, slide: 0.5, seed: 2, swell });
    const group = svgPiece('g', { class: `boom-frame boom-frame-${frame}` });
    group.append(
      svgPiece('polygon', { class: 'boom-shadow', points: flash, transform: 'translate(2.5 3.5)' }),
      svgPiece('polygon', { class: 'boom-flash-shape', points: flash }),
      svgPiece('polygon', { class: 'boom-blast', points: blast }),
      svgPiece('polygon', { class: 'boom-print', points: blast, fill: `url(#${name}-dots)`, mask: `url(#${name}-mask)` }),
    );
    art.append(group);
  }
}

// Draw the explosion behind the monkeys' alert, to fit its words as they are
// now. (Called when the alert appears and whenever the screen changes shape.)
function drawAlarm() {
  if (!isVisible(element('alarm'))) return;
  const body = element('alarm-body'), words = element('alarm-words');
  // Do the words fit across the screen? On a very narrow one a long word may
  // not: then the lettering is made smaller until it does.
  body.style.fontSize = '';
  if (words.scrollWidth > words.clientWidth + 1) {
    const size = parseFloat(window.getComputedStyle(body).fontSize) || 24;
    body.style.fontSize = `${(size * words.clientWidth / words.scrollWidth * 0.97).toFixed(1)}px`;
  }
  drawBurst(element('alarm-art'), body.offsetWidth, body.offsetHeight, 14, 'alarm');
}

// A pineapple bursts out of a tap in the throwing game, at (x, y) on the
// screen, or somewhere in the middle of it for a key. Each one removes
// itself when it has faded.
function popPineapple(x, y) {
  if (popsShown >= POPS_AT_ONCE) return;
  const layer = element('throw-pops'), box = layer.getBoundingClientRect();
  const pop = document.createElement('span');
  pop.className = 'pine-pop';
  if (pineapplePhoto === 'photo') {
    const picture = document.createElement('img');
    picture.src = element('pineapple-photo').src;
    picture.alt = '';
    picture.draggable = false;
    pop.append(picture);
  } else {
    const drawing = svgPiece('svg', { viewBox: '0 0 48 64' });
    drawing.append(svgPiece('use', { href: '#pineapple-drawn' }));
    pop.append(drawing);
  }
  const left = x === null ? box.width * (0.15 + 0.7 * Math.random()) : x - box.left;
  const top = y === null ? box.height * (0.3 + 0.5 * Math.random()) : y - box.top;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
  pop.style.setProperty('--turn', `${Math.round(Math.random() * 60 - 30)}deg`);
  pop.style.setProperty('--dx', `${Math.round(Math.random() * 120 - 60)}px`);
  pop.style.setProperty('--dy', `${Math.round(-40 - Math.random() * 70)}px`);
  popsShown += 1;
  let gone = false;
  const remove = () => {
    if (gone) return;
    gone = true;
    popsShown = Math.max(0, popsShown - 1);
    pop.remove();
  };
  pop.addEventListener('animationend', remove);
  window.setTimeout(remove, 900);           // (in case the animation never runs)
  layer.append(pop);
}

// Draw the explosion to fit the Extreme banner as it is now. (Called when the
// start screen appears and whenever the banner changes size. If the banner is
// not on screen, or has not changed size, there is nothing to do.)
function drawBoom() {
  const banner = element('extreme-banner');
  const width = banner.offsetWidth, height = banner.offsetHeight;
  if (width < 60 || height < 20) return;
  const spike = parseFloat(window.getComputedStyle(banner).getPropertyValue('--boom-spike')) || 9;   // how far the spikes reach above and below the button: style.css says
  const drawnFor = `${width} ${height} ${spike}`;
  if (drawnFor === boomDrawnFor) return;
  boomDrawnFor = drawnFor;

  // Do the words fit across the banner? On a very narrow screen they may not:
  // then they are shrunk until they do.
  const words = banner.querySelector('.boom-words');
  words.style.transform = '';
  const room = width - 34;                                                 // (the red blast is a little smaller than the banner)
  if (words.offsetWidth > room) words.style.transform = `scale(${(room / words.offsetWidth).toFixed(3)})`;

  drawBurst(element('boom-art'), width, height, spike, 'boom');
}

// --- The sign as a ride begins ("GET 200 TO WIN!") -----------------------------------
// Pick `count` things from a list at random, each at most once.
function pickSome(list, count) {
  const pool = list.slice(), picked = [];
  while (pool.length && picked.length < count) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return picked;
}

// Put two pictures on the sign's corners: two of your pictures of the prize,
// picked at random; a drawn sweet takes the place of any that is missing.
function fillGoalPictures() {
  const pictures = pickSome(photosFor(extremeOn), 2);     // (of this ride's prize: the small candy, or the big candy)
  const sweets = pickSome(DRAWN_SWEETS, 2);
  const unit = Math.min(1.1, Math.max(0.72, Math.min(window.innerWidth, window.innerHeight) / 400));   // smaller on a small screen
  [element('goal-pic-1'), element('goal-pic-2')].forEach((holder, index) => {
    holder.textContent = '';
    const picture = pictures[index];
    if (picture) {
      // In a white frame, as big as fits a box 66 wide and 56 tall (a tall thin picture may stand 74 tall).
      const roomWide = 66 * unit, roomTall = (picture.aspect < 0.5 ? 74 : 56) * unit;
      let wide = roomWide, tall = wide / picture.aspect;
      if (tall > roomTall) { tall = roomTall; wide = tall * picture.aspect; }
      const image = make('img');
      image.src = picture.src;
      image.alt = '';
      image.style.width = `${Math.round(wide)}px`;
      image.style.height = `${Math.round(tall)}px`;
      holder.append(image);
    } else {
      const [shape, color] = sweets[index];
      const size = Math.round(50 * unit);
      const drawing = svgPiece('svg', { viewBox: '0 0 48 48', width: size, height: size, class: color });
      drawing.append(svgPiece('use', { href: '#' + shape }));
      holder.append(drawing);
    }
  });
}

// Put the sign where there is room, and its arrow on the jar's count.
//   • Above the jar, the arrow pointing down, if the countdown's number and
//     words can move up far enough to leave it room (an upright phone, a
//     laptop). The countdown is told how much room to leave (--count-clear).
//   • Otherwise beside the jar, to the right of the scale, the arrow pointing
//     left (a phone held sideways), with its words stacked: either clear of
//     the countdown's words altogether or tucked in under them.
// Whichever of those lets the sign be biggest is used, and if the room is
// still too small the whole sign is shrunk to fit it. A sign shrunk too far
// cannot be read, so on a very small screen it first gives up its two
// pictures ("bare"), and if even that is not enough it stays away
// altogether ("crowded": the jar's own "/200" still says how many win).
// (Called when the sign appears and whenever the screen changes shape.)
const GOAL_SMALLEST = 0.7;               // with its pictures, the sign is never shrunk below this…
const GOAL_SMALLEST_BARE = 0.62;         // …and without them, never below this
function placeGoal() {
  const pop = element('goal-pop');
  if (!isVisible(pop)) return;
  const gameBox = element('game'), sign = element('goal-sign'), arrow = element('goal-arrow');
  pop.classList.remove('bare', 'crowded');
  let plan = planGoal(true);
  if (plan.fit < GOAL_SMALLEST) {
    pop.classList.add('bare');
    plan = planGoal(false);
    if (plan.fit < GOAL_SMALLEST_BARE) {
      pop.classList.remove('beside', 'stacked');
      pop.classList.add('crowded');
      gameBox.classList.remove('sign-beside');
      gameBox.style.setProperty('--count-clear', `${plan.scaleRoom}px`);
      return;
    }
  }
  pop.classList.toggle('beside', !plan.above);
  // (Beside the jar, the sign stands in the bottom right corner, where the
  // right steering button is: style.css keeps the two steering buttons back
  // until the countdown is over, from this class.)
  gameBox.classList.toggle('sign-beside', !plan.above);
  pop.classList.toggle('stacked', plan.stacked);
  gameBox.style.setProperty('--count-clear', `${plan.clear}px`);
  sign.style.left = `${Math.round(plan.left)}px`;
  sign.style.top = `${Math.round(plan.top)}px`;
  sign.style.transform = plan.fit < 1 ? `scale(${plan.fit.toFixed(3)})` : '';
  arrow.style.left = `${Math.round(plan.arrowLeft)}px`;
  arrow.style.top = `${Math.round(plan.arrowTop)}px`;
  const body = element('goal-body');
  drawBurst(element('goal-art'), body.offsetWidth, body.offsetHeight, 9, 'goal');
}

// Work out where the sign would go and how big it could be, with its two
// pictures or without them. Returns { above, stacked, fit, left, top,
// arrowLeft, arrowTop, clear, scaleRoom }: positions are measured from the
// game's top left corner; `fit` is how much of its full size the sign can
// have (1 = all of it); `clear` is the room the countdown must leave at the
// bottom of the screen.
function planGoal(withPictures) {
  const pop = element('goal-pop');
  const gameBox = element('game'), game = gameBox.getBoundingClientRect();
  const panel = element('hud-scale').getBoundingClientRect();
  const row = element('scale-row').getBoundingClientRect();
  const jar = element('hud-jar').getBoundingClientRect();
  const body = element('goal-body');
  const EDGE = 10, ARROW_LONG = 34.5, ARROW_WIDE = 30, GAP = 5, SPIKE = 12;      // pixels
  const pictures = withPictures
    ? Math.max(element('goal-pic-1').offsetHeight, element('goal-pic-2').offsetHeight) - 2      // how far the pictures stand above the sign
    : 0;
  const scaleRoom = Math.round(game.bottom - panel.top + 8);                     // the room the scale and the jar take at the bottom
  const numberBox = element('countdown-number').getBoundingClientRect();
  const hintNow = element('countdown-hint').getBoundingClientRect();
  const countdownTall = hintNow.bottom - numberBox.top;                          // the countdown's number and words, together
  const jarMiddle = (jar.left + jar.right) / 2;

  // ABOVE THE JAR. (If the words do not fit on one line across the screen, they are stacked.)
  pop.classList.remove('beside', 'stacked');
  const roomAcross = game.width - (EDGE + SPIKE) * 2;
  const stackedAbove = body.offsetWidth > roomAcross;
  pop.classList.toggle('stacked', stackedAbove);
  const wideAbove = body.offsetWidth, tallAbove = body.offsetHeight;
  // The sign's bottom edge sits just above the arrow. Above its top edge stand
  // its pictures (or, without them, just the points of the explosion). The
  // countdown's number and words need the room above that: they keep HEAD
  // from the top of the screen and BREATH above the sign.
  const HEAD = 24, BREATH = 10;
  const lowest = row.top - 3 - ARROW_LONG - GAP - SPIKE;
  const standsUp = Math.max(pictures, SPIKE);
  const roomDown = lowest - game.top - HEAD - BREATH - countdownTall;
  const fitAbove = Math.min(1, roomAcross / wideAbove, roomDown / (tallAbove + standsUp));

  // BESIDE THE JAR. The arrow's tip just right of the scale, level with the jar.
  // (The countdown then only keeps clear of the scale: see where its words are.)
  pop.classList.add('beside', 'stacked');
  gameBox.style.setProperty('--count-clear', `${scaleRoom}px`);
  const hint = element('countdown-hint').getBoundingClientRect();
  const wideBeside = body.offsetWidth, tallBeside = body.offsetHeight;
  const jarLevel = (row.top + row.bottom) / 2;
  const rightEdge = game.right - EDGE - SPIKE, lowEdge = game.bottom - EDGE - SPIKE;
  const nearLeft = panel.right + 3 + ARROW_LONG + GAP + SPIKE;                   // as close to the arrow as it can be
  // (1) clear of the countdown's words: to the right of them, as tall as it likes
  const clearLeft = Math.max(nearLeft, hint.right + GAP + SPIKE + 8);
  const fitClear = Math.min(1, (rightEdge - clearLeft) / wideBeside, (lowEdge - (game.top + EDGE + pictures + SPIKE)) / tallBeside);
  // (2) tucked in under the countdown's words: next to the arrow, but only as tall as the room under them
  const underTop = hint.bottom + GAP + SPIKE;
  const fitUnder = Math.min(1, (rightEdge - nearLeft) / wideBeside, (lowEdge - underTop) / (tallBeside + pictures));
  const fitBeside = Math.max(fitClear, fitUnder);

  if (fitAbove >= 1 || fitAbove >= fitBeside) {
    // Above: the arrow's tip just above the jar; the sign above the arrow, in
    // the middle of the screen (moved over if the arrow would miss it).
    const fit = Math.max(0, fitAbove);
    let left = (game.left + game.right) / 2 - (wideAbove * fit) / 2;
    left = Math.max(Math.min(left, jarMiddle - 26), jarMiddle + 26 - wideAbove * fit);
    left = Math.max(game.left + EDGE + SPIKE, Math.min(left, game.right - EDGE - SPIKE - wideAbove * fit));
    return {
      above: true, stacked: stackedAbove, fit, scaleRoom,
      left: left - game.left,
      top: lowest - tallAbove * fit - game.top,
      arrowLeft: jarMiddle - ARROW_WIDE / 2 - game.left,
      arrowTop: row.top - 3 - ARROW_LONG - game.top,
      clear: Math.ceil(game.bottom - (lowest - (tallAbove + standsUp) * fit - BREATH)),
    };
  }
  let fit, left, top;
  if (fitClear >= fitUnder) {
    fit = Math.max(0, fitClear);
    left = clearLeft;
    top = Math.min(lowEdge - tallBeside * fit, Math.max(game.top + EDGE + SPIKE + pictures * fit, jarLevel - (tallBeside * fit) / 2));
  } else {
    fit = Math.max(0, fitUnder);
    left = nearLeft;
    top = Math.min(lowEdge - tallBeside * fit, Math.max(underTop + pictures * fit, jarLevel - (tallBeside * fit) / 2));
  }
  return {
    above: false, stacked: true, fit, scaleRoom,
    left: left - game.left,
    top: top - game.top,
    arrowLeft: panel.right + 3 + ARROW_LONG / 2 - ARROW_WIDE / 2 - game.left,
    arrowTop: jarLevel - ARROW_LONG / 2 - game.top,
    clear: scaleRoom,
  };
}

// --- The candy jar in the HUD ---------------------------------------------------
// Draw `count` candies in the jar: the number, how high the jar is filled, how
// many sweets show in it, and (once it holds enough to win) its golden glow.
function drawJar(count) {
  const share = Math.min(1, count / Math.max(numbers.target, 1));      // 0 = empty, 1 = enough to win (it can hold more)
  element('jar-now').textContent = String(count);
  const fill = element('jar-fill');
  fill.setAttribute('y', (JAR_FLOOR - JAR_ROOM * share).toFixed(1));
  fill.setAttribute('height', (JAR_ROOM * share + 2).toFixed(1));
  const sweets = element('jar-bits').children;
  const showing = Math.round(share * sweets.length);
  for (let i = 0; i < sweets.length; i++) sweets[i].classList.toggle('in', i < showing);
  element('hud-jar').classList.toggle('full', count >= numbers.target);
}

// --- The clock on the win screen --------------------------------------------------
// Today's date and the time to the second, as the device's own clock shows
// them (so they are in the player's own language and style).
function showClock() {
  const now = new Date();
  let text;
  try {
    text = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' +
           now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch (error) {
    text = now.toTimeString().slice(0, 8);                // a very old browser: just 14:03:27
  }
  element('win-clock').textContent = text;
}

// --- The pictures of the prizes ----------------------------------------------------
// Look for the pictures named in content.js: the small candy's
// ("smallPhotos") and the big candy's ("photos"), each list one name after
// the other, stopping at the first one that is not there. Each is tried
// under its name as written and then with the other usual endings (.jpg,
// .jpeg, .png). Whatever is found is kept (the browser has then downloaded
// it, so it shows at once later) and shown on the badge and on the win
// screen; the sign at the start of each ride picks two at random. Only the
// pictures of the prize in question are ever shown (see showPhotos). If
// there are none, nothing changes: the
// drawn sweets are already in place, and missing pictures are normal. (Each
// one is tried out on an image that is not part of the page, so the page
// never shows a broken picture and the game's error catcher never hears of
// it. The browser's own developer console may still note that a picture was
// "not found"; that is harmless.)
function lookForPhotos() {
  const lookFor = (list, into) => {
    const names = (list || []).slice(0, 6);
    const next = (index) => {
      if (index >= names.length) { showPhotos(); return; }
      findPhoto(names[index], (found) => {
        if (!found) { showPhotos(); return; }
        into.push(found);
        next(index + 1);
      });
    };
    next(0);
  };
  lookFor(CANDY.smallPhotos, prizePhotos.small);
  lookFor(CANDY.photos, prizePhotos.big);
}

// Look for one picture. Calls done({ src, aspect }) if it is there, done(null) if not.
function findPhoto(name, done) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const tries = [name, ...PHOTO_ENDINGS.map((ending) => stem + ending).filter((other) => other !== name)];
  const tryNext = () => {
    if (!tries.length) { done(null); return; }
    const src = './' + encodeURIComponent(tries.shift());
    const picture = new Image();
    picture.onload = () => {
      if (picture.naturalWidth > 0 && picture.naturalHeight > 0) done({ src, aspect: picture.naturalWidth / picture.naturalHeight, image: picture });
      else tryNext();                                       // not really a picture
    };
    picture.onerror = tryNext;
    picture.src = src;
  };
  tryNext();
}

// Show the pictures of one prize, the small candy's (`extreme` false) or the
// big candy's (true): the first two that were found, on the badge and on the
// win screen. If none were found, the drawn sweets are left to do the job.
// (Called with nothing, it shows again the ones already on show: a picture
// has just been found.)
function showPhotos(extreme = photosOnShow) {
  photosOnShow = extreme === true;
  const shown = photosFor(photosOnShow).slice(0, 2);
  for (const slot of [1, 2]) setVisible(element('badge-photo-' + slot), false);     // (the last prize's pictures go)

  // On the badge: each in a white frame at one of the lower corners (one
  // picture alone: in the middle). The frame takes the picture's shape, as
  // big as fits the room there is. (Sizes are in the badge drawing's own
  // units: it is 320 wide and 240 tall.)
  shown.forEach((photo, index) => {
    let roomWide = 122, roomTall = 104;
    if (photo.aspect < 0.5) roomTall = 150;                 // a tall thin picture may stand taller: it is narrow, so it stays clear of the words
    else if (photo.aspect > 1.7) { roomWide = 150; roomTall = 86; }
    const BORDER = 4;
    let wide = roomWide - BORDER * 2, tall = wide / photo.aspect;
    if (tall > roomTall - BORDER * 2) { tall = roomTall - BORDER * 2; wide = tall * photo.aspect; }
    const cardWide = wide + BORDER * 2, cardTall = tall + BORDER * 2;
    const x = shown.length === 1 ? 160 - cardWide / 2 : (index === 0 ? 8 : 312 - cardWide);
    const group = element('badge-photo-' + (index + 1));
    group.setAttribute('transform', `translate(${x.toFixed(1)} ${(232 - cardTall).toFixed(1)})`);
    const card = group.querySelector('rect'), image = group.querySelector('image');
    for (const [name, value] of [['width', cardWide], ['height', cardTall], ['rx', 6]]) card.setAttribute(name, value.toFixed(1));
    for (const [name, value] of [['x', BORDER], ['y', BORDER], ['width', wide], ['height', tall]]) image.setAttribute(name, value.toFixed(1));
    image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    image.setAttribute('href', photo.src);
    setVisible(group, true);
  });

  // On the win screen: side by side, all the same height (style.css works the
  // height out from how many there are and how wide they are for their height).
  const box = element('win-photo');
  box.textContent = '';
  box.style.setProperty('--photo-count', String(Math.max(1, shown.length)));
  box.style.setProperty('--photo-shapes', (shown.reduce((sum, photo) => sum + photo.aspect, 0) || 1).toFixed(3));
  for (const photo of shown) {
    const image = make('img');
    image.src = photo.src;
    image.alt = '';
    box.append(image);
  }
  setVisible(box, shown.length > 0);

  element('game').classList.toggle('has-photo', shown.length > 0);    // style.css shrinks the badge's drawing toward the top to make room…
  element('game').classList.toggle('has-photos', shown.length > 1);   // …and with two pictures leaves out the two sweets they cover
}

// A screen was shown or hidden. Note on the game whether any full screen
// (start, how-to, Paused, end) is up: style.css uses "screen-up" to tuck the
// debug readout out of the way of the screen's words.
function screensChanged() {
  const up = ['screen-start', 'screen-howto', 'screen-end', 'screen-paused', 'screen-invalid'].some((id) => isVisible(element(id)));
  element('game').classList.toggle('screen-up', up);
}

// The how-to screen's steering tip: the words, and which of its three
// pictures to show (style.css picks the picture from the class).
function showSteeringTip(mode, words) {
  const screen = element('screen-howto');
  screen.classList.toggle('steer-tilt', mode === 'tilt');
  screen.classList.toggle('steer-buttons', mode === 'buttons');
  screen.classList.toggle('steer-keyboard', mode === 'keyboard');
  element('howto-steer-text').textContent = words;
}

// Show the message panel if either of its parts is showing, and hide it if
// neither is. `popIn` plays its little entrance again (for a new notice).
function showMessages(popIn) {
  const panel = element('messages');
  const both = isVisible(element('notice')) && isVisible(element('fact'));
  const wanted = isVisible(element('notice')) || isVisible(element('fact'));
  if (!wanted && aside) ui.stepAside(false);                // nothing left to show: nothing to keep aside
  if (wanted && popIn) {
    setVisible(panel, false);
    void panel.offsetWidth;                                 // restart the pop-in animation
  }
  setVisible(panel, wanted);

  // On a very small screen the two parts together can be too tall for the room
  // they have: the panel would reach the middle of the screen, where the track
  // ahead is. Then they take turns: the notice now, the fact once the notice
  // has gone. (style.css hides the fact while the panel has this class.)
  panel.classList.remove('one-at-a-time');
  if (both) {
    const height = element('game').clientHeight || 1;
    const top = panel.offsetTop / height, bottom = (panel.offsetTop + panel.offsetHeight) / height;
    if (top < TRACK_BAND[1] && bottom > TRACK_BAND[0]) panel.classList.add('one-at-a-time');
  }
  hudChanged();                                             // the panel changed size: measure the HUD again
}

// A zone's name with a small square of its color in front (style.css draws the square).
function zoneName(zone) {
  const name = make('div', 'zone-name', zone.name);
  name.style.setProperty('--zone-color', zone.color);
  return name;
}

// The parts of the end screen that are the same after every ride: the six
// facts under their zones, each with its source if one has been filled in,
// and the line from Leo Africanus with his name under it.
function fillRecap() {
  const facts = element('end-facts');
  facts.textContent = '';
  for (const zone of CONTENT.zones) {
    facts.append(zoneName(zone));
    for (const fact of zone.facts) {
      facts.append(make('p', '', fact.text));
      if (fact.source) facts.append(make('p', 'source', '— ' + fact.source));
    }
  }
  // A paraphrase, not his exact words: plain text, no quotation marks.
  element('end-source-text').textContent = CONTENT.sourceLine.text;
  element('end-source-name').textContent = '— ' + CONTENT.sourceLine.source;
}

// The end screen's "there is more below" arrow: on while its scrolling part
// has something further down that is not yet in view.
function showMoreBelow() {
  const more = element('end-more');
  more.classList.toggle('more-below', more.scrollHeight - more.scrollTop - more.clientHeight > 4);
}

let debugOpen = false;                 // is the debug readout showing everything, or just its one line?
let debugText = { summary: '', details: '' };
function showDebugText() {
  element('debug').classList.toggle('open', debugOpen);   // style.css shows the Clear button only while it is open
  element('debug-text').textContent = debugOpen ? `${debugText.summary}\n${debugText.details}\n(tap to shrink)` : `${debugText.summary} ▸`;
}
