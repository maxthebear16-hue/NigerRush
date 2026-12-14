// =============================================================================
// score.js — the rules of the game
// File version: 15  (Do not change this line. index.html reads it, to tell you
//                    if an older copy of this file has been left on the site.)
// =============================================================================
// Pure arithmetic: no graphics and no screen. main.js tells it what happened
// ("picked up gold", "hit an obstacle", "a zone just finished") and it keeps
// the numbers:
//
//   SCORE    every pickup is worth points, multiplied by the streak multiplier
//   STREAK   pickups in a row without hitting anything raise the multiplier
//   SCALE    gold goes on one side, salt on the other. The scale is LEVEL while
//            the two sides weigh nearly the same
//   JAR      the candy jar: every pickup that lands while the scale is level
//            puts a candy in it; a crash spills some. A full jar at the finish
//            line wins (real candy, at the booth)
//   BONUSES  finish a zone with the scale well loaded and level for a balance
//            bonus, and without hitting anything for a clean-zone bonus
//
//   final score = pickup points + balance bonuses + clean-zone bonuses
//   win         = the jar holds at least RULES.jarToWin at the finish line
//   EXTREME     a challenge the player may switch on before a ride: the jar
//               must hold RULES.extreme.jarToWin, and a win earns the bigger
//               prize (the words are in content.js). The ride is harder
//               (see items.js and books.js: a flying book that the cart runs
//               into knocks RULES.bookSpill candies out of the jar), and
//               monkeys are waiting: when the jar reaches
//               RULES.extreme.monkeysAt they swing in. A player who carries
//               the pineapple (from the hidden side track: detour.js) can
//               throw it to them by tapping RULES.extreme.throwTaps times
//               in RULES.extreme.throwSeconds seconds, and then rides on
//               as before. Otherwise the monkeys carry off all the salt
//               that is left and a pile of gold lands on the scale: nothing
//               more goes into the jar (main.js, monkeys.js).
//               The monkeys also try for the pineapple itself, once, on the
//               way from the pineapple to the big lift hill: the player
//               saves it by tapping RULES.extreme.saveTaps times in
//               RULES.extreme.saveSeconds seconds, which unlocks the
//               Nitrogen Boost (the cart then travels RULES.extreme.boost
//               times as fast, as far as the lift hill). If not, the
//               monkeys take the pineapple.
//
// To retune the game, change the numbers in RULES. Nothing else needs to change:
// the words on screen that mention these numbers read them from here.
//
// At the bottom of the file is the TALLY: the jar count of every finished ride,
// remembered on this device, to help choose the number that wins.
// =============================================================================

