// =============================================================================
// score.js — the rules of the game
// =============================================================================
// Pure arithmetic: no graphics and no screen. main.js tells it what happened
// ("picked up gold", "hit an obstacle", "a zone just finished") and it keeps
// the numbers:
//
//   SCORE    every pickup is worth points, multiplied by the streak multiplier
//   STREAK   pickups in a row without hitting anything raise the multiplier
//   SCALE    gold goes on one side, salt on the other; finish a zone with the
//            scale well loaded and close to level, and earn a balance bonus
//   CLEAN    finish a zone without hitting anything and earn a clean-zone bonus
//
//   final score = pickup points + balance bonuses + clean-zone bonuses
//
// To retune the game, change the numbers in RULES. Nothing else needs to change.
// =============================================================================

export const RULES = {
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
  balanceBonus: 500,                    // the scale was balanced
  nearBonus: 250,                       // the scale was nearly balanced
  balanceBonusTimes: [1, 2, 1],         // zone by zone: the Salt and Gold Scale zone (the second) doubles it
  cleanBonus: 500,                      // nothing was hit in the zone

  // How level is "balanced"? The scale's tilt runs from 0 (perfectly level)
  // to 1 (everything on one side).
  balancedWithin: 0.12,
  nearWithin: 0.25,
  steadiness: 6,                        // stops the scale swinging wildly while little has been collected

  // An empty scale is perfectly level, but that should not win anything. The
  // scale must hold at least this share of all the gold and salt in the zone
  // (by weight) before it can earn a balance bonus.
  leastShare: 0.6,
};

export class Score {
  constructor() {
    this.reset();
  }

  // A brand new ride. `firstAvailable` says how much the first zone holds.
  reset(firstAvailable) {
    this.total = 0;                     // the score shown in the HUD
    this.streak = 0;                    // pickups since the last obstacle hit
    this.pickupPoints = 0;              // the three parts the total is made of…
    this.balancePoints = 0;
    this.cleanPoints = 0;
    this.collected = { gold: 0, salt: 0 };   // how many of each were picked up
    this.hits = 0;                      // obstacles hit in the whole ride
    this.zoneResults = [];              // what happened in each finished zone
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

  // Which way the scale leans, and how far: -1 (all salt) … 0 (level) … +1 (all gold).
  get tilt() {
    const gold = this.pan.gold, salt = this.pan.salt;
    return (gold - salt) / (gold + salt + RULES.steadiness);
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

  // 'light' (too little collected to count), 'balanced', 'near' or 'tipped'.
  get balance() {
    if (!this.loaded) return 'light';
    const lean = Math.abs(this.tilt);
    if (lean <= RULES.balancedWithin) return 'balanced';
    if (lean <= RULES.nearWithin) return 'near';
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
    return earned;
  }

  // The cart hit an obstacle: the streak starts again from nothing.
  hit() {
    this.streak = 0;
    this.hits += 1;
    this.zoneHits += 1;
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
