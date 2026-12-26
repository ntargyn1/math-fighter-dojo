// Classic fighting-game mechanics (Dec 21 2026, Nurlan: "take example
// from Street Fighter / Mortal Kombat / Tekken"), adapted to a
// math-answer kids game. Pure functions so they are unit-testable.
//
// SF: best-of-3 rounds, 99s round timer, SUPER meter (fills dealing
//     AND taking damage, carries between rounds), chip damage on
//     block, PERFECT round, FIRST HIT bonus, time-over decision.
// MK: FIGHT! / K.O. banners, combo counter, win quotes.
// Tekken: rage — under 25% HP a fighter glows red and hits harder,
//     the classic comeback mechanic.

import type { CharacterId } from "./spriteConfig";

export const ROUNDS_TO_WIN = 2; // best of 3
export const ROUND_TIME_SEC = 99;
export const METER_MAX = 100;
/** Round HP is scaled down from the old single-fight HP so a
 * best-of-3 match lasts about as long as one old battle. */
export const ROUND_PLAYER_HP = 320;
export const ROUND_NPC_HP = 380;
export const ROUND_TP_HP = 320;

export const clampMeter = (m: number) => Math.max(0, Math.min(METER_MAX, Math.round(m)));
export const meterFull = (m: number) => m >= METER_MAX;

/** Meter gain: dealing damage fills yours, taking damage fills yours
 * too (SF comeback), correct answers feed it, heavy feeds most so
 * light-spam is the slowest way to a SUPER. */
export function meterGainDealing(damage: number, punch: "light" | "medium" | "heavy"): number {
  return Math.round(damage * 0.35) + (punch === "heavy" ? 8 : punch === "medium" ? 4 : 0);
}
export const meterGainTaking = (damage: number) => Math.round(damage * 0.3);
export const METER_CORRECT_BONUS = 6; // per correct answer, streak feeds meter
export const METER_BLOCK_BONUS = 5; // defender meter on a blocked hit

/** Chip damage: a blocked hit still scratches (SF). Blocked light
 * (wrong light answer) chips the defender; a funny-blocked SUPER
 * chips more, so Kai/Rex supers are never a total loss. */
export const CHIP_LIGHT = 3;
export const CHIP_SUPER_BLOCKED = 25;

/** Combo counter (MK): consecutive correct hits. Damage scaling is
 * slight (+5% per combo step, capped) so combos feel rewarding
 * without one-shotting. */
export const comboMultiplier = (combo: number) =>
  1 + Math.min(0.25, Math.max(0, combo - 1) * 0.05);

/** Anti-spam (SF damage scaling): the same punch three correct times
 * in a row gets scaled down — mix light/medium/heavy. */
export const repeatMultiplier = (samePunchInRow: number) =>
  samePunchInRow >= 3 ? 0.7 : 1;

/** Tekken rage: below 25% HP, +20% damage and a red glow. */
export const RAGE_HP_FRACTION = 0.25;
export const RAGE_MULTIPLIER = 1.2;
export const isRage = (hp: number, maxHp: number) => hp > 0 && hp <= maxHp * RAGE_HP_FRACTION;

/** First damaging hit of the round (SF FIRST HIT bonus). */
export const FIRST_HIT_BONUS = 10;

/** Full damage pipeline for a landed hit. */
export function scaledDamage(base: number, opts: { combo?: number; samePunchInRow?: number; rage?: boolean; firstHit?: boolean }): number {
  const scaled = base * comboMultiplier(opts.combo ?? 1) * repeatMultiplier(opts.samePunchInRow ?? 1) * (opts.rage ? RAGE_MULTIPLIER : 1);
  return Math.round(scaled) + (opts.firstHit ? FIRST_HIT_BONUS : 0);
}

/** Time-over decision (SF): higher HP fraction wins the round. */
export function timeOverWinner(aHp: number, aMax: number, bHp: number, bMax: number): "a" | "b" | "draw" {
  const fa = aHp / aMax;
  const fb = bHp / bMax;
  if (Math.abs(fa - fb) < 0.001) return "draw";
  return fa > fb ? "a" : "b";
}

export const isPerfect = (winnerHp: number, winnerMax: number) => winnerHp >= winnerMax;

export const roundLabel = (round: number, winsA: number, winsB: number) =>
  winsA === 1 && winsB === 1 ? "FINAL ROUND" : `ROUND ${round}`;

/** MK-style win quotes, shown on the result screen. */
export const WIN_QUOTES: Record<CharacterId, string> = {
  alan: "Shark bite beats homework every time!",
  bayan: "My cat did the math. I just opened the bag.",
  mateo: "Booger power! Gross, but it works.",
  kash: "Hammer time is math time!",
  luca: "The Reaper also does division.",
  kai: "Dragons count treasure. And answers.",
  rex: "Tiny arms, huge brain!",
  zara: "Faster than lightning, smarter than a calculator!",
  yuki: "Ice cold answers. Every single one.",
  bolt: "Brain.exe: victory installed.",
  nolan: "Dart Pop! Crocs never miss.",
};

/** Power-up charge before heavy/super (Dec 26 2026, Nurlan, from the
 * ali.builds.things 3D-fight reel: charge -> hit-stop -> shockwave).
 * Snappy for a kids' game — not the reel's full 40 frames. Light and
 * medium get no charge (0). Pure timing, no balance effect. */
export const CHARGE_MS = { heavy: 400, super: 550 } as const;
export type ChargeTier = keyof typeof CHARGE_MS;
export const chargeMsFor = (tier: ChargeTier | null | undefined): number =>
  tier ? CHARGE_MS[tier] : 0;
