// =============================================================================
// audio.js — music and sound effects
// File version: 15  (Do not change this line. index.html reads it, to tell you
//                    if an older copy of this file has been left on the site.)
// =============================================================================
// The ride has a soundtrack in four parts, and this file plays them:
//
//   SLOW SONG    from the countdown until the camera looks at the tomb
//   TRANSITION   a short clip while the camera is on the tomb; the slow song
//                fades away under it, and the clip is timed to end just as…
//   FAST SONG    …this begins: the moment the camera faces forward again, at
//                the top of the big drop, where the cart speeds up. It plays
//                to the finish line
//   WIN / LOSE   one of two clips as the end screen appears
//
// It also makes the small sound effects (a blip for gold, a crunch for a
// crash…). Those are made here from plain tones, so they need no files.
//
// The five music files are played exactly as they are: nothing here changes
// their speed or edits them. (So are two short clips of extreme mode's: the
// monkeys' call whenever they come, and the rocket that sounds from the
// moment the Nitrogen Boost's fire comes out. If the rocket's file is not on
// the site, a whoosh made here takes its place.) Their names are listed in content.js ("sound"),
// so a song can be swapped by uploading another file and changing one name
// there. A file that is missing simply means silence for that part: nothing
// breaks.
//
// The rest of the game only ever says WHAT HAPPENED ("the ride began", "the
// camera is on the tomb", "the ride ended, and it was won"). What to play,
// when to fade and how loud is all decided here.
//
// THREE THINGS ABOUT PHONES that shape this file:
//   1. A web page may only START making sound from inside a tap. So the sound
//      system is started by the first button the player taps: Start, or a
//      Sound button. Every button that starts something calls audio.wake().
//   2. SOUND STARTS ON, unless content.js says otherwise ("startsOn") or the
//      player has switched it off (their choice is remembered on the device
//      for next time). Because of point 1, "on" cannot mean music on the
//      start screen: the music begins with the countdown, after Start. What
//      CAN begin at once is the downloading: with sound on, the music files
//      are fetched as soon as the page is up, the slow song first, so that
//      it is ready by the countdown.
//   3. A song takes far more memory once it is unpacked for playing than its
//      file does. So a song is only kept unpacked while it is needed: the slow
//      song is let go as it fades out, the fast song when the ride ends.
// =============================================================================

// --- Tuning ------------------------------------------------------------------
const SLOW_FADES_FOR = 0.9;        // seconds: the slow song fades away under the transition clip
const FAST_FADES_FOR = 0.5;        // seconds: the fast song fades out at the finish line
const SWITCH_FADES_FOR = 0.06;     // seconds: turning sound on or off is a very quick fade, so it never clicks
const CRASH_DIP = 0.45;            // a crash dips the music to this share of its loudness for a moment, so the crunch is heard
const REMEMBER_KEY = 'songhai-ride-sound';
const PARTS = ['slow', 'transition', 'fast', 'win', 'lose', 'prank', 'boost'];     // ('prank': the monkeys' call, as they come in extreme mode. 'boost': the Nitrogen Boost's rocket. Two short clips, fetched only on an extreme ride.)
const SONGS = ['slow', 'fast'];    // these two start again from the top if they ever run out (a very slow ride)

// --- State ---------------------------------------------------------------------
let files = {};                    // part -> file name (from content.js)
let volumes = {};                  // part -> how loud, 0 to 1 (from content.js); also "effects"
let clipOverlaps = 0.85;           // seconds: the transition clip's last moments (its dying echo) lap over the start of the fast song (from content.js)
let wantOn = false;                // the player's choice: is sound switched on?
let context = null;                // the browser's sound system ("AudioContext"). Made on the first tap that needs it
let unsupported = false;           // true on a browser with no sound system at all
let held = false;                  // true while the game is paused or the page is hidden: nothing may sound
let master = null;                 // everything passes through here (this is what the Sound button turns up and down)
let musicBus = null;               // …the songs and clips…
let effectsBus = null;             // …and the sound effects
// Where in the soundtrack the ride is: 'idle' (no ride), 'slow', 'transition', 'fast' or 'ended'.
let phase = 'idle';
let winWanted = false;             // the jar has filled this ride: the winning clip is worth getting ready (see winLikely)
const downloads = {};              // part -> a promise of the file's bytes, as downloaded (null if the file is missing)
const unpacking = {};              // part -> a promise of the song unpacked for playing, while that is under way
const unpacked = {};               // part -> the song unpacked and ready to play
const missing = {};                // part -> true if its file could not be found or read
const playing = {};                // part -> { source, gain, from } while it is sounding (or waiting for its moment: see `from`)
const happened = [];               // a short diary of what was played and when (for the debug readout and for tests)