export const RULES = {
  // --- THE CANDY RULE: the three numbers that decide who wins -----------------
  // (A prize rule for the booth. None of this is history.)
  levelWithin: 8,                       // the scale is LEVEL while the gold's weight and the salt's weight are within this of each other (exactly 8 apart still counts)
  jarSpill: 30,                         // a crash spills this many candies out of the jar (it never goes below 0)
  bookSpill: 10,                        // …and a flying book (extreme mode only: see books.js) knocks out this many
  jarToWin: 200,                        // to win, the jar must hold at least this many at the finish line

  // EXTREME MODE: the challenge on the start screen's explosive banner. A
  // player who switches it on needs a fuller jar, on a harder ride, and a
  // win earns the bigger prize: "big candy", where an ordinary win earns
  // "small candy" (the words are in content.js). All or nothing: in extreme
  // mode a jar that would have won the ordinary way wins nothing.
  extreme: {
    jarToWin: 220,                      // in extreme mode the jar must hold at least this many at the finish line
    // THE MONKEYS (a joke, like the candy: not history).
    monkeysAt: 215,                     // they come when the jar holds this many (keep it below jarToWin)
    throwTaps: 50,                      // throwing them the pineapple takes this many taps…
    throwSeconds: 5,                    // …within this many seconds (50 in 5: ten a second, every finger and key counting)
    monkeyGold: 60,                     // if they are not stopped: how heavy the pile of gold on the scale is (one piece of gold weighs 1; the scale is level within 8)
    // THE CHASE FOR THE PINEAPPLE, somewhere between the pineapple and the big lift hill (a joke too: not history).
    saveTaps: 60,                       // saving the pineapple from the monkeys takes this many taps…
    saveSeconds: 5,                     // …within this many seconds (60 in 5: twelve a second, which takes two fingers or more)
    boost: 3,                           // the Nitrogen Boost that this unlocks: the cart travels this many times as fast, until the lift hill slows it down again
    // Nobody can dodge obstacles or pick their gold at three times the speed.
    // So, while the boost lasts:
    boostSmashes: true,                 // the cart goes straight through obstacles: nothing spills (false: they count as always)
    boostMagnet: true,                  // gold and salt fly to the cart from every lane, but only the pieces that leave the scale level, so each one is a candy and the scale is never tipped by the boost (false: the cart collects only what it runs into, as always)
  },

  // What a pickup is worth, before the multiplier.
  points: { gold: 10, salt: 50 },

  // What a pickup weighs on the scale. Salt is rarer, so one slab of salt
  // weighs as much as five pieces of gold. (A game rule, not a historical one.)
  weight: { gold: 1, salt: 5 },

  // Streak: every 8 pickups in a row raises the multiplier by one, up to x5.
  // Skipping a pickup does NOT break the streak; only hitting an obstacle does.
  pickupsPerStep: 8,
  topMultiplier: 5,

  // Bonuses, awarded as each zone ends.
  balanceBonus: 500,                    // the scale was level (the same meaning of level as above)
  nearBonus: 250,                       // the scale was nearly level: the two sides within twice levelWithin
  balanceBonusTimes: [1, 2, 1],         // zone by zone: the Salt and Gold Scale zone (the second) doubles it
  cleanBonus: 500,                      // nothing was hit in the zone

  // An empty scale is perfectly level, but that should not win a balance
  // bonus. The scale must hold at least this share of all the gold and salt in
  // the zone (by weight) before it can earn one. (The candy jar does not care
  // about this: a pickup on a level scale is a candy, however little is on it.)
  leastShare: 0.6,

  // The tip on the end screen for a player who did not win. A reason is named
  // (too much gold, too much salt, crashes) only if it cost at least this share
  // of the candies the player was short by; otherwise the tip is simply to
  // collect more.
  tipNeedsShare: 0.25,
};

export class Score {
  constructor() {
    this.extreme = false;               // is this ride in extreme mode? (main.js sets it as each ride begins, never during one)
    this.reset();
  }

  // A brand new ride. `firstAvailable` says how much the first zone holds.
  // `extreme` says whether the player chose extreme mode for it.
  reset(firstAvailable, extreme = false) {
    this.extreme = extreme === true;
    this.total = 0;                     // the score shown in the HUD
    this.streak = 0;                    // pickups since the last obstacle hit
    this.pickupPoints = 0;              // the three parts the total is made of…
    this.balancePoints = 0;
    this.cleanPoints = 0;
    this.collected = { gold: 0, salt: 0 };   // how many of each were picked up
    this.hits = 0;                      // obstacles hit in the whole ride
    this.bookHits = 0;                  // flying books run into in the whole ride (extreme mode only)
    // Extreme mode's monkeys (main.js runs the scene; this keeps the facts):
    //   'none'    they have not come (yet)
    //   'coming'  the jar has just reached RULES.extreme.monkeysAt: they are on their way
    //   'fed'     the pineapple was thrown in time: they left, and the ride goes on as before
    //   'robbed'  they took the salt and left a pile of gold on the scale: nothing more goes into the jar
    this.monkeys = 'none';
    this.prankGold = 0;                 // the weight of that pile of gold (0 unless 'robbed')
    this.pineapple = false;             // is the player carrying the pineapple?
    this.hadPineapple = false;          // …and were they, when the monkeys came? (for the tip on the end screen)
    this.lostPineapple = false;         // did the monkeys take it from the cart, in their chase for it? (for the tip too)
    this.zoneResults = [];              // what happened in each finished zone

    // The candy jar. It is not emptied between zones: it runs the whole ride.
    this.jar = 0;                       // candies in the jar right now
    this.jarBest = 0;                   // the most it has held this ride
    // Why candies were NOT earned, for the tip on the end screen:
    //   gold  : pickups that did not count because the gold side was too heavy
    //   salt  : pickups that did not count because the salt side was too heavy
    //   crash : candies spilled by crashes
    this.lost = { gold: 0, salt: 0, crash: 0 };
    this.beginZone(firstAvailable);
  }

  // Every zone starts with an empty scale and a clean record. `available`
  // says how much the zone holds: { gold: how many, salt: how many }.
  beginZone(available = { gold: 0, salt: 0 }) {
    this.pan = { gold: 0, salt: 0 };    // weight on each side of the scale
    this.zoneHits = 0;
    this.zoneWeight = available.gold * RULES.weight.gold + available.salt * RULES.weight.salt;
  }

