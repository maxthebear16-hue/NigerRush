// =============================================================================
// ui.js — screens, HUD and messages
// =============================================================================
// Everything the player reads or taps that is not part of the 3D world: the
// start screen, the countdown, the ride HUD (zone, score, streak, balance
// scale), pop-up messages, the end screen.
//
// main.js decides WHEN things happen ("the ride just started", "gold was
// picked up"). This file only knows HOW to show them. Every word it shows
// comes from content.js: there is no player-facing text written in this file,
// only symbols such as × and +.
//
// Still to come in Stage D: the how-to screen, the fact banners, and the full
// end screen. Until then the end screen is a simple score summary.
// =============================================================================

import { CONTENT } from './content.js';

const element = (id) => document.getElementById(id);
const setVisible = (node, visible) => node.classList.toggle('hidden', !visible);

// On a laptop, put the keyboard focus on a screen's main button so pressing
// Enter or Space works. (Phones have no keyboard, so skip it there.)
const hasKeyboard = !window.matchMedia('(pointer: coarse)').matches;
const focusButton = (id) => { if (hasKeyboard) element(id).focus({ preventScroll: true }); };

// 12345 → "12,345"
const withCommas = (number) => Math.round(number).toLocaleString('en-US');

// Play a one-shot animation from style.css again from its beginning.
function replay(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;                 // makes the browser notice the class went away
  node.classList.add(className);
}

const TEXT = CONTENT.text;             // buttons, headings and hints, from content.js

// One-line steering instructions for each way of steering.
const STEERING_HINTS = {
  tilt: TEXT.steerTilt,
  touch: TEXT.steerTouch,
  keyboard: TEXT.steerKeyboard,
};
// What the countdown says. With tilt, the phone's position at the end of the
// countdown becomes "straight", so the player is asked to hold it still.
const COUNTDOWN_HINTS = {
  tilt: TEXT.holdSteady,
  touch: TEXT.steerTouch,
  keyboard: TEXT.steerKeyboard,
};
// What to say about the scale as each zone ends.
const BALANCE_LABELS = {
  balanced: TEXT.bonusBalanced,
  near: TEXT.bonusNear,
  tipped: TEXT.bonusTipped,
  light: TEXT.bonusLight,
};

const SCALE_SWING = 20;                // degrees the HUD scale's beam tips when everything is on one side

let steeringHint = '';                 // empty until the steering method is known
let countdownHint = TEXT.getReady;
let toastTimer = 0;

// What the HUD is showing right now. The game loop reports the score, streak
// and scale every frame; the page is only touched when one of them changes.
let shownProgress = -1;
let shownScore = -1;
let shownMultiplier = -1;
let shownStep = -1;
let shownAngle = null;
let shownBalanced = null;
let shownLoad = -1;