function note(what) {
  happened.push({ at: context ? Number(context.currentTime.toFixed(3)) : 0, what });
  if (happened.length > 80) happened.shift();
}

// Is sound on, and is there a sound system to make it with?
function active() {
  return wantOn && context !== null && !unsupported;
}

function remember() {
  try {
    window.localStorage.setItem(REMEMBER_KEY, wantOn ? 'on' : 'off');
  } catch (error) {
    // Storage refused (private browsing, for one). The choice then lasts until the page is closed.
  }
}

// --- The sound system ------------------------------------------------------------
// Make it, the first time it is needed, and wake it. This must happen inside
// a tap. Returns the sound system, or null if this browser has none.
function wakeContext() {
  if (unsupported) return null;
  if (!context) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      unsupported = true;
      return null;
    }
    try {
      context = new AudioContextClass();
    } catch (error) {
      unsupported = true;
      return null;
    }
    master = context.createGain();
    master.gain.value = wantOn ? 1 : 0;
    master.connect(context.destination);
    musicBus = context.createGain();
    musicBus.connect(master);
    effectsBus = context.createGain();
    effectsBus.gain.value = volumes.effects === undefined ? 0.5 : volumes.effects;
    effectsBus.connect(master);
    // iPhones treat a web page's sound like a ringtone: the silent switch on
    // the side of the phone mutes it. The player has just asked for sound, so
    // tell the phone this is music to be played. (Only newer iPhones
    // understand this; on the others the silent switch still wins.)
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (error) {
      // Not understood here. Nothing to do.
    }
    note('sound system started');
  }
  if (held) {
    // The game is paused: the sound system must not run yet. (audio.resume() starts it.)
    if (context.state === 'running') context.suspend().catch(() => {});
    return context;
  }
  // Some phones start the sound system asleep, or put it to sleep (a phone
  // call, the screen locking). A tap is the moment it can be woken.
  if (context.state !== 'running') context.resume().catch(() => {});
  // A silent click: on older iPhones this is what actually unlocks sound.
  try {
    const click = context.createBufferSource();
    click.buffer = context.createBuffer(1, 1, 22050);
    click.connect(context.destination);
    click.start(0);
  } catch (error) {
    // Harmless if it fails.
  }
  return context;
}

// Any tap or key press at all: if sound is on and the phone has put the sound
// system to sleep behind the game's back, this wakes it again.
function onAnyTap() {
  if (active() && !held && context.state !== 'running') context.resume().catch(() => {});
}
for (const kind of ['touchend', 'click', 'keydown']) {
  document.addEventListener(kind, onAnyTap, { capture: true, passive: true });
}

// --- Files -------------------------------------------------------------------------
// Download a part's file (once). Gives its bytes, or null if it is not there.
function download(part) {
  if (!downloads[part]) {
    const name = files[part];
    if (!name) {
      downloads[part] = Promise.resolve(null);
    } else {
      // A file's name may hold characters that mean something special in a web
      // address (a space, "#", "?"…): write them the way an address needs.
      // (Brackets and underscores are fine as they are.)
      const address = name.split('/').map(encodeURIComponent).join('/');
      const fetchBytes = () => fetch(address)
        .then((answer) => (answer.ok ? answer.arrayBuffer() : null))
        .catch(() => null);
      // A crowded network drops a download now and then, so a file that does
      // not arrive is asked for once more before it is given up as missing.
      downloads[part] = fetchBytes().then((bytes) => bytes ||
        new Promise((resolve) => { window.setTimeout(() => resolve(fetchBytes()), 1500); }));
    }
  }
  return downloads[part];
}

// Download all five files, in the order the ride will need them, so that the
// one needed first never has to share the connection with the others: the
// slow song; then the transition clip and the fast song; then the two end
// clips, the winning one last.
let fetching = null;
function fetchInOrder() {
  if (!fetching) {
    fetching = download('slow')
      .then(() => Promise.all([download('transition'), download('fast')]))
      .then(() => download('lose'))
      .then(() => download('win'));
  }
  return fetching;
}