  // x1, x2 … x5
  get multiplier() {
    return Math.min(RULES.topMultiplier, 1 + Math.floor(this.streak / RULES.pickupsPerStep));
  }

  // How far along the way to the next multiplier, from 0 to 1 (for the HUD's little bar).
  get stepProgress() {
    if (this.multiplier >= RULES.topMultiplier) return 1;
    return (this.streak % RULES.pickupsPerStep) / RULES.pickupsPerStep;
  }

  // How much heavier the gold side is than the salt side (negative: salt is heavier).
  // (Once extreme mode's monkeys have taken the salt, their pile of gold is on
  // the gold side too, and it stays there from zone to zone.)
  get difference() {
    return this.pan.gold + this.prankGold - this.pan.salt;
  }

  // THE one meaning of "level": the two sides within RULES.levelWithin of each other.
  get level() {
    return Math.abs(this.difference) <= RULES.levelWithin;
  }

  // Which side is too heavy: 'gold', 'salt', or null while the scale is level.
  get heavy() {
    if (this.level) return null;
    return this.difference > 0 ? 'gold' : 'salt';
  }

  // For drawing the scale: which way the beam leans, and how far.
  // -1 (salt side right down) … 0 (dead level) … +1 (gold side right down).
  // While the scale is level the beam only stirs (it reaches 0.3 at the very
  // edge of level). The moment the scale stops being level the beam drops to
  // 0.6, so level and tipped can be told apart at a glance, and it goes on
  // down to 1 as the heavy side gets heavier.
  get tilt() {
    const difference = this.difference, apart = Math.abs(difference), within = RULES.levelWithin;
    if (apart <= within) return 0.3 * difference / within;
    return Math.sign(difference) * (0.6 + 0.4 * Math.min(1, (apart - within) / (within * 2)));
  }

  // The number that wins THIS ride: more in extreme mode.
  get target() {
    return this.extreme ? RULES.extreme.jarToWin : RULES.jarToWin;
  }

  // Has the jar reached the number that wins? (At the finish line, this is "won".)
  get jarFull() {
    return this.jar >= this.target;
  }

  // Have extreme mode's monkeys taken the salt? (From then on the scale is
  // tipped with gold for good.)
  get pranked() {
    return this.monkeys === 'robbed';
  }

  // The player picked up the pineapple.
  takePineapple() {
    this.pineapple = true;
  }

  // The chase for the pineapple was lost: the monkeys took the pineapple
  // from the back of the cart.
  losePineapple() {
    this.pineapple = false;
    this.lostPineapple = true;
  }

  // The monkeys were not stopped: they take the salt (main.js) and leave a
  // pile of gold on the scale.
  monkeysRob() {
    this.hadPineapple = this.pineapple;
    this.monkeys = 'robbed';
    this.prankGold = RULES.extreme.monkeyGold;
  }

  // The pineapple was thrown in time: the monkeys go after it, and it is gone.
  monkeysFed() {
    this.monkeys = 'fed';
    this.pineapple = false;
  }

  // For a player who did not win: what cost them the most candy? Returns
  // 'gold' (too much gold tipped the scale), 'salt' (too much salt did),
  // 'crash' (crashes spilled it) or 'more' (none of those: they simply needed
  // to collect more). After an extreme ride there are four more:
  // 'noPineapple' (the monkeys took the salt, and the player had no pineapple
  // to throw), 'lostPineapple' (the same, because the monkeys had already
  // taken the pineapple in their chase for it), 'tooSlow' (they had
  // one, but did not throw it in time), and 'extreme' (the jar would have
  // won an ordinary ride: so close, but extreme mode is all or nothing).
  get tip() {
    if (this.extreme && this.monkeys === 'robbed') return this.hadPineapple ? 'tooSlow' : (this.lostPineapple ? 'lostPineapple' : 'noPineapple');
    if (this.extreme && this.jar >= RULES.jarToWin) return 'extreme';
    const short = this.target - this.jar;                   // how many candies short of winning
    let worst = 'more', most = 0;
    for (const reason of ['gold', 'salt', 'crash']) {
      if (this.lost[reason] > most) {
        most = this.lost[reason];
        worst = reason;
      }
    }
    return most >= short * RULES.tipNeedsShare ? worst : 'more';
  }