export const ui = {
  // main.js replaces these with its own functions, so it hears about taps.
  onStart: null,
  onPlayAgain: null,
  onResume: null,
  onRecenter: null,

  // Fill in every word from content.js, then wire up the buttons.
  // (index.html holds the empty boxes; this puts the words in them.)
  init(buildLabel) {
    document.title = CONTENT.title;
    element('start-title').textContent = CONTENT.title;
    element('start-premise').textContent = CONTENT.premise;
    element('start-button').textContent = TEXT.start;
    element('end-title').textContent = TEXT.rideComplete;
    element('end-score-label').textContent = TEXT.score;
    element('again-button').textContent = TEXT.playAgain;
    element('paused-title').textContent = TEXT.paused;
    element('resume-button').textContent = TEXT.resume;
    element('rotate-text').textContent = TEXT.rotate;
    element('recenter-button').textContent = TEXT.recenter;
    element('hud-score-label').textContent = TEXT.score;
    element('hud-streak-label').textContent = TEXT.streak;
    element('build-label').textContent = buildLabel;     // the version stamp, set in main.js

    // Hand the gold, salt and obstacle colors to style.css (for the HUD's
    // scale and the hit flash), so they too are only written in content.js.
    const style = document.documentElement.style;
    style.setProperty('--gold', CONTENT.pickups.gold.color);
    style.setProperty('--salt', CONTENT.pickups.salt.color);
    style.setProperty('--hazard', CONTENT.hazard.color);

    element('start-button').addEventListener('click', () => { if (this.onStart) this.onStart(); });
    element('again-button').addEventListener('click', () => { if (this.onPlayAgain) this.onPlayAgain(); });
    element('resume-button').addEventListener('click', () => { if (this.onResume) this.onResume(); });
    element('recenter-button').addEventListener('click', () => { if (this.onRecenter) this.onRecenter(); });
  },

  // Less motion on screen: switches off the decorative animations in style.css.
  setReducedMotion(reduced) {
    document.documentElement.classList.toggle('reduced-motion', reduced);
  },

  // --- Loading -----------------------------------------------------------------
  hideLoading() {
    setVisible(element('loading'), false);
  },

  // --- Start screen ------------------------------------------------------------
  showStart() {
    setVisible(element('screen-start'), true);
    focusButton('start-button');
  },
  hideStart() {
    setVisible(element('screen-start'), false);
  },

  // --- Steering method ---------------------------------------------------------
  // Called whenever the steering method is decided or changes. Remembers the
  // matching instructions and shows the Re-center button only for tilt.
  setSteering(mode, tiltDenied) {
    const switchedOff = mode === 'touch' && tiltDenied ? TEXT.tiltOff + ' ' : '';
    steeringHint = switchedOff + (STEERING_HINTS[mode] || STEERING_HINTS.keyboard);
    countdownHint = switchedOff + (COUNTDOWN_HINTS[mode] || COUNTDOWN_HINTS.keyboard);
    element('countdown-hint').textContent = countdownHint;
    setVisible(element('recenter-button'), mode === 'tilt');
  },
  showSteeringHint() {
    if (steeringHint) this.toast(steeringHint);
  },

  // --- Countdown ---------------------------------------------------------------
  showCountdown(number) {
    element('countdown-number').textContent = String(number);
    element('countdown-hint').textContent = countdownHint;
    setVisible(element('countdown'), true);
  },
  hideCountdown() {
    setVisible(element('countdown'), false);
  },

  // --- Ride HUD ----------------------------------------------------------------
  showHud(visible) {
    setVisible(element('hud'), visible);
  },
  setZone(name) {
    element('hud-zone').textContent = name;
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
  //   tilt     : -1 (all salt) … 0 (level) … +1 (all gold). Gold is the left pan.
  //   balanced : true while the scale would earn the full bonus if the zone ended now
  //   load     : 0 … 1, how close the scale is to holding enough to count
  setScale(tilt, balanced, load) {
    // Small tilts are drawn a little larger than life, so they can be seen at a glance.
    const angle = Math.round(-Math.sign(tilt) * Math.pow(Math.abs(tilt), 0.75) * SCALE_SWING * 10) / 10;
    if (angle !== shownAngle) {
      shownAngle = angle;
      // Turn the beam about its middle, and each pan back the other way about
      // the point it hangs from, so the pans always hang straight down.
      element('scale-beam').setAttribute('transform', `rotate(${angle} 60 20)`);
      element('scale-pan-gold').setAttribute('transform', `rotate(${-angle} 16 20)`);
      element('scale-pan-salt').setAttribute('transform', `rotate(${-angle} 104 20)`);
    }
    if (balanced !== shownBalanced) {
      shownBalanced = balanced;
      element('hud-scale').classList.toggle('balanced', balanced);     // style.css shows the tick and a white outline
    }
    const rounded = Math.round(load * 100) / 100;
    if (rounded !== shownLoad) {
      shownLoad = rounded;
      element('hud-scale-fill').style.transform = `scaleX(${rounded})`;
    }
  },

  // A zone just ended: announce what its scale earned, and the clean-zone
  // bonus if nothing was hit. `result` comes from score.js.
  showBonus(result) {
    const lines = [];
    const label = BALANCE_LABELS[result.balance];
    lines.push(result.balanceBonus > 0 ? `${label} +${withCommas(result.balanceBonus)}` : label);
    if (result.cleanBonus > 0) lines.push(`${TEXT.bonusClean} +${withCommas(result.cleanBonus)}`);
    this.toast(lines.join('\n'), 4.5);
  },

  // An obstacle was hit: the screen edges glow for a moment and the streak pill shudders.
  flashHit() {
    replay(element('hit-flash'), 'flash');
    replay(element('hud-streak'), 'lost');
  },

  // --- Toast: a message that shows for a few seconds ---------------------------
  toast(message, seconds = 4) {
    const toast = element('toast');
    toast.textContent = message;
    setVisible(toast, false);
    void toast.offsetWidth;                                   // restart the pop-in animation
    setVisible(toast, true);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => setVisible(toast, false), seconds * 1000);
  },
  hideToast() {
    window.clearTimeout(toastTimer);
    setVisible(element('toast'), false);
  },

  // --- End screen ----------------------------------------------------------------
  // `summary` (only needed when showing) holds the finished ride's numbers:
  //   { total, pickupPoints, balancePoints, cleanPoints,
  //     gold, goldAvailable, salt, saltAvailable, hits }
  showEnd(visible, summary) {
    if (visible && summary) {
      element('end-score-value').textContent = withCommas(summary.total);

      // How the score was earned: a label on the left, its points on the right.
      const rows = [
        [TEXT.totalPickups, summary.pickupPoints],
        [TEXT.totalBalance, summary.balancePoints],
        [TEXT.totalClean, summary.cleanPoints],
      ];
      const breakdown = element('end-breakdown');
      breakdown.textContent = '';
      for (const [label, points] of rows) {
        const name = document.createElement('div');
        name.textContent = label;
        const value = document.createElement('div');
        value.className = 'points';
        value.textContent = withCommas(points);
        breakdown.append(name, value);
      }

      // How much was collected, and how many obstacles were hit.
      const counts = [
        `${CONTENT.pickups.gold.label} ${summary.gold} / ${summary.goldAvailable}`,
        `${CONTENT.pickups.salt.label} ${summary.salt} / ${summary.saltAvailable}`,
        `${TEXT.obstaclesHit} ${summary.hits}`,
      ];
      const list = element('end-counts');
      list.textContent = '';
      for (const text of counts) {
        const item = document.createElement('span');
        item.textContent = text;
        list.append(item);
      }
    }
    setVisible(element('screen-end'), visible);
    if (visible) {
      element('screen-end').scrollTop = 0;
      focusButton('again-button');
    }
  },

  // --- Paused / rotate -----------------------------------------------------------
  showPaused(visible) {
    setVisible(element('screen-paused'), visible);
    if (visible) focusButton('resume-button');
  },
  showRotate(visible) {
    setVisible(element('rotate'), visible);
  },

  // --- Debug readout (?debug=1) ----------------------------------------------------
  // `summary` is one short line that is always showing. `details` is the rest,
  // which only shows while the readout is open. Tapping the readout opens or
  // shuts it. (Shut, it is small enough never to cover the track ahead.)
  showDebug(summary, details) {
    const debug = element('debug');
    if (debug.classList.contains('hidden')) {             // the first call: switch it on
      setVisible(debug, true);
      debug.addEventListener('click', () => {
        debugOpen = !debugOpen;
        showDebugText();
      });
    }
    debugText = { summary, details };
    showDebugText();
  },
};

let debugOpen = false;                 // is the debug readout showing everything, or just its one line?
let debugText = { summary: '', details: '' };
function showDebugText() {
  const debug = element('debug');
  debug.classList.toggle('open', debugOpen);
  debug.textContent = debugOpen ? `${debugText.summary}\n${debugText.details}\n(tap to shrink)` : `${debugText.summary} ▸`;
}