// Get a part unpacked and ready to play. Gives the unpacked song, or null if
// its file is missing or is not sound the browser can read.
function ready(part) {
  if (unpacked[part]) return Promise.resolve(unpacked[part]);
  if (missing[part] || !context) return Promise.resolve(null);
  if (!unpacking[part]) {
    unpacking[part] = download(part).then((bytes) => {
      if (!bytes || !context) return null;
      // Unpacking uses up the bytes it is given, so give it a copy: the
      // original is kept, to unpack again for the next ride.
      return new Promise((resolve) => {
        try {
          const job = context.decodeAudioData(bytes.slice(0), resolve, () => resolve(null));
          if (job && job.catch) job.catch(() => resolve(null));
        } catch (error) {
          resolve(null);
        }
      });
    }).then((song) => {
      delete unpacking[part];
      if (song) {
        unpacked[part] = song;
        note(`${part} ready`);
      } else {
        missing[part] = true;
        note(`${part} missing`);
        // (For whoever uploaded the files. Players never see this; the debug readout lists missing files too.)
        console.warn(`Sound file not found, or not a sound the browser can play: "${files[part]}". Its name in content.js ("sound") must match the uploaded file exactly.`);
      }
      return song;
    });
  }
  return unpacking[part];
}

// Let go of a part's unpacked song, to give its memory back.
function letGo(part) {
  if (unpacked[part] && !playing[part]) {
    delete unpacked[part];
    note(`${part} let go`);
  }
}

// --- Playing -------------------------------------------------------------------------
// Start a part from its beginning: now, or `after` seconds from now. (It must
// be unpacked already.)
function start(part, after = 0) {
  const song = unpacked[part];
  if (!song || !active()) return;
  stop(part);
  const source = context.createBufferSource();
  source.buffer = song;
  source.loop = SONGS.includes(part);
  const gain = context.createGain();
  gain.gain.value = volumes[part] === undefined ? 1 : volumes[part];
  source.connect(gain);
  gain.connect(musicBus);
  source.onended = () => {
    if (playing[part] && playing[part].source === source) delete playing[part];
  };
  const from = context.currentTime + Math.max(0, after);
  source.start(from);
  playing[part] = { source, gain, from };
  note(after > 0 ? `${part} starts in ${after.toFixed(2)} s` : `${part} starts`);
}

// Start a part as soon as it is ready, but only if it is still wanted by then.
// (`stillWanted` is asked at that moment: the ride may have moved on.)
function startWhenReady(part, stillWanted) {
  if (!active()) return;
  ready(part).then((song) => {
    if (song && active() && stillWanted()) start(part);
  });
}

// Stop a part at once.
function stop(part) {
  const sounding = playing[part];
  if (!sounding) return;
  delete playing[part];
  try {
    sounding.source.onended = null;
    sounding.source.stop();
  } catch (error) {
    // It had already stopped.
  }
}

// Fade a part away over `seconds`, beginning now (or `after` seconds from
// now), then stop it. With `thenLetGo`, its unpacked song is let go as well.
function fadeAway(part, seconds, thenLetGo = false, after = 0) {
  const sounding = playing[part];
  if (sounding && context) {
    delete playing[part];
    const begin = context.currentTime + Math.max(0, after);
    const level = sounding.gain.gain;
    level.cancelScheduledValues(context.currentTime);
    level.setValueAtTime(level.value, begin);
    level.linearRampToValueAtTime(0, begin + seconds);
    try {
      sounding.source.onended = null;
      sounding.source.stop(begin + seconds + 0.05);
    } catch (error) {
      // It had already stopped.
    }
    note(`${part} fades`);
  }
  if (thenLetGo) window.setTimeout(() => letGo(part), (Math.max(0, after) + seconds + 0.3) * 1000);
}

function stopEverything() {
  for (const part of PARTS) stop(part);
}