  // How far along the scale is to holding enough to count, from 0 to 1 (for
  // the little bar under the HUD's scale).
  get load() {
    const needed = RULES.leastShare * this.zoneWeight;
    if (needed <= 0) return 1;
    return Math.min(1, (this.pan.gold + this.pan.salt) / needed);
  }

  // Has enough been collected in this zone for the scale to count?
  get loaded() {
    return this.load >= 1;
  }

  // What the scale would earn if the zone ended now:
  // 'light' (too little collected to count), 'balanced' (level), 'near'
  // (nearly level: within twice levelWithin) or 'tipped'.
  get balance() {
    if (!this.loaded) return 'light';
    if (this.level) return 'balanced';
    if (Math.abs(this.difference) <= RULES.levelWithin * 2) return 'near';
    return 'tipped';
  }

  // The cart picked something up. `kind` is 'gold' or 'salt'.
  // Returns the points it earned.
  collect(kind) {
    const earned = RULES.points[kind] * this.multiplier;
    this.streak += 1;
    this.total += earned;
    this.pickupPoints += earned;
    this.collected[kind] += 1;
    this.pan[kind] += RULES.weight[kind];

    // The candy rule. The pickup has landed on the scale; if the scale is level
    // NOW, it puts a candy in the jar. If not, note which side was too heavy.
    if (this.level) {
      this.jar += 1;
      this.jarBest = Math.max(this.jarBest, this.jar);
      // Extreme mode's monkeys: the jar has just reached the number at which
      // they come. (main.js sees 'coming' and runs the scene; how it ends is
      // told back through monkeysFed or monkeysRob.)
      if (this.extreme && this.monkeys === 'none' && this.jar >= RULES.extreme.monkeysAt) this.monkeys = 'coming';
    } else {
      this.lost[this.heavy] += 1;
    }
    return earned;
  }

  // The cart hit an obstacle: the streak starts again from nothing, and some
  // candy spills out of the jar. Returns how many candies were spilled.
  hit() {
    this.streak = 0;
    this.hits += 1;
    this.zoneHits += 1;
    const spilled = Math.min(this.jar, RULES.jarSpill);
    this.jar -= spilled;
    this.lost.crash += spilled;
    return spilled;
  }

  // The cart ran into a book that flew off a shelf (extreme mode only: see
  // books.js). A small crash: the streak starts again and a few candies spill.
  // It is counted on its own, not as an obstacle, but the zone is no longer a
  // clean one. Returns how many candies spilled.
  hitBook() {
    this.streak = 0;
    this.bookHits += 1;
    this.zoneHits += 1;
    const spilled = Math.min(this.jar, RULES.bookSpill);
    this.jar -= spilled;
    this.lost.crash += spilled;
    return spilled;
  }

  // THE OPERATOR'S MENU (admin.js: tools for the person running the booth,
  // behind a code; a ride on which one is used is marked TEST and is left out
  // of the tally below). Two of its tools change what is kept here.
  //
  // "Candy count": put this many candies in the jar. The rule about extreme
  // mode's monkeys still holds: a jar that now holds enough brings them.
  setJar(count) {
    this.jar = Math.max(0, Math.round(count));
    this.jarBest = Math.max(this.jarBest, this.jar);
    if (this.extreme && this.monkeys === 'none' && this.jar >= RULES.extreme.monkeysAt) this.monkeys = 'coming';
  }

  // "Teleport" or "Jetpack": the cart has been put down in another zone. The
  // scale is emptied for that zone, as it is whenever a zone begins, and what
  // was noted about that zone and any after it is forgotten (the cart is
  // about to ride them, for the first time or again).
  jumpToZone(zoneIndex, available) {
    this.zoneResults = this.zoneResults.filter((result) => result.zone < zoneIndex);
    this.beginZone(available);
  }

  // A zone just ended: hand out its bonuses, then empty the scale for the next
  // zone (`nextAvailable` says how much that one holds).
  // Returns what was earned, so the screen can announce it.
  finishZone(zoneIndex, nextAvailable) {
    const balance = this.balance;
    const times = RULES.balanceBonusTimes[zoneIndex] || 1;
    let balanceBonus = 0;
    if (balance === 'balanced') balanceBonus = RULES.balanceBonus * times;
    if (balance === 'near') balanceBonus = RULES.nearBonus * times;
    const cleanBonus = this.zoneHits === 0 ? RULES.cleanBonus : 0;

    this.total += balanceBonus + cleanBonus;
    this.balancePoints += balanceBonus;
    this.cleanPoints += cleanBonus;

    const result = { zone: zoneIndex, balance, balanceBonus, cleanBonus, hits: this.zoneHits };
    this.zoneResults.push(result);
    this.beginZone(nextAvailable);
    return result;
  }
}