// Sound has just come on (or the sound system has just started) part-way
// through things. Fetch the files, and play what belongs to this moment.
function catchUp() {
  if (!active()) return;
  fetchInOrder();                                                         // (already under way, if sound was on when the page opened)
  if (phase === 'idle') ready('slow');                                    // nothing to play yet: get the slow song ready for the ride
  if (phase === 'slow') startWhenReady('slow', () => phase === 'slow' && !playing.slow);
  if (phase === 'transition') ready('fast');                              // the clip is too short to join late: get ready for the fast song
  if (phase === 'fast') startWhenReady('fast', () => phase === 'fast' && !playing.fast);
  // ('ended': the win or lose clip has had its moment. The end screen stays quiet.)
}

// --- Sound effects: made from plain tones, no files ------------------------------------
// One tone that slides from one pitch to another and dies away.
function tone(shape, fromHz, toHz, seconds, loudness, delay = 0) {
  const begin = context.currentTime + delay;
  const voice = context.createOscillator();
  voice.type = shape;
  voice.frequency.setValueAtTime(fromHz, begin);
  voice.frequency.exponentialRampToValueAtTime(Math.max(toHz, 1), begin + seconds);
  const level = context.createGain();
  level.gain.setValueAtTime(0.0001, begin);
  level.gain.exponentialRampToValueAtTime(loudness, begin + 0.012);
  level.gain.exponentialRampToValueAtTime(0.0001, begin + seconds);
  voice.connect(level);
  level.connect(effectsBus);
  voice.start(begin);
  voice.stop(begin + seconds + 0.02);
}

// A burst of hiss (for the crash), dulled so that it thuds instead of fizzing.
function hiss(seconds, loudness) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 900;
  const level = context.createGain();
  level.gain.value = loudness;
  source.connect(dull);
  dull.connect(level);
  level.connect(effectsBus);
  source.start();
}

// Dip the music for a moment (a crash), then let it swell back.
function dipMusic() {
  const now = context.currentTime;
  musicBus.gain.cancelScheduledValues(now);
  musicBus.gain.setTargetAtTime(CRASH_DIP, now, 0.015);
  musicBus.gain.setTargetAtTime(1, now + 0.28, 0.12);
}

const EFFECTS = {
  gold() { tone('sine', 880, 1320, 0.09, 0.4); },                                              // a bright blip
  salt() { tone('triangle', 660, 660, 0.07, 0.4); tone('triangle', 990, 990, 0.1, 0.4, 0.06); },    // two quick notes
  crash() { dipMusic(); hiss(0.28, 0.8); tone('sine', 140, 45, 0.3, 0.8); },                    // a crunch and a thud
  jarFull() { [523, 659, 784, 1047].forEach((hz, i) => tone('triangle', hz, hz, 0.16, 0.45, i * 0.09)); },   // a little fanfare
  count() { tone('square', 440, 440, 0.1, 0.22); },                                            // 3… 2… 1…
  go() { tone('square', 880, 880, 0.22, 0.22); },                                              // …go
  soundOn() { tone('sine', 660, 660, 0.09, 0.4); tone('sine', 990, 990, 0.14, 0.4, 0.08); },   // "sound is on now"
  boom() { hiss(0.55, 0.8); tone('sine', 190, 36, 0.5, 0.85); tone('square', 96, 30, 0.34, 0.25); tone('triangle', 520, 1040, 0.16, 0.25, 0.12); },   // extreme mode switched on: an explosion, and a rising chirp
  fizzle() { tone('sine', 420, 170, 0.2, 0.3); },                                              // extreme mode switched off: a little sigh
  book() { hiss(0.14, 0.5); tone('sine', 170, 70, 0.2, 0.6); },                                // the cart ran into a flying book (extreme mode): a thump, lighter than a crash
  bookFlies() { hiss(0.3, 0.28); tone('triangle', 880, 330, 0.3, 0.22); },                     // a book leaves its shelf (extreme mode): a falling whoosh
  // Extreme mode's side track, pineapple and monkeys:
  splash() { hiss(0.5, 0.45); tone('sine', 300, 120, 0.25, 0.25); },                            // the side track skims the river
  pineapple() { [659, 880, 1175, 1568].forEach((hz, i) => tone('triangle', hz, hz, 0.13, 0.4, i * 0.07)); },   // the pineapple is picked up: four rising notes
  alarm() { [0, 0.28, 0.56].forEach((at) => { tone('square', 740, 740, 0.12, 0.3, at); tone('square', 554, 554, 0.12, 0.3, at + 0.13); }); },   // "monkeys incoming": a two-note alarm, three times
  tap() { tone('sine', 520, 700, 0.04, 0.18); },                                                // one tap of the throwing game
  thrown() { hiss(0.35, 0.35); tone('triangle', 330, 1320, 0.4, 0.4); tone('triangle', 1320, 1760, 0.2, 0.3, 0.38); },   // the pineapple is thrown: a rising whoosh
  tooSlow() { tone('sawtooth', 300, 110, 0.5, 0.3); },                                          // …or it is not: a falling groan
  // The chase for the pineapple:
  unlock() { [784, 988, 1175, 1568].forEach((hz, i) => tone('triangle', hz, hz, 0.14, 0.42, i * 0.06)); },     // the Nitrogen Boost button unlocks: four quick rising notes
  nitro() { hiss(1.6, 0.8); tone('sawtooth', 70, 210, 1.3, 0.3); tone('sine', 240, 1300, 0.9, 0.18); },         // the boost itself, ONLY if the rocket's sound file is not on the site: a long whoosh
  smash() { hiss(0.16, 0.55); tone('sine', 190, 60, 0.18, 0.5); },                              // the boosted cart knocks an obstacle out of its way: a thump (nothing spills)
  bite() { hiss(0.09, 0.5); tone('square', 230, 95, 0.08, 0.2); },                              // a monkey takes a bite of the pineapple: a crunch
  lost() { tone('sawtooth', 420, 120, 0.6, 0.3); tone('triangle', 300, 80, 0.7, 0.25, 0.12); }, // the pineapple is gone: two falling notes
};