// =============================================================================
// THE TALLY: every finished ride's jar count, remembered on this device
// =============================================================================
// A tuning aid for the booth, not part of the game. Let ten or more people play
// on one device, then read the tally in the debug readout (?debug=1): how many
// rides, how many of them won, and the jar count that the top fifth of rides
// reached. If only about 1 player in 5 should win, that last number is what
// RULES.jarToWin should be. (Extreme rides are counted apart, in a tally of
// their own: that ride is harder, so its jars say nothing about this number.
// For them the readout shows how many rides, how many won, the best jar,
// and how many jars reached the number at which the monkeys come.)
//
// The counts are kept in the browser's own storage ("localStorage"), so they
// survive closing the page. Some browsers refuse storage (private browsing, for
// one). Every use of it is therefore wrapped in try/catch: if storage is
// refused the game plays exactly as usual, and the tally simply lasts only
// until the page is closed.
const TALLY_KEY = 'songhai-ride-candy-jars';                   // ordinary rides
const EXTREME_TALLY_KEY = 'songhai-ride-candy-jars-extreme';   // extreme rides
const TALLY_KEEPS = 500;                // remember at most this many rides of each kind (the newest)

let jars = null;                        // the lists of jar counts; read from storage the first time they are needed
let extremeJars = null;

function readList(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key));
    if (Array.isArray(saved)) return saved.filter((count) => Number.isFinite(count) && count >= 0).slice(-TALLY_KEEPS);
  } catch (error) {
    // No storage, or something unreadable in it: start an empty tally.
  }
  return [];
}

function readTally() {
  if (jars !== null) return;
  jars = readList(TALLY_KEY);
  extremeJars = readList(EXTREME_TALLY_KEY);
}

function saveTally() {
  try {
    window.localStorage.setItem(TALLY_KEY, JSON.stringify(jars));
    window.localStorage.setItem(EXTREME_TALLY_KEY, JSON.stringify(extremeJars));
  } catch (error) {
    // Storage refused or full. The tally still works until the page is closed.
  }
}

export const tally = {
  // A ride just finished with this many candies in the jar. `extreme` says
  // whether it was an extreme ride (those are kept in a list of their own).
  add(jar, extreme = false) {
    readTally();
    if (extreme) {
      extremeJars.push(jar);
      if (extremeJars.length > TALLY_KEEPS) extremeJars = extremeJars.slice(-TALLY_KEEPS);
    } else {
      jars.push(jar);
      if (jars.length > TALLY_KEEPS) jars = jars.slice(-TALLY_KEEPS);
    }
    saveTally();
  },

  // Forget every ride (the Clear button in the debug readout).
  clear() {
    jars = [];
    extremeJars = [];
    try {
      window.localStorage.removeItem(TALLY_KEY);
      window.localStorage.removeItem(EXTREME_TALLY_KEY);
    } catch (error) {
      // Nothing was stored, so there is nothing to remove.
    }
  },

  // What the debug readout shows. For ordinary rides:
  //   rides    : how many have finished on this device
  //   wins     : how many of them would win with today's RULES.jarToWin
  //   topFifth : the jar count that the best fifth of those rides reached
  //              (with 10 rides: the second-best ride's jar). null before any ride.
  // And for extreme rides:
  //   extremeRides : how many have finished on this device
  //   extremeBest  : the fullest jar among them. null before any extreme ride.
  //   extremeWins  : how many of them would win with today's RULES.extreme.jarToWin
  //   extremeAtMonkeys : how many of them ended with at least
  //                  RULES.extreme.monkeysAt in the jar: the monkeys came
  summary() {
    readTally();
    const counts = jars.slice().sort((a, b) => b - a);                 // best first
    const rides = counts.length;
    return {
      rides,
      wins: counts.filter((count) => count >= RULES.jarToWin).length,
      topFifth: rides > 0 ? counts[Math.ceil(rides / 5) - 1] : null,
      extremeRides: extremeJars.length,
      extremeBest: extremeJars.length > 0 ? Math.max(...extremeJars) : null,
      extremeWins: extremeJars.filter((count) => count >= RULES.extreme.jarToWin).length,
      extremeAtMonkeys: extremeJars.filter((count) => count >= RULES.extreme.monkeysAt).length,
    };
  },
};