function playEffect(name) {
  if (!active() || context.state !== 'running' || !EFFECTS[name]) return;
  try {
    EFFECTS[name]();
  } catch (error) {
    // A sound effect must never be able to stop the game.
  }
}

// =============================================================================
// What the rest of the game uses
// =============================================================================
export const audio = {
  // Called once at start-up with the "sound" section of content.js:
  //   { startsOn, files: { slow, transition, fast, win, lose, prank }, volume: { slow, …, effects }, transitionOverlap }
  // Is sound on? If the player has chosen before, on this device, their
  // choice. If not, whatever content.js says ("startsOn"; on, if it says
  // nothing). No sound system is started here: a page may not start one
  // before a tap. But if sound is on, the music files begin downloading now.
  init(settings = {}) {
    files = settings.files || {};
    volumes = settings.volume || {};
    if (typeof settings.transitionOverlap === 'number') clipOverlaps = Math.max(0, settings.transitionOverlap);
    let chosen = null;
    try {
      chosen = window.localStorage.getItem(REMEMBER_KEY);               // 'on', 'off', or nothing yet
    } catch (error) {
      // Storage refused (private browsing, for one): nobody has chosen.
    }
    wantOn = chosen === 'on' || (chosen !== 'off' && settings.startsOn !== false);
    if (wantOn) fetchInOrder();
  },

  // Is sound switched on? (For drawing the Sound buttons.)
  get on() {
    return wantOn;
  },

  // The Sound button. Call this from inside the tap itself.
  setOn(on) {
    wantOn = Boolean(on);
    remember();
    if (wantOn) {
      if (!wakeContext()) return;
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(1, context.currentTime, SWITCH_FADES_FOR / 3);
      note('sound on');
      catchUp();
      // Two notes, so the player hears at once that it worked. (Some phones
      // take a moment to wake the sound system: the notes wait for that.)
      if (context.state === 'running') playEffect('soundOn');
      else if (!held) context.resume().then(() => playEffect('soundOn')).catch(() => {});
    } else if (context) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, SWITCH_FADES_FOR / 3);
      window.setTimeout(() => { if (!wantOn) stopEverything(); }, SWITCH_FADES_FOR * 1000 + 60);
      note('sound off');
    }
  },

  // Call this from inside every tap that starts something (Start, Go, Play
  // Again, Continue). If sound is on, it makes sure the sound system is awake.
  // This is what starts it on a visit where sound was left on last time.
  wake() {
    if (!wantOn) return;
    const fresh = context === null;
    if (wakeContext() && fresh) catchUp();
  },

  // --- The ride's moments, in order ------------------------------------------------
  // The countdown has begun: the slow song, from the top.
  rideBegins() {
    phase = 'slow';
    winWanted = false;
    stopEverything();
    for (const part of ['win', 'lose', 'fast']) letGo(part);
    if (musicBus) {                      // (in case the last ride ended in the middle of a crash's dip)
      musicBus.gain.cancelScheduledValues(context.currentTime);
      musicBus.gain.setValueAtTime(1, context.currentTime);
    }
    if (!active()) return;
    startWhenReady('slow', () => phase === 'slow' && !playing.slow);
    ready('transition');                 // (small: have it waiting)
  },

  // The cart is on its way up the last climb: unpack the fast song now, while
  // there is nothing to dodge, so that it is ready the instant it is wanted.
  fastSoon() {
    if (active() && phase === 'slow') ready('fast');
  },

  // The camera is on the tomb: the transition clip, with the slow song fading
  // away under it. `untilFast` is how many seconds it will be until the fast
  // song begins. The clip is held back just long enough to finish as the fast
  // song begins, with only its dying echo (the last `clipOverlaps` seconds)
  // lapping over. So a clip shorter than the look starts a little after the
  // camera arrives, and there is never a silence between the two.
  lookBegins(untilFast = 0) {
    if (phase !== 'slow') return;
    phase = 'transition';
    if (!active()) return;
    ready('fast');
    const clip = unpacked.transition;
    if (!clip) return;                   // no clip (its file is missing): the slow song simply plays on until the fast one begins
    const wait = Math.max(0, untilFast - clip.duration + clipOverlaps);
    start('transition', wait);
    fadeAway('slow', SLOW_FADES_FOR, true, wait);
  },

  // The camera faces forward again and the cart speeds up: the fast song,
  // from the top.
  fastBegins() {
    if (phase !== 'slow' && phase !== 'transition') return;
    phase = 'fast';
    if (!active()) return;
    fadeAway('slow', 0.3, true);         // (only if it is still playing: there was no transition clip)
    if (playing.transition) {
      const clip = playing.transition, now = context.currentTime;
      const left = clip.from + clip.source.buffer.duration - now;       // seconds of the clip still to come
      // Still waiting for its moment (the cart got here much sooner than
      // expected)? Then it is not played at all. Down to its echo? Let that
      // ring out over the fast song, as planned. More than that still to come
      // (the cart got here a little sooner than expected)? Fade it quickly.
      if (clip.from > now) stop('transition');
      else if (left > clipOverlaps + 0.3) fadeAway('transition', 0.4);
    }
    startWhenReady('fast', () => phase === 'fast' && !playing.fast);
    ready('lose');                       // (small: have it waiting)
    if (winWanted) ready('win');
  },

  // The jar has just filled: there is a good chance the winning clip will be
  // needed. It is a long one, so it is unpacked once the slow song has been
  // let go (that is, on the fast finish), never alongside both songs.
  winLikely() {
    winWanted = true;
    if (active() && phase === 'fast') ready('win');
  },

  // An extreme ride is beginning: get the monkeys' call ready (a short clip),
  // in case the jar gets as far as the prank.
  prankSoon() {
    if (active()) ready('prank');
  },

  // Extreme mode's prank is happening: the monkeys' call, once, over the music.
  // (If its file is not on the site, nothing sounds and nothing breaks.)
  prank() {
    if (phase === 'idle' || phase === 'ended') return;
    startWhenReady('prank', () => phase !== 'idle' && phase !== 'ended' && !playing.prank);
  },

  // The pineapple has just been picked up: the chase for it is coming, so
  // get the Nitrogen Boost's rocket ready (a short clip).
  boostSoon() {
    if (active()) ready('boost');
  },

  // The Nitrogen Boost: fire has just come out of the cart's exhaust. The
  // rocket clip plays once, from its beginning, over the music, exactly as
  // the file is. (If the file is not on the site, a whoosh made here plays
  // in its place.)
  boost() {
    if (phase === 'idle' || phase === 'ended' || !active()) return;
    ready('boost').then((song) => {
      if (!active() || phase === 'idle' || phase === 'ended') return;
      if (song) start('boost');
      else playEffect('nitro');
    });
  },

  // The finish line: the song fades out, and the winning or the losing clip plays.
  rideEnds(won) {
    if (phase === 'idle' || phase === 'ended') return;
    phase = 'ended';
    if (!active()) return;
    fadeAway('prank', 0.2);
    fadeAway('boost', 0.2);
    fadeAway('fast', FAST_FADES_FOR, true);
    fadeAway('slow', FAST_FADES_FOR, true);
    fadeAway('transition', 0.2);
    const clip = won ? 'win' : 'lose';
    startWhenReady(clip, () => phase === 'ended' && !playing[clip]);
    // Most players press Play Again. Once the fast song has been let go, get
    // the slow song ready again, so that it starts with the countdown. (Not
    // after a win: the winning clip is a long one, and two long ones unpacked
    // at once is more memory than an older phone should be asked for.)
    if (!won) window.setTimeout(() => { if (phase === 'ended' && active()) ready('slow'); }, (FAST_FADES_FOR + 0.6) * 1000);
  },

  // THE OPERATOR'S MENU (admin.js: tools for the person running the booth).
  // The ride was stopped short of the finish line (Invalid attempt): silence.
  rideStops() {
    phase = 'idle';
    winWanted = false;
    stopEverything();
  },

  // …or the operator is looking at a win or lose screen as a test: that
  // screen's clip, as at a real finish, with everything else stopped. (The
  // two songs are let go first: a clip and both songs unpacked at once is
  // more memory than an older phone should be asked for.)
  endScreenTest(won) {
    phase = 'ended';
    stopEverything();
    for (const part of SONGS) letGo(part);
    if (!active()) return;
    const clip = won ? 'win' : 'lose';
    startWhenReady(clip, () => phase === 'ended' && !playing[clip]);
  },

  // The Paused screen, or the page has been hidden: everything freezes exactly
  // where it is, fades and all…
  pause() {
    held = true;
    if (context && context.state === 'running') context.suspend().catch(() => {});
  },

  // …and carries on from there.
  resume() {
    held = false;
    if (active() && context.state !== 'running') context.resume().catch(() => {});
  },

  // A sound effect: 'gold', 'salt', 'crash', 'book', 'bookFlies', 'jarFull', 'count', 'go',
  // or one of extreme mode's: 'splash', 'pineapple', 'alarm', 'tap', 'thrown', 'tooSlow',
  // 'unlock', 'smash', 'bite', 'lost'.
  effect(name) {
    playEffect(name);
  },

  // A sound effect that answers a tap on a screen ('boom' or 'fizzle', for the
  // Extreme banner). If sound is on, the tap may be the one that wakes the
  // phone's sound system; the effect then waits the moment that takes.
  effectOnTap(name) {
    if (!wantOn) return;
    const fresh = context === null;
    if (!wakeContext()) return;
    if (fresh) catchUp();
    if (context.state === 'running') playEffect(name);
    else if (!held) context.resume().then(() => playEffect(name)).catch(() => {});
  },

  // One line for the debug readout.
  describe() {
    if (unsupported) return 'sound: this browser has none';
    if (!wantOn) return 'sound off';
    if (!context) return 'sound on (will start with the next tap)';
    const sounding = PARTS.filter((part) => playing[part]);
    const gone = PARTS.filter((part) => missing[part]);
    return `sound on (${context.state})   music: ${phase}${sounding.length ? ', playing ' + sounding.join(' + ') : ''}` +
           `   unpacked: ${PARTS.filter((part) => unpacked[part]).join(' ') || 'none'}` +
           (gone.length ? `\nMISSING SOUND FILES: ${gone.map((part) => files[part]).join(', ')}` : '');
  },

  // For automated tests (and the curious): the whole state, and the diary.
  inspect() {
    return {
      on: wantOn, possible: !unsupported, held, system: context ? context.state : 'none', clock: context ? context.currentTime : 0,
      phase, playing: PARTS.filter((part) => playing[part]), unpacked: PARTS.filter((part) => unpacked[part]),
      unpacking: PARTS.filter((part) => unpacking[part]), downloaded: PARTS.filter((part) => downloads[part]),
      missing: PARTS.filter((part) => missing[part]), diary: happened.slice(),
      lengths: Object.fromEntries(PARTS.filter((part) => unpacked[part]).map((part) => [part, Number(unpacked[part].duration.toFixed(2))])),
    };
  },
};
