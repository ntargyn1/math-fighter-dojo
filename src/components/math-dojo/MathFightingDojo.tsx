import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { sfx, isMuted, setMuted } from "./sound";
import { ParticleBurst, DustPuff, GroundShadow, ChargeAura, Shockwave, buzz, type ParticleKind } from "./juice";
import { getBelt, loadWins, saveWins, BELTS } from "./belts";
import { TrainingScreen } from "./Training";
import { SchoolTestScreen } from "./SchoolTest";
import { Fighter, IdleSprite, SpriteStrip, DASH_MS, LUNGE_MS, preloadAllStrips, type FighterState, type AttackMove } from "./Fighter";
import { CHARACTERS, MONSTER_BOOGER, type CharacterId } from "./spriteConfig";
import { BOSSES, defeatBoss, loadUnlocked, pickBossAttack, type BossAttackKind, type BossDef } from "./campaign";
import { ARENAS, ArenaBackground, ArenaThumb, arenaForBoss, arenaName, type ArenaId } from "./arenas";
import { ROUNDS_TO_WIN, ROUND_TIME_SEC, ROUND_PLAYER_HP, ROUND_NPC_HP, ROUND_TP_HP, clampMeter, meterFull, meterGainDealing, meterGainTaking, METER_CORRECT_BONUS, METER_BLOCK_BONUS, CHIP_LIGHT, CHIP_SUPER_BLOCKED, isRage, scaledDamage, timeOverWinner, isPerfect, roundLabel, WIN_QUOTES, chargeMsFor, type ChargeTier} from "./mechanics";
import { generateFlagQuestion, flagSrc } from "./flags";
import { GRADES, GRADE_TOPICS, DEFAULT_GRADE, isGrade, gradeProfile, generateGradeQuestion, scaledCounter, scaledNpcMeterGain, type Grade, type GradeProfile } from "./grades";

export type Subject = "math" | "flags";
/** Android/Play build hides Online (VITE_ENABLE_ONLINE=0); web keeps it. */
export const ONLINE_ENABLED = import.meta.env?.VITE_ENABLE_ONLINE !== "0";
type Screen =
  | "home"
  | "prebattle"
  | "battle"
  | "training"
  | "victory"
  | "defeat"
  | "two-player"
  | "two-player-result"
  | "campaign"
  | "campaign-battle"
  | "school-test"
  | "settings";
export type Operator = "+" | "-" | "×" | "÷";
type PlayerId = "player1" | "player2";
type Side = "top" | "bottom";
type Pose = "idle" | "hit" | "attack" | "block";

export interface Question {
  a: number;
  b: number;
  operator: Operator;
  correctAnswer: number;
  level: number;
  /** Free-text prompt (campaign bosses). When set, shown instead of "a op b = ?". */
  prompt?: string;
  /** Flags mode: ISO code of the shown flag + text answers. */
  flagIso?: string;
  optionsText?: string[];
  correctText?: string;
}
export type AnswerOption = number | string;
export const isCorrectAnswer = (q: Question, v: AnswerOption) =>
  q.correctText != null ? v === q.correctText : v === q.correctAnswer;
/** One battle question for the chosen subject. Flags: light=famous,
 * heavy=rare, capital=true is the SUPER-block question. */
export function makeSubjectQuestion(subject: Subject, grade: Grade, shift = 0, capital = false): Question {
  if (subject === "flags") {
    const f = generateFlagQuestion(grade, shift, capital);
    return { a: 0, b: 0, operator: "+", correctAnswer: 0, level: grade, prompt: f.prompt, flagIso: f.flagIso, optionsText: f.optionsText, correctText: f.correctText };
  }
  return generateGradeQuestion(grade, capital ? 1 : shift);
}

const QUESTION_TIME = 13;
// Balance pass Dec 20 2026 (7-step audit, approved by Nurlan): single
// battle was 4–11 min at kid pace and SUPER dealt ~80% of cycle damage.
// NPC 1500→600 HP, strikes 10/20/35→15/30/50, SUPER 150→100, question
// timer floor 5s→8s. Target: ~12–15 correct answers, 2–2.5 min battle.
export const questionTime = (level: number) => Math.max(8, 14 - clampLevel(level));
const FAST_ANSWER_THRESHOLD = 2; // seconds
const FAST_MULTIPLIER = 1.5;
export const ULTIMATE_DAMAGE = 100;
export const START_NPC_HEALTH = 600;
const START_PLAYER_HEALTH = 500;

export type PunchKind = "light" | "medium" | "heavy";
export const PUNCHES: Record<
  PunchKind,
  { label: string; emoji: string; levelShift: number; damage: number; counter: number; risk: string }
> = {
  light: { label: "Light Jab", emoji: "👊", levelShift: -2, damage: 15, counter: 0, risk: "Easy • No risk" },
  medium: { label: "Medium Kick", emoji: "🦶", levelShift: 0, damage: 30, counter: 10, risk: "Normal • Miss = -10 you" },
  heavy: { label: "Booger Attack", emoji: "🤢", levelShift: 2, damage: 50, counter: 25, risk: "Hard • Miss = -25 you" },
};

/** Heavy is per-fighter: Alan's and Mateo's monster booger, Bayan's cat
 * scratch, Kash's Roblox sledgehammer, Luca's Grim Reaper scythe. */
const heavyFor = (c: CharacterId) =>
  c === "alan"
    ? { label: "Barber Clipper", emoji: "💈" }
    : c === "bayan"
    ? { label: "Cat Scratch", emoji: "🐱" }
    : c === "kash"
      ? { label: "Toy Hammer", emoji: "🔨" }
      : c === "luca"
        ? { label: "Grim Reaper", emoji: "💀" }
        : c === "kai"
          ? { label: "Dragon Claws", emoji: "🔥" }
          : c === "rex"
            ? { label: "Tail Swipe", emoji: "🦖" }
            : c === "zara"
              ? { label: "Thunder Bolt", emoji: "⚡" }
              : c === "yuki"
                ? { label: "Santa Sleigh", emoji: "🎅" }
                : c === "bolt"
                  ? { label: "Call Drone", emoji: "🛸" }
                  : c === "nolan"
                    ? { label: "Crocs Stomp", emoji: "👟" }
          : { label: "Booger Attack", emoji: "🤢" };

/** Light jab is per-fighter too: Alan's jab is the Shark Bite (his own
 * hand-drawn sheet); everyone else keeps the plain Light Jab. */
const lightFor = (c: CharacterId) =>
  c === "alan"
    ? { label: "Shark Bite", emoji: "🦈" }
    : c === "kai"
      ? { label: "Dragon Breath", emoji: "🐉" }
      : c === "rex"
        ? { label: "Claw Slash", emoji: "🦖" }
        : c === "zara"
          ? { label: "Spark Punch", emoji: "⚡" }
          : c === "yuki"
            ? { label: "Ice Kiss", emoji: "💋" }
            : c === "bolt"
              ? { label: "Rocket Punch", emoji: "🚀" }
              : c === "nolan"
                ? { label: "Dart Pop", emoji: "🎯" }
        : { label: "Light Jab", emoji: "👊" };

/** Medium is per-fighter too (Dec 15 2026, Nurlan: no plain strikes —
 * every roster fighter has their OWN light/medium/heavy/super). */
const mediumFor = (c: CharacterId) =>
  c === "kai"
    ? { label: "Dragon Cyclone", emoji: "🌀" }
    : c === "rex"
      ? { label: "Dino Stomp", emoji: "🦶" }
      : c === "zara"
        ? { label: "Lightning Kick", emoji: "⚡" }
        : c === "yuki"
          ? { label: "Snow Tornado", emoji: "🌀" }
          : c === "bolt"
            ? { label: "Jet Kick", emoji: "🔥" }
            : c === "nolan"
              ? { label: "Dart Burst", emoji: "🔫" }
      : { label: PUNCHES.medium.label, emoji: PUNCHES.medium.emoji };

/** Which visible hit mark a fighter's heavy leaves on the defender. */
const effectFor = (c: CharacterId, punch?: PunchKind) =>
  c === "alan" ? "clipper" : c === "bayan" ? "scratch" : c === "kash" ? "hammer" : c === "luca" ? "scythe" : c === "kai" ? "fire" : c === "rex" ? (punch === "medium" ? "spikes" : "tail") : c === "zara" ? "zap" : c === "yuki" ? (punch === "light" ? "freeze" : punch === "heavy" ? "sleigh" : "zap") : c === "bolt" ? (punch === "heavy" ? "drone" : "zap") : c === "nolan" ? "zap" : "slime";

/** SUPER unlock (Dec 15 2026, Nurlan's direction): transforming-kid
 * fighters get a full-transformation ultimate animation, unlocked at
 * Green belt (10 wins). Before that, ULTIMATE keeps the heavy
 * animation with ultimate damage, exactly as before. */
const SUPER_UNLOCK_WINS = 0; // Dec 20 2026: Nurlan opened supers for everyone for now (was Green belt / 10 wins)
/** FUNNY BLOCKS ON SUPERS (Dec 15 2026, Nurlan's idea): when a SUPER
 * is unleashed, the attacker winds up and freezes while a block
 * problem is solved — defender solves it (two-player) / attacker
 * solves it to land the super (single-player) — and a correct block
 * answer stops the super with a comedy prop: fire extinguisher vs
 * Kai's dragon flame (defender laughs, Kai is furious), giant steak
 * vs Rex's T-rex (it eats the steak instead). Block is per ELEMENT,
 * not per character pair, so new fighters inherit it. */
const superBlockFor = (c: CharacterId) =>
  c === "kai"
    ? { prop: "extinguisher", emoji: "🧯", label: "🧯 BLOCKED! The fire is out! Kai is furious! 😡" }
    : c === "rex"
      ? { prop: "steak", emoji: "🥩", label: "🥩 BLOCKED! The T-rex eats the steak instead! 😋" }
      : c === "zara"
        ? { prop: "boots", emoji: "🥾", label: "🥾 BLOCKED! Rubber boots! The lightning bounces off! 😂" }
        : c === "yuki"
          ? { prop: "dryer", emoji: "💨", label: "💨 BLOCKED! Hair dryer melts the snow! 😂" }
          : c === "bolt"
            ? { prop: "magnet", emoji: "🧲", label: "🧲 BLOCKED! The magnet steals the tank shell! 😂" }
            : null;
const SUPER_BLOCK_SECONDS = 12;

const ultimateMoveFor = (c: CharacterId, wins: number): AttackMove =>
  CHARACTERS[c].super && wins >= SUPER_UNLOCK_WINS ? "super" : "booger";

/** The label + emoji shown for a punch kind, per character (Alan's light
 * is the Shark Bite, his heavy the Booger Attack; medium is the same for
 * everyone). Used for the question header. */
const punchDisplay = (punch: PunchKind, c: CharacterId) =>
  punch === "heavy" ? heavyFor(c) : punch === "light" ? lightFor(c) : mediumFor(c);

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clampLevel = (l: number) => Math.max(1, Math.min(40, l));


/** Single-battle opponent choice (Dec 21 2026, Nurlan: could pick own
 * fighter but not the opponent). "random" resolves per battle to anyone
 * except the player's own fighter. */
export type OpponentChoice = CharacterId | "random";
export const ALL_FIGHTERS: CharacterId[] = ["alan", "bayan", "mateo", "kash", "luca", "kai", "rex", "zara", "yuki", "bolt", "nolan"];
export function resolveOpponent(choice: OpponentChoice, player: CharacterId, rand: () => number = Math.random): CharacterId {
  if (choice !== "random") return choice;
  const pool = ALL_FIGHTERS.filter((c) => c !== player);
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}
export const isOpponentChoice = (v: string | null): v is OpponentChoice =>
  v === "random" || (v !== null && (ALL_FIGHTERS as string[]).includes(v));

export function levelDescription(rawLevel: number): string {
  const l = clampLevel(rawLevel);
  if (l <= 3) return `Level ${l}: + and - 0–10`;
  if (l <= 5) return `Level ${l}: + and - 0–20`;
  if (l <= 10) return `Level ${l}: x2–x6 + division`;
  if (l <= 15) return `Level ${l}: x2–x10 + division`;
  if (l <= 20) return `Level ${l}: x2–x12 + division`;
  if (l <= 25) return `Level ${l}: x2–x15 + division`;
  if (l <= 30) return `Level ${l}: x12–x20 + division`;
  if (l <= 35) return `Level ${l}: 2-digit x 1-digit + division`;
  return `Level ${l}: 2-digit x 2-digit + division`;
}

export function generateQuestion(rawLevel: number): Question {
  const level = clampLevel(rawLevel);
  if (level <= 5) {
    const max = level <= 3 ? 10 : 20;
    if (Math.random() < 0.5) {
      const a = randInt(0, max);
      const b = randInt(0, max - a);
      return { a, b, operator: "+", correctAnswer: a + b, level };
    }
    const a = randInt(1, max);
    const b = randInt(0, a);
    return { a, b, operator: "-", correctAnswer: a - b, level };
  }
  // Factor ranges per band. Levels 1–30 keep their classic single ranges;
  // 31–35 mix two-digit × one-digit, 36–40 two-digit × two-digit.
  let loX = 2, hiX = 6, loY = 2, hiY = 6;
  if (level <= 10) { hiX = hiY = 6; }
  else if (level <= 15) { hiX = hiY = 10; }
  else if (level <= 20) { hiX = hiY = 12; }
  else if (level <= 25) { hiX = hiY = 15; }
  else if (level <= 30) { loX = loY = 12; hiX = hiY = 20; }
  else if (level <= 35) { loX = 12; hiX = 99; loY = 2; hiY = 9; }
  else { loX = loY = 12; hiX = hiY = 30; }
  const x = randInt(loX, hiX);
  const y = randInt(loY, hiY);
  if (Math.random() < 0.5) return { a: x, b: y, operator: "×", correctAnswer: x * y, level };
  const c = x * y;
  return Math.random() < 0.5
    ? { a: c, b: x, operator: "÷", correctAnswer: y, level }
    : { a: c, b: y, operator: "÷", correctAnswer: x, level };
}

export function generateOptions(correct: number, q?: Question): AnswerOption[] {
  if (q?.optionsText) return [...q.optionsText].sort(() => Math.random() - 0.5);
  const set = new Set<number>([correct]);
  const cands: number[] = [];
  if (q && q.operator === "×") {
    // neighbors in the times tables: (a±1)×b, a×(b±1)
    cands.push((q.a - 1) * q.b, (q.a + 1) * q.b, q.a * (q.b - 1), q.a * (q.b + 1), correct - 2, correct + 2);
  } else if (!Number.isInteger(correct)) {
    cands.push(correct - 0.1, correct + 0.1, correct - 1, correct + 1, correct - 0.01, correct + 0.01);
  } else {
    cands.push(correct - 1, correct + 1, correct - 2, correct + 2);
  }
  const pool = cands
    .map((c) => Math.round(c * 100) / 100)
    .filter((c) => (c >= 0 || correct < 0) && c !== correct)
    .sort(() => Math.random() - 0.5);
  for (const c of pool) {
    if (set.size >= 3) break;
    set.add(c);
  }
  let d = 3;
  while (set.size < 3) {
    if (correct + d >= 0) set.add(correct + d);
    d++;
  }
  const arr = Array.from(set);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface RoundResult {
  hit: boolean;
  damage: number;
  counter: number;
  newStreak: number;
  ultimate: boolean;
  fast: boolean;
  label: string;
}

export function resolveRound(punch: PunchKind, correct: boolean, elapsed: number, streak: number, attacker: PlayerId = "player1", attackerChar: CharacterId = "alan"): RoundResult {
  const p = PUNCHES[punch];
  const heavy = heavyFor(attackerChar);
  const light = lightFor(attackerChar);
  const label = punch === "heavy" ? heavy.label : punch === "light" ? light.label : p.label;
  if (!correct) {
    return {
      hit: false,
      damage: 0,
      counter: p.counter,
      newStreak: 0,
      ultimate: false,
      fast: false,
      label: p.counter ? `Countered! -${p.counter}` : "Missed! (no damage)",
    };
  }
  const fast = elapsed <= FAST_ANSWER_THRESHOLD;
  // Dec 20 2026 (Nurlan): SUPER after 3 correct in a row, speed or
  // not — the old fast-only streak made supers fire "sometimes".
  // Fast answers still earn the damage multiplier.
  const newStreak = streak + 1;
  if (newStreak >= 3) {
    return { hit: true, damage: ULTIMATE_DAMAGE, counter: 0, newStreak: 0, ultimate: true, fast, label: "⚡ ULTIMATE STRIKE! ⚡" };
  }
  const damage = Math.round(p.damage * (fast ? FAST_MULTIPLIER : 1));
  return { hit: true, damage, counter: 0, newStreak, ultimate: false, fast, label: fast ? `FAST ${label}! -${damage}` : `${label}! -${damage}` };
}

// ---------- Placeholder animation hooks (extend later) ----------
function playHitAnimation(target: string) {
  console.debug(`hit anim on ${target}`);
}
function playUltimateAnimation() {
  console.debug("ULTIMATE!");
}

// Booger Attack: the monster's slap lands late in the 1.33s strip (its fist
// is out at ~0.9s, confirmed live) — the hit feedback must wait for it. At
// LUNGE_MS (120ms) Alan is still picking his nose and the monster hasn't
// appeared, so the defender would flinch at nothing and the slap would land
// on an idle fighter. The contact frame differs per fighter (the heavy
// strips are 28 frames / ~2.33s now): Alan's and Mateo's monster slaps on
// strip frames 25-26 (~2.0s), Bayan's cat starts scratching on strip frame
// 17 (~1.33s). Each fighter gets its own delay, so the popup, burst, flinch
// and the slime/scratch mark land on the actual contact frame.
const ALAN_BOOGER_IMPACT_MS = 2000;
const BAYAN_CAT_IMPACT_MS = 1100; // cat leaps right, scratch lands ~frame 7 + flight
const KASH_ROBLOX_IMPACT_MS = 1900; // Kash's hammer hits the ground on strip frame ~23 (28f @ 12fps, v4).
const LUCA_REAPER_IMPACT_MS = 1350;
const KAI_FIRE_IMPACT_MS = 550; // dash 180ms + X-slash frame ~6 of 11f@12 // Kai's flame is full-size on heavy strip frame ~7 (14f @ 12fps).
const KAI_SUPER_IMPACT_MS = 800; // dash 180ms + flame peak frame ~10 of 15f@12
const REX_TAIL_IMPACT_MS = 680; // dash 180ms + tail connect frame ~6 of 8f@12 // Tail connects mid-spin on heavy strip frame ~6 (8f @ 12fps).
const REX_SUPER_IMPACT_MS = 780; // dash 180ms + roar frame ~6 of 7f@10 // T-rex roar peaks on super strip frame ~6 (7f @ 10fps). // Dragon flame full-size on super strip frame ~10 (15f @ 12fps). // Luca's scythe reaches its lowest sweep on strip frame ~17 (28f @ 12fps, v1).

// ---------- Fight FX (framer-motion) ----------

interface Popup {
  id: number;
  side: Side;
  text: string;
}

/**
 * Wait until an image is decoded and ready to draw (or give up after
 * `timeoutMs`). Never rejects. Used before the walk-in intro: the intro
 * fires right at battle start, and without this the strip can play blank
 * for its whole 1s while the PNG is still downloading.
 */
const waitForImage = (src: string, timeoutMs = 3000): Promise<void> =>
  new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    const img = new Image();
    img.onload = () => {
      if (img.decode) img.decode().then(finish, finish);
      else finish();
    };
    img.onerror = finish;
    img.src = src;
    setTimeout(finish, timeoutMs);
  });

function useFightFx() {
  const stage = useAnimationControls();
  const [states, setStates] = useState<Record<Side, FighterState>>({ top: "idle", bottom: "idle" });
  const [popups, setPopups] = useState<Popup[]>([]);
  const [bursts, setBursts] = useState<Popup[]>([]);
  // Green slime splat on the defender when a Booger Attack lands (the
  // monster's hand can't cross the arena centre — its slot clips there —
  // so the splat is what makes the hit visible on Bayan).
  const [slimes, setSlimes] = useState<Popup[]>([]);
  // Red claw marks on the defender when Bayan's Cat Scratch lands (same
  // centre-clip problem as the monster: the cat's paws stop at the edge
  // of her slot, so the marks carry the contact on Alan's face).
  const [scratches, setScratches] = useState<Popup[]>([]);
  // Fire burst on the defender when Kai's Dragon Breath / dragon super lands.
  const [fires, setFires] = useState<Popup[]>([]);
  // The booger monster, running across the arena (Alan's Booger Attack):
  // spawned when Alan throws, it travels from his slot to the defender
  // and slaps at the impact moment, then fades.
  const [monsters, setMonsters] = useState<Popup[]>([]);
  const [steakFlights, setSteakFlights] = useState<Popup[]>([]);
  const [clipperFlights, setClipperFlights] = useState<Popup[]>([]);
  const [sleighFlights, setSleighFlights] = useState<Popup[]>([]);
  const [bossAttackKind, setBossAttackKind] = useState<BossAttackKind | null>(null);
  // Juice (Dec 22 2026): themed particles + dust + impact power per side.
  const [particles, setParticles] = useState<{ id: number; side: Side; kind: ParticleKind; power: number }[]>([]);
  const [dusts, setDusts] = useState<{ id: number; side: Side }[]>([]);
  const [impactPower, setImpactPower] = useState<Record<Side, number>>({ top: 1, bottom: 1 });
  const addParticles = (side: Side, kind: ParticleKind, power: number) => {
    const id = Date.now() + Math.random();
    setParticles((x) => [...x, { id, side, kind, power }]);
    setTimeout(() => setParticles((x) => x.filter((y) => y.id !== id)), 900);
  };
  const addDust = (side: Side) => {
    const id = Date.now() + Math.random();
    setDusts((x) => [...x, { id, side }]);
    setTimeout(() => setDusts((x) => x.filter((y) => y.id !== id)), 700);
  };
  // Power-up charge + shockwave (Dec 26 2026): aura on the attacker
  // during the windup, ring on the defender at contact. Heavy/super only.
  const [charges, setCharges] = useState<{ id: number; side: Side; kind: ParticleKind; power: number; ms: number }[]>([]);
  const [shockwaves, setShockwaves] = useState<{ id: number; side: Side; kind: ParticleKind; power: number }[]>([]);
  const addShockwave = (side: Side, kind: ParticleKind, power: number) => {
    const id = Date.now() + Math.random();
    setShockwaves((x) => [...x, { id, side, kind, power }]);
    setTimeout(() => setShockwaves((x) => x.filter((y) => y.id !== id)), 750);
  };
  const [frogSide, setFrogSide] = useState<Side | null>(null);
  // Shaved pieces per side (Alan's Barber Clipper, Dec 15 2026): the
  // defender's hairstyle advances one stage per clipper hit and stays
  // for the rest of the battle; a new battle mounts a fresh hook.
  const [hairStages, setHairStages] = useState<Record<Side, number>>({ top: 0, bottom: 0 });
  // Yuki Ice Kiss (Dec 21 2026, Nurlan): defender literally frozen in
  // a crystal until their own attack turn begins, then it shatters.
  const [frozenSides, setFrozenSides] = useState<Record<Side, boolean>>({ top: false, bottom: false });
  const [shattering, setShattering] = useState<Record<Side, boolean>>({ top: false, bottom: false });
  const frozenRef = useRef<Record<Side, boolean>>({ top: false, bottom: false });
  // Big red VS intro at fight start: zooms in, then disappears.
  const [vsIntro, setVsIntro] = useState(false);
  const [ko, setKo] = useState<Side | null>(null);
  const idRef = useRef(0);
  const cur = useRef<Record<Side, FighterState>>({ top: "idle", bottom: "idle" });
  const ends = useRef<Record<Side, { p: Promise<void>; r: () => void } | null>>({ top: null, bottom: null });

  // State machine: a busy fighter must finish (onAnimationEnd) before a new state starts; only "ko" interrupts.
  const play = async (side: Side, s: FighterState): Promise<void> => {
    // "charge" never calls onEnd (frozen super wind-up while the block
    // problem is solved) — it must be interruptible, otherwise the next
    // play() on that side (angry/super after the block answer) waits on
    // the charge promise forever and the battle hangs (Dec 21 2026).
    if (cur.current[side] === "charge" && s !== "charge") {
      ends.current[side]?.r();
      ends.current[side] = null;
    }
    // StrictMode remount plays the battle intro twice: the second
    // play("intro") queued behind the first, then re-set state
    // intro -> intro in one React batch, so Fighter's effect never
    // reran and its promise never resolved — every later play() on
    // that side (hit after the first strike) queued forever and
    // attack buttons never returned (Dec 21 2026, boss + single).
    // Dedupe: same intro already playing = same promise.
    if (s === "intro" && cur.current[side] === "intro" && ends.current[side]) return ends.current[side]!.p;
    if (s !== "ko") while (ends.current[side]) await ends.current[side]!.p;
    if (cur.current[side] === "ko") return;
    ends.current[side]?.r();
    let r!: () => void;
    const p = new Promise<void>((res) => (r = res));
    ends.current[side] = { p, r };
    // Safety: a missing onAnimationEnd (looping boss idle strip, a strip
    // swapped mid-play) must never hang the battle in "resolving"
    // forever (Dec 25 2026: wrong answer vs Graveclaw stalled the game).
    if (s !== "charge") setTimeout(() => {
      if (ends.current[side]?.p !== p) return;
      ends.current[side] = null;
      if (cur.current[side] === s && s !== "ko") { cur.current[side] = "idle"; setStates((st) => ({ ...st, [side]: "idle" })); }
      r();
    }, 4500);
    cur.current[side] = s;
    if (s === "charge") sfx.charge();
    setStates((st) => ({ ...st, [side]: s }));
    return p;
  };
  const onEnd = (side: Side, s: FighterState) => {
    if (cur.current[side] !== s) return;
    const e = ends.current[side];
    ends.current[side] = null;
    if (s !== "ko") {
      cur.current[side] = "idle";
      setStates((st) => ({ ...st, [side]: "idle" }));
    }
    e?.r();
  };

  const addFx = (side: Side, text: string, burst: boolean) => {
    const id = ++idRef.current;
    setPopups((p) => [...p, { id, side, text }]);
    if (burst) setBursts((b) => [...b, { id, side, text: "" }]);
    setTimeout(() => {
      setPopups((p) => p.filter((x) => x.id !== id));
      setBursts((b) => b.filter((x) => x.id !== id));
    }, 1000);
  };

  const addSlime = (side: Side) => {
    const id = ++idRef.current;
    setSlimes((s) => [...s, { id, side, text: "" }]);
    setTimeout(() => {
      setSlimes((s) => s.filter((x) => x.id !== id));
    }, 1000);
  };

  const addScratch = (side: Side) => {
    const id = ++idRef.current;
    setScratches((s) => [...s, { id, side, text: "" }]);
    setTimeout(() => {
      setScratches((s) => s.filter((x) => x.id !== id));
    }, 1000);
  };

  const addFire = (side: Side, emoji = "🔥") => {
    const id = ++idRef.current;
    setFires((s) => [...s, { id, side, text: emoji }]);
    // Comedy props animate 1.15s — keep them mounted past the end.
    const ms = emoji === "extinguisher" || emoji === "steak" || emoji === "angry" ? 1400 : 1000;
    setTimeout(() => {
      setFires((s) => s.filter((x) => x.id !== id));
    }, ms);
  };

  const addMonster = (side: Side) => {
    const id = ++idRef.current;
    setMonsters((m) => [...m, { id, side, text: "" }]);
    setTimeout(() => {
      setMonsters((m) => m.filter((x) => x.id !== id));
    }, 2600);
  };

  const showVsIntro = () => {
    setVsIntro(true);
    setTimeout(() => setVsIntro(false), 1300);
  };

  // Side mapping in the arena: "bottom" = LEFT fighter, "top" = RIGHT fighter.
  // effect: which visible hit mark the heavy leaves on the defender —
  // "slime" for Alan's and Mateo's monster booger, "scratch" for Bayan's
  // cat, "hammer" for Kash's Roblox sledgehammer, "scythe" for Luca's Grim
  // Reaper, "none" for the boss (an emoji, it has no monster or cat).
  const strike = async (attacker: Side, text: string, shake: boolean, move: AttackMove = "jab", reaction: "hit" | "block" = "hit", effect: "slime" | "scratch" | "hammer" | "scythe" | "fire" | "tail" | "spikes" | "clipper" | "zap" | "freeze" | "sleigh" | "drone" | "none" | BossAttackKind = "none", tierOverride?: ChargeTier) => {
    const defender: Side = attacker === "top" ? "bottom" : "top";
    // The heavy's contact frame differs per fighter (Alan's and Mateo's
    // monster slaps at ~2.0s, Bayan's cat starts scratching at ~1.33s,
    // Kash's hammer slams at ~1.9s, Luca's scythe sweeps lowest at
    // ~1.45s), so the hit feedback waits for the attacker's contact —
    // not for LUNGE_MS (when the monster/cat/hammer/scythe isn't there
    // yet) and not for a shared guess. The boss has no monster or cat
    // (effect "none"), so its counter is a plain lunge and the feedback
    // fires at LUNGE_MS.
    // Melee (jab/kick) now dashes in first (Nov 21 2026): the strike
    // lands at DASH_MS + LUNGE_MS, so the defender's reaction waits
    // for the dash, not just the lunge. Boogers are unchanged — the
    // effect travels on its own.
    const bossKind = (BOSSES.some((b) => b.attacks.some((a) => a.kind === effect)) ? effect : null) as BossAttackKind | null;
    if (bossKind) setBossAttackKind(bossKind);
    const impactMs =
      bossKind
        ? (["tombstone-hand","tombstone-fall","graveyard-leap","brain-bonk","zombie-horde","rock-throw","potion-throw","magic-zap","frog-spell","wing-gust","inferno-breath"].includes(bossKind) ? 720 : 560)
        : effect === "spikes"
        ? 480 // Dino Stomp: Rex's feet land ~290ms into the 11f@14 strip, spikes erupt under the defender right after
        : (move === "jab" || move === "kick") && (effect === "fire" || effect === "tail" || effect === "zap" || effect === "freeze")
        ? 550 // themed light/medium (Dragon Breath, Wing Kick, Claw Slash): dash in, then the strike lands mid-strip
        : move === "super"
        ? effect === "tail"
          ? REX_SUPER_IMPACT_MS
          : effect === "zap"
            ? 800 // Storm Form dash lands ~frame 11 of 15f@16
            : KAI_SUPER_IMPACT_MS
        : move === "booger"
          ? effect === "clipper"
            ? 1750 // lasso spin, throw, clipper flies across and buzzes the defender's head
            : effect === "slime"
            ? ALAN_BOOGER_IMPACT_MS
            : effect === "scratch"
              ? BAYAN_CAT_IMPACT_MS
              : effect === "hammer"
                ? KASH_ROBLOX_IMPACT_MS
                : effect === "scythe"
                  ? LUCA_REAPER_IMPACT_MS
                  : effect === "fire"
                    ? KAI_FIRE_IMPACT_MS
                    : effect === "tail"
                      ? REX_TAIL_IMPACT_MS
                      : effect === "sleigh" || effect === "drone"
                        ? 1150 // whistle, sleigh flies across the arena and rams the defender
                        : effect === "zap"
                        ? 680 // Thunder Bolt strikes (dash-in) ~frame 8 of 12f@12
                        : LUNGE_MS
          : 500; // melee strike frames land ~500ms (dash + strip wind-up), not at lunge start
    // Charge tier: heavy/super only. Boss tier comes from the attack
    // kind (a boss SUPER can arrive on a light/medium move), otherwise
    // from the move itself. Light/medium stay exactly as before.
    const bossTier = bossKind ? BOSSES.flatMap((b) => b.attacks).find((a) => a.kind === bossKind)?.tier : undefined;
    const chargeTier: ChargeTier | null =
      tierOverride ? tierOverride
      : bossTier === "heavy" || bossTier === "super" ? bossTier
      : move === "super" ? "super"
      : move === "booger" ? "heavy"
      : null;
    const power = Math.max(
      move === "super" ? 3 : move === "booger" || move === "kick" ? 2 : 1,
      chargeTier === "super" ? 3 : chargeTier === "heavy" ? 2 : 1,
    );
    const kind: ParticleKind =
      effect === "fire" || bossKind === "inferno-breath" ? "fire"
      : effect === "zap" || bossKind === "magic-zap" ? "zap"
      : effect === "freeze" || effect === "sleigh" ? "snow"
      : effect === "slime" ? "slime"
      : effect === "clipper" ? "hair"
      : effect === "spikes" || effect === "hammer" || bossKind?.startsWith("tombstone") || bossKind === "graveyard-leap" || bossKind === "spiked-wheel" || bossKind === "rock-throw" || bossKind === "earthquake" || bossKind === "ground-slam" ? "rock"
      : "stars";
    if (move === "jab" || move === "kick") { addDust(attacker); sfx.dash(); }
    // Power-up charge: anticipation beat before the strike strip starts,
    // so every contact timing below (flights, impactMs, funny-block
    // alignment) shifts together and stays in sync. The 4.5s watchdog
    // in play() covers windup + strike separately.
    if (chargeTier && reaction === "hit") {
      const ms = chargeMsFor(chargeTier);
      const cid = Date.now() + Math.random();
      setCharges((x) => [...x, { id: cid, side: attacker, kind: kind === "hair" || kind === "rock" ? "stars" : kind, power, ms }]);
      sfx.chargeUp(power);
      await play(attacker, "windup");
      setCharges((x) => x.filter((y) => y.id !== cid));
    }
    const atk = play(attacker, move);
    if (bossKind) {
      // Boss counter: projectile/wave/horde travels boss -> player and
      // physically lands on the defender at impactMs.
      setTimeout(() => {
        const id = ++idRef.current;
        setSleighFlights((f) => [...f, { id, side: attacker, text: `boss:${bossKind}` }]);
        setTimeout(() => setSleighFlights((f) => f.filter((x) => x.id !== id)), 1150);
      }, 140);
    }
    // Alan's Booger Attack: the monster runs on its own now (it is no
    // longer baked into Alan's strip). It spawns as the booger leaves his
    // hand (~0.7s, throw frame) and slaps at the impact moment.
    if (move === "booger" && effect === "slime") {
      setTimeout(() => addMonster(attacker), 700);
    }
    if (move === "booger" && (effect === "sleigh" || effect === "drone" || effect === "scratch")) {
      setTimeout(() => {
        const id = ++idRef.current;
        setSleighFlights((f) => [...f, { id, side: attacker, text: effect }]);
        setTimeout(() => setSleighFlights((f) => f.filter((x) => x.id !== id)), 1100);
      }, 650);
    }
    if (move === "booger" && effect === "clipper") {
      setTimeout(() => {
        const id = ++idRef.current;
        setClipperFlights((f) => [...f, { id, side: attacker, text: "" }]);
        setTimeout(() => setClipperFlights((f) => f.filter((x) => x.id !== id)), 900);
      }, 1150); // throw frame f14@12fps
    }
    await wait(impactMs); // impact frame
    // Juice at the contact frame: power-scaled hit-stop (via Fighter),
    // themed particles, dust, impact sound, haptics, trauma shake.
    setImpactPower((p) => ({ ...p, [defender]: power, [attacker]: power }));
    if (reaction === "hit") {
      // Heavy/super: the gold shockwave ring carries the contact —
      // themed particles (black hair scribbles, grey rock) are
      // suppressed there so the frame stays clean like the approved
      // concept. Light/medium keep their themed burst.
      if (!chargeTier) addParticles(defender, kind, power);
      addDust(defender); sfx.impact(power, kind); buzz(power);
      if (chargeTier) addShockwave(defender, kind, power);
    }
    else sfx.block();
    addFx(defender, text, reaction === "hit");
    if (reaction === "hit" && (move === "booger" || move === "super" || effect === "fire" || effect === "tail" || effect === "spikes" || effect === "zap" || effect === "freeze" || effect === "sleigh" || effect === "drone")) {
      if (effect === "slime") addSlime(defender);
      else if (effect === "scratch") addScratch(defender);
      else if (effect === "spikes") addFire(defender, "spikes");
      else if (effect === "freeze") { frozenRef.current[defender] = true; setFrozenSides((f) => ({ ...f, [defender]: true })); }
      else if (effect === "fire" || effect === "tail" || effect === "zap" || effect === "sleigh" || effect === "drone") addFire(defender, effect === "tail" || effect === "sleigh" || effect === "drone" ? "💥" : effect === "zap" ? "⚡" : "🔥");
    }
    // Barber Clipper hit: advance the defender's hairstyle one stage
    // and play that stage's shaving reaction (fighters without stage
    // strips fall back to the plain hit inside Fighter).
    let defReaction: FighterState = reaction;
    if (reaction === "hit" && effect === "clipper") {
      setHairStages((h) => ({ ...h, [defender]: Math.min(h[defender] + 1, 4) }));
      defReaction = "haircut";
      await wait(60); // let the new stage reach Fighter before it picks the strip
    }
    if (bossKind === "frog-spell") {
      setFrogSide(defender);
      setTimeout(() => setFrogSide(null), 2200);
    }
    const def = play(defender, defReaction);
    if (shake && reaction === "hit") {
      const a = power >= 3 ? 11 : power === 2 ? 7 : 4; // trauma amplitude, decays
      void stage.start({ x: [0, a, -a * 0.8, a * 0.55, -a * 0.35, a * 0.18, 0], y: [0, a * 0.4, -a * 0.3, a * 0.2, 0, 0, 0], rotate: [0, a * 0.14, -a * 0.11, a * 0.07, 0, 0, 0], transition: { duration: 0.34 + power * 0.05, ease: "easeOut" } });
    }
    await Promise.all([atk, def]);
    if (bossKind) setBossAttackKind(null);
  };

  /** Anti-clipper defense (Dec 15 2026, Nurlan): defender answers
   * correctly vs Alan's Barber Clipper — Bayan smashes it back with
   * her tennis racket and it buzzes Alan's own forehead. */
  const clipperDeflect = async (attacker: Side) => {
    const defender: Side = attacker === "top" ? "bottom" : "top";
    // Heavy charge first; every gag timing below is relative to the
    // strike strip start, so the racket alignment is unchanged.
    const cid = Date.now() + Math.random();
    setCharges((x) => [...x, { id: cid, side: attacker, kind: "stars" as ParticleKind, power: 2, ms: chargeMsFor("heavy") }]);
    sfx.chargeUp(2);
    await play(attacker, "windup");
    setCharges((x) => x.filter((y) => y.id !== cid));
    const atk = play(attacker, "booger");
    setTimeout(() => {
      const id = ++idRef.current;
      setClipperFlights((f) => [...f, { id, side: attacker, text: "" }]);
      setTimeout(() => setClipperFlights((f) => f.filter((x) => x.id !== id)), 900);
    }, 1150); // Alan throw frame (same as normal clipper flight)
    await wait(1250);
    addFx(defender, "🎾 SMASH!", false);
    const def = play(defender, "racket");
    await wait(550); // racket swing contact frame, clipper arrives ~1700ms
    const id = ++idRef.current;
    setClipperFlights((f) => [...f, { id, side: defender, text: "" }]);
    setTimeout(() => setClipperFlights((f) => f.filter((x) => x.id !== id)), 900);
    await wait(550); // return flight .55s lands on Alan
    addFx(attacker, "💈 OUCH!", true);
    await atk;
    const face = play(attacker, "clipperface");
    await Promise.all([def, face]);
  };

  /** Comedy super block: defender plays block strip with the prop
   * (extinguisher foam / steak), attacker gets the angry mark. */
  const funnyBlock = async (attacker: Side, prop: string) => {
    const defender: Side = attacker === "top" ? "bottom" : "top";
    addFx(defender, "BLOCKED!", false);
    sfx.block();
    addParticles(defender, prop === "dryer" ? "snow" : prop === "magnet" ? "zap" : prop === "boots" ? "zap" : "stars", 2);
    // Real cartoon strips (Dec 15 2026, Nurlan: no emoji props, no
    // wooden animation): defender sprays the extinguisher / throws
    // the steak laughing, attacker rages with steam from the ears.
    const def = play(defender, prop as FighterState);
    // Sequence the gag (Dec 15 2026 frame check): starting both strips
    // together read backwards — Rex was already chewing the steak
    // (chase frame 2, ~170ms) while Kai still held it (steak leaves
    // his hand at frame 5, ~420ms), and Kai's angry steam (frame 1)
    // beat the extinguisher foam (frame 3, ~250ms). The attacker
    // stays frozen in the charge pose until the prop is actually
    // thrown / spraying, then reacts.
    await wait(prop === "steak" ? 400 : 250);
    if (prop === "steak") {
      // The thrown steak must stay visible in the air (Dec 15 2026,
      // Nurlan: it vanished mid-throw): a real steak sprite cut from
      // the throw animation flies across the arena to the T-rex.
      const id = ++idRef.current;
      setSteakFlights((f) => [...f, { id, side: defender, text: "" }]);
      setTimeout(() => setSteakFlights((f) => f.filter((x) => x.id !== id)), 750);
    }
    const atk = play(attacker, prop === "steak" ? "chase" : "angry"); // Rex chases the steak instead of raging
    await Promise.all([def, atk]);
  };

  const dodge = async (side: Side, text: string) => {
    addFx(side, text, false);
    await play(side, "block");
  };

  const knockOut = async (side: Side) => {
    setImpactPower((p) => ({ ...p, [side]: 3 }));
    addParticles(side, "stars", 3);
    addDust(side);
    sfx.ko();
    buzz(3);
    const a = 13;
    void stage.start({ x: [0, a, -a * 0.8, a * 0.5, -a * 0.3, 0], rotate: [0, 1.6, -1.2, 0.7, 0, 0], transition: { duration: 0.5, ease: "easeOut" } });
    setKo(side);
    await play(side, "ko");
    await wait(700);
  };

  /** Defender's attack turn begins: cracks spread, shards fly, the
   * frozen fighter breaks out before choosing their attack. */
  const breakIce = async (side: Side) => {
    if (!frozenRef.current[side]) return;
    setShattering((f) => ({ ...f, [side]: true }));
    await wait(700);
    frozenRef.current[side] = false;
    setFrozenSides((f) => ({ ...f, [side]: false }));
    setShattering((f) => ({ ...f, [side]: false }));
  };

  /** Between rounds (best-of-3): clear KO/poses back to idle. Hair
   * stages persist for the whole match, like SF meter. */
  const resetRound = () => {
    setKo(null);
    cur.current = { top: "idle", bottom: "idle" };
    ends.current = { top: null, bottom: null };
    setStates({ top: "idle", bottom: "idle" });
    frozenRef.current = { top: false, bottom: false };
    setFrozenSides({ top: false, bottom: false });
    setShattering({ top: false, bottom: false });
  };

  return { stage, states, onEnd, popups, bursts, particles, dusts, charges, shockwaves, impactPower, slimes, scratches, fires, monsters, steakFlights, clipperFlights, sleighFlights, bossAttackKind, frogSide, hairStages, frozenSides, shattering, breakIce, vsIntro, showVsIntro, ko, strike, dodge, knockOut, play, funnyBlock, clipperDeflect, resetRound };
}
type FightFx = ReturnType<typeof useFightFx>;

/** Green slime splat on the defender when a Booger Attack lands: a blob that
 * pops in on the fighter's torso and fades. This is the visible "monster hit
 * Bayan" moment — the monster's hand stops at the arena centre, so the
 * splat carries the contact. */
/** Red claw marks on the defender's face when Bayan's Cat Scratch lands:
 * three slashes that pop in on the face and fade. Same job as the slime
 * splat — the cat's paws stop at the arena centre, so the marks are the
 * visible "cat scratched Alan's face" moment. */
function ScratchMarks({ side }: { side: Side }) {
  void side;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[10%] -translate-x-1/2">
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.9, times: [0, 0.2, 0.7, 1], ease: "easeOut" }}
        className="relative h-16 w-20"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="absolute h-1.5 w-16 rounded-full bg-red-500"
            style={{ top: 12 + i * 14, left: 4, transform: "rotate(-18deg)", boxShadow: "0 0 4px rgba(239,68,68,0.8)" }}
          />
        ))}
      </motion.div>
    </div>
  );
}

/** Fire burst on the defender when Kai's dragon flame lands. */
function FireMark({ side, emoji = "🔥" }: { side: Side; emoji?: string }) {
  void side;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[8%] -translate-x-1/2">
      <motion.div
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: [0.4, 1.3, 1], opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.9, times: [0, 0.25, 0.7, 1], ease: "easeOut" }}
        className="text-6xl"
      >
        {emoji}
      </motion.div>
    </div>
  );
}

/** Ground spikes erupting under the defender when Rex's Dino Stomp
 * lands (Dec 15 2026, Nurlan: the stomp must send spikes out of the
 * ground into the opponent; spikes styled like Rex's dinosaur tail —
 * curved green blades with side barbs and scale rings). */
function SpikeMark() {
  const spikes = [52, 86, 118, 86, 52];
  return (
    <div className="pointer-events-none absolute bottom-[1%] left-1/2 flex -translate-x-1/2 items-end">
      {spikes.map((h, i) => (
        <motion.div
          key={i}
          initial={{ y: h, opacity: 1 }}
          animate={{ y: [h, 0, 0, h], opacity: [1, 1, 1, 0.95] }}
          transition={{ duration: 0.85, times: [0, 0.22, 0.7, 1], delay: i * 0.05, ease: "easeOut" }}
          style={{ marginLeft: i === 0 ? 0 : -10 }}
        >
          <svg width={44} height={h} viewBox="0 0 44 120" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id={`spike-g-${i}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="45%" stopColor="#4ade80" />
                <stop offset="100%" stopColor="#15803d" />
              </linearGradient>
            </defs>
            {/* main curved tail-blade */}
            <path
              d="M22 2 C30 34 36 74 40 120 L4 120 C8 74 14 34 22 2 Z"
              fill={`url(#spike-g-${i})`}
              stroke="#14532d"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {/* side barbs like the spikes along Rex's tail */}
            <path d="M10 62 L-2 82 L12 84 Z" fill="#16a34a" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M34 62 L46 82 L32 84 Z" fill="#16a34a" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M13 38 L3 54 L15 56 Z" fill="#22c55e" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M31 38 L41 54 L29 56 Z" fill="#22c55e" stroke="#14532d" strokeWidth="2.5" strokeLinejoin="round" />
            {/* scale rings */}
            <path d="M11 92 Q22 98 33 92" fill="none" stroke="#14532d" strokeWidth="2" opacity="0.45" />
            <path d="M14 70 Q22 75 30 70" fill="none" stroke="#14532d" strokeWidth="2" opacity="0.4" />
            <path d="M17 48 Q22 52 27 48" fill="none" stroke="#14532d" strokeWidth="2" opacity="0.35" />
          </svg>
        </motion.div>
      ))}
    </div>
  );
}

/** Comedy prop for a blocked super: extinguisher with foam burst,
 * giant steak, or the attacker's angry face. */
function PropMark({ kind }: { kind: string }) {
  const emoji = kind === "extinguisher" ? "🧯" : kind === "steak" ? "🥩" : "😡";
  return (
    <div className="pointer-events-none absolute left-1/2 top-[4%] -translate-x-1/2">
      <motion.div
        initial={{ scale: 0.3, y: 30, opacity: 0 }}
        animate={{ scale: [0.3, 1.35, 1.1], y: [30, -6, 0], opacity: [0, 1, 1, 0] }}
        transition={{ duration: 1.15, times: [0, 0.3, 0.75, 1], ease: "easeOut" }}
        className="relative text-7xl"
      >
        {emoji}
        {kind === "extinguisher" && (
          <>
            <span className="absolute -left-8 top-6 text-4xl">🫧</span>
            <span className="absolute -right-8 top-2 text-4xl">🫧</span>
            <span className="absolute left-2 -top-6 text-3xl">😂</span>
          </>
        )}
        {kind === "steak" && <span className="absolute left-2 -top-6 text-3xl">😋</span>}
      </motion.div>
    </div>
  );
}

function SlimeSplat({ side }: { side: Side }) {
  void side;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[28%] -translate-x-1/2">
      <motion.div
        initial={{ scale: 0, opacity: 1 }}
        animate={{ scale: [0, 1.25, 1], opacity: [1, 1, 0] }}
        transition={{ duration: 0.9, times: [0, 0.25, 1], ease: "easeOut" }}
        className="relative h-24 w-24"
      >
        {/* main blob */}
        <div
          className="absolute inset-0 bg-[#22c55e]"
          style={{ borderRadius: "55% 45% 60% 40% / 50% 55% 45% 50%" }}
        />
        {/* droplets */}
        <div className="absolute -left-4 top-2 h-6 w-6 rounded-full bg-[#22c55e]" />
        <div className="absolute -right-3 top-6 h-5 w-5 rounded-full bg-[#16a34a]" />
        <div className="absolute -bottom-3 left-6 h-4 w-4 rounded-full bg-[#22c55e]" />
        <div className="absolute -bottom-1 right-4 h-3 w-3 rounded-full bg-[#16a34a]" />
        {/* wet highlight */}
        <div className="absolute left-4 top-3 h-4 w-6 rounded-full bg-white/40" />
      </motion.div>
    </div>
  );
}

/**
 * The booger monster, running across the arena on its own (Alan's Booger
 * Attack). It spawns at Alan's slot as the booger leaves his hand, grows
 * and runs toward the defender, slaps at the impact moment, then fades.
 * The monster is its own strip (MONSTER_BOOGER, 17 frames) — it used to be
 * baked into Alan's strip, which made Alan vanish for 17 frames and look
 * like he turned into the monster himself.
 */
function MonsterRunner({ from }: { from: Side }) {
  const n = MONSTER_BOOGER.frames;
  const ms = (n / MONSTER_BOOGER.fps) * 1000;
  // The monster runs FROM the attacker TOWARD the defender. Bottom (left,
  // Player 1) throws right; top (right, Player 2 — e.g. Mateo) throws left,
  // so the monster runs right -> left and is flipped to face left. Before
  // this it always ran left -> right, so a right-side throw ran backwards.
  const rightToLeft = from === "top";
  return (
    <motion.div
      className="pointer-events-none absolute bottom-3 z-20"
      style={{ width: "42%", aspectRatio: `${MONSTER_BOOGER.frameWidth} / ${MONSTER_BOOGER.frameHeight}` }}
      initial={{ left: rightToLeft ? "52%" : "6%", opacity: 1, scaleX: rightToLeft ? -1 : 1 }}
      animate={{ left: rightToLeft ? "6%" : "52%", opacity: [1, 1, 1, 0], scaleX: rightToLeft ? -1 : 1 }}
      transition={{ left: { duration: 1.35, ease: "linear" }, opacity: { duration: 1.6, times: [0, 0.8, 0.9, 1] } }}
    >
      <div className="h-full w-full overflow-hidden">
        <div
          className="h-full"
          style={{
            width: `${n * 100}%`,
            backgroundImage: `url(${MONSTER_BOOGER.src})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
            ["--sprite-end" as string]: `${(-100 * (n - 1)) / n}%`,
            animation: `dojo-sprite ${ms}ms steps(${n}, jump-none) 1 forwards`,
          }}
        />
      </div>
    </motion.div>
  );
}

function StarBurst({ side }: { side: Side }) {
  return (
    <div className={`pointer-events-none absolute top-[35%] ${side === "top" ? "left-[20%]" : "right-[20%]"}`}>
      {Array.from({ length: 8 }).map((_, i) => {
        const ang = (i / 8) * Math.PI * 2;
        return (
          <motion.div
            key={i}
            className="absolute text-2xl text-[var(--dojo-accent)]"
            initial={{ x: -10, y: -14, opacity: 1, scale: 1.2 }}
            animate={{ x: Math.cos(ang) * 60 - 10, y: Math.sin(ang) * 60 - 14, opacity: 0, scale: 0.3 }}
            transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
          >
            ✦
          </motion.div>
        );
      })}
    </div>
  );
}

/** Campaign boss fighter: cut-out cartoon sprite (variant 1 lineup)
 * animated in code — idle bounce/breathing per boss, lunge attacks,
 * hit flash/shake, KO fall, victory bounce. */
function BossFighter({
  boss,
  state,
  attackKind,
  onAnimationEnd,
  windupPower = 2,
}: {
  boss: BossDef;
  state: FighterState;
  attackKind: BossAttackKind | null;
  onAnimationEnd?: (s: FighterState) => void;
  windupPower?: number;
}) {
  const controls = useAnimationControls();
  useEffect(() => {
    if (boss.id === "graveclaw") { // Flow strips drive animation + onDone
      if (state === "victory" || state === "intro") { const t = setTimeout(() => onAnimationEnd?.(state), 1100); return () => clearTimeout(t); }
      if (state === "windup") { // idle strip + aura overlay; timer ends the charge
        const t = setTimeout(() => onAnimationEnd?.(state), chargeMsFor(windupPower >= 3 ? "super" : "heavy"));
        return () => clearTimeout(t);
      }
      return;
    }
    let alive = true;
    (async () => {
      controls.stop();
      if (state === "idle" || state === "intro") {
        const idle =
          boss.id === "graveclaw"
            ? { y: [0, -7, 0], scaleY: [1, 0.97, 1.02, 1], rotate: [0, -1.2, 1.2, 0] }
            : boss.id === "witch"
              ? { y: [0, -14, 0], rotate: [0, -2, 2, 0] }
              : boss.id === "zombie"
                ? { rotate: [0, -3, 3, 0], y: [0, -4, 0] }
                : boss.id === "dragon"
                  ? { scale: [1, 1.035, 1], y: [0, -6, 0] }
                  : { y: [0, -5, 0], scale: [1, 1.015, 1] };
        void controls.start({ ...idle, transition: { repeat: Infinity, duration: boss.id === "graveclaw" ? 1.6 : 2, ease: "easeInOut" } });
        return;
      }
      if (state === "windup") {
        // Power-up charge: squash down (feet planted via originY),
        // tremble, release exactly back to scale 1.
        const sup = windupPower >= 3;
        await controls.start({
          x: [0, 8, 10, 7, 0], y: [0, 4, 5, 3, 0],
          scaleY: [1, sup ? 0.84 : 0.88, sup ? 0.82 : 0.87, sup ? 0.86 : 0.9, 1],
          scaleX: [1, sup ? 1.13 : 1.09, sup ? 1.15 : 1.1, sup ? 1.11 : 1.07, 1],
          rotate: [0, 2.4, 3, 1.6, 0],
          transition: { duration: chargeMsFor(sup ? "super" : "heavy") / 1000, times: [0, 0.45, 0.72, 0.9, 1], ease: "easeInOut" },
        });
      } else if (state === "ko") {
        await controls.start({ rotate: -82, y: 46, x: 30, opacity: 0.45, filter: "grayscale(0.7) brightness(0.8)", transition: { duration: 0.65, ease: "easeIn" } });
      } else if (state === "victory") {
        await controls.start({ y: [0, -34, 0, -34, 0], rotate: [0, -4, 4, 0], transition: { duration: 1.1 } });
      } else if (state === "hit") {
        await controls.start({ x: [0, 24, -14, 10, 0], filter: ["brightness(1)", "brightness(2.2) saturate(0.4)", "brightness(1)"], transition: { duration: 0.4 } });
      } else if (state === "block") {
        await controls.start({ scale: [1, 0.86, 1], x: [0, 12, 0], transition: { duration: 0.5 } });
      } else if (state === "extinguisher" || state === "steak") {
        await wait(1000);
      } else {
        // Boss counter attack: lunges physically reach the player,
        // projectile bosses recoil while the shot travels.
        const k = attackKind ?? "";
        if (k === "spiked-wheel") {
          // Curls into a spiked wheel and rolls point-blank into the player.
          await controls.start({ x: [-20, -187], y: [0, -18, 0], rotate: [0, -360], scale: [1, 0.92, 1], transition: { duration: 0.56, ease: "easeIn" } });
          await controls.start({ x: 0, y: 0, rotate: 0, transition: { duration: 0.42, ease: "easeOut" } });
        } else if (k === "graveyard-leap") {
          await controls.start({ x: [-30, -178], y: [0, -132, 8], rotate: [0, -10, 4, 0], scale: [1, 1.06, 1], transition: { duration: 0.72, ease: "easeInOut" } });
          await controls.start({ x: 0, y: 0, transition: { duration: 0.45, ease: "easeOut" } });
        } else if (k === "tombstone-hand" || k === "tombstone-fall") {
          // Boss stomps/summons; the exact interface tombstone effect lands on the player.
          await controls.start({ y: [0, -28, 6, 0], scaleY: [1, 1.04, 0.92, 1], rotate: [0, -3, 2, 0], transition: { duration: 0.62, ease: "easeInOut" } });
        } else if (["broom-dive"].includes(k)) {
          await controls.start({ x: [-30, -172], y: [0, -90, 10], rotate: [0, -8, 0], transition: { duration: 0.42, ease: "easeIn" } });
          await controls.start({ x: 0, y: 0, transition: { duration: 0.45, ease: "easeOut" } });
        } else if (["zombie-grab", "zombie-scratch", "rock-punch", "claw-swipe", "tail-swipe"].includes(k)) {
          await controls.start({ x: -187, rotate: -6, transition: { duration: 0.34, ease: "easeIn" } });
          await controls.start({ x: 0, rotate: 0, transition: { duration: 0.4, ease: "easeOut" } });
        } else if (k === "ground-slam" || k === "earthquake") {
          await controls.start({ y: [0, -46, 8], scaleY: [1, 1.05, 0.9, 1], transition: { duration: 0.5 } });
        } else if (k === "inferno-breath" || k === "zombie-horde" || k === "frog-spell") {
          await controls.start({ scale: [1, 1.12, 1.05, 1], x: [0, 14, -8, 0], rotate: [0, 3, -3, 0], transition: { duration: 0.85 } });
        } else {
          await controls.start({ x: [0, 18, -26, 0], rotate: [0, 4, -4, 0], transition: { duration: 0.6 } });
        }
      }
      if (alive) onAnimationEnd?.(state);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, controls, boss.id, attackKind]);
  if (boss.id === "graveclaw" && state !== "extinguisher" && state !== "steak") {
    const g = (n: string, frames: number, fps: number, loop: boolean, w = 500) => ({ src: `/sprites/graveclaw-${n}-v1.png`, frames, fps, loop, frameWidth: w, frameHeight: 360 });
    const strip =
      state === "ko" ? g("ko", 18, 12, false)
      : state === "hit" || state === "block" ? g("hit", 13, 14, false)
      : state === "idle" || state === "intro" || state === "windup" || state === "victory" ? g("idle", 12, 10, true)
      : attackKind === "tombstone-hand" ? g("light", 16, 14, false)
      : attackKind === "spiked-wheel" ? g("medium", 16, 14, false, 640)
      : attackKind === "tombstone-fall" ? g("heavy", 16, 14, false)
      : attackKind === "graveyard-leap" ? g("super", 16, 14, false, 640)
      : g("idle", 12, 10, true);
    return (
      <div className="flex h-full w-full items-end justify-center">
        <div className="relative max-w-none shrink-0" style={{ width: strip.frameWidth > 500 ? "235%" : "190%", aspectRatio: `${strip.frameWidth} / 360`, transform: "translateX(-12%)" }}>
          <SpriteStrip key={strip.src + state} strip={strip} mirrored={false} paused={false} onDone={() => { if (!strip.loop) onAnimationEnd?.(state); }} />
        </div>
      </div>
    );
  }
  const funnyStrip =
    state === "extinguisher" ? CHARACTERS.rex.extinguisher : state === "steak" ? CHARACTERS.kai.steak : null;
  if (funnyStrip) {
    return (
      <div className="flex h-full w-full items-end justify-center">
        <div className="relative w-[160%] max-w-none shrink-0" style={{ aspectRatio: "326 / 348" }}>
          <SpriteStrip strip={funnyStrip} mirrored paused={false} onDone={() => onAnimationEnd?.(state)} />
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full w-full items-end justify-center">
      <motion.img
        src={boss.sprite}
        alt={boss.name}
        animate={controls}
        className="max-w-none object-contain drop-shadow-[0_10px_10px_rgba(0,0,0,0.35)]"
        style={{ height: `${boss.scale}%`, originY: 1 }}
        draggable={false}
      />
    </div>
  );
}

/** Boss projectile / wave / horde travelling boss -> player. Cartoon
 * SVG shapes + cut sprites, lands on the defender. */
function BossFlight({ kind }: { kind: BossAttackKind }) {
  const travel = {
    initial: { x: 0, y: 0, opacity: 0 },
    animate: { x: -237, y: [0, -34, 6], opacity: [0, 1, 1, 0] },
    transition: { duration: 0.72, times: [0, 0.2, 0.85, 1], ease: "easeIn" as const },
  };
  const base = "pointer-events-none absolute z-20";
  if (kind === "tombstone-hand") {
    // Exact orange hand from the interface Tombstone Lottie rises at the player.
    return <motion.img src="/sprites/tombstone-hand-exact.png" alt="" className={`${base} bottom-[4%] w-36`} style={{ left: "7%" }}
      initial={{ y: 150, opacity: 0, rotate: -8 }} animate={{ y: [150, -18, 0, 130], opacity: [0, 1, 1, 0], rotate: [-8, 4, 0, -6] }}
      transition={{ duration: 0.95, times: [0, 0.55, 0.72, 1], ease: "easeOut" }} />;
  }
  if (kind === "tombstone-fall") {
    // Volumetric Flow tombstone (Dec 26): tumbles down alive, lands on the
    // player with a dust/dirt burst — replaces the flat exact-asset overlay
    // Nurlan rejected as "just a picture falling".
    return (
      <motion.div className={`${base} bottom-[2%] w-[320px]`} style={{ left: "-4%", aspectRatio: "500 / 360" }}
        initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 1.35, times: [0, 0.08, 0.85, 1] }}>
        <SpriteStrip strip={{ src: "/sprites/tombstone-fall-v2.png", frames: 16, fps: 14, loop: false, frameWidth: 500, frameHeight: 360 }} mirrored={false} paused={false} onDone={() => {}} />
      </motion.div>
    );
  }
  if (kind === "graveyard-leap") {
    // Volumetric Flow tombstone (Dec 26) bursts out of the ground under the
    // player with dirt and dust while Graveclaw leaps in — replaces the flat
    // graveyard picture overlay.
    return (
      <motion.div className={`${base} bottom-[1%] w-[360px]`} style={{ left: "-8%", aspectRatio: "560 / 294" }}
        initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 1.35, times: [0, 0.08, 0.85, 1] }}>
        <SpriteStrip strip={{ src: "/sprites/tombstone-burst-v2.png", frames: 16, fps: 14, loop: false, frameWidth: 560, frameHeight: 294 }} mirrored={false} paused={false} onDone={() => {}} />
      </motion.div>
    );
  }
  if (kind === "zombie-horde") {
    return <>{[0, 1, 2].map((i) => (
      <motion.img key={i} src="/sprites/boss-zombie.png" alt="" className={`${base} bottom-[6%] w-16`} style={{ left: `${62 + i * 10}%` }}
        initial={{ x: 0, opacity: 0 }} animate={{ x: -257 - i * 14, y: [0, -12, 0, -12, 0], opacity: [0, 1, 1, 1, 0] }}
        transition={{ duration: 0.9, delay: i * 0.1, ease: "easeIn" }} />
    ))}</>;
  }
  if (kind === "inferno-breath") {
    return (
      <motion.svg viewBox="0 0 220 110" className={`${base} bottom-[30%] w-56`} style={{ left: "34%" }}
        initial={{ scaleX: 0.1, opacity: 0 }} animate={{ scaleX: [0.1, 1, 1.05], opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.85, times: [0, 0.35, 0.8, 1] }}>
        <defs><linearGradient id="inferno" x1="1" x2="0"><stop offset="0%" stopColor="#fde68a" /><stop offset="45%" stopColor="#f97316" /><stop offset="100%" stopColor="#dc2626" /></linearGradient></defs>
        <path d="M220 55 L40 8 Q8 30 22 55 Q8 80 40 102 Z" fill="url(#inferno)" opacity="0.95" />
        <path d="M220 55 L90 30 Q70 55 90 80 Z" fill="#fef3c7" opacity="0.9" />
      </motion.svg>
    );
  }
  if (kind === "earthquake" || kind === "ground-slam") {
    return (
      <div className={`${base} bottom-[2%] left-[6%] flex items-end`}>
        {[34, 62, 88, 62, 34].map((h, i) => (
          <motion.svg key={i} width={30} height={h} viewBox="0 0 30 90" preserveAspectRatio="none" style={{ marginLeft: i ? -7 : 0 }}
            initial={{ y: h }} animate={{ y: [h, 0, 0, h] }} transition={{ duration: 0.9, delay: 0.35 + i * 0.06, times: [0, 0.25, 0.75, 1] }}>
            <path d="M15 0 L28 90 L2 90 Z" fill={i % 2 ? "#38bdf8" : "#7dd3fc"} stroke="#0369a1" strokeWidth="2" />
          </motion.svg>
        ))}
      </div>
    );
  }
  const shapes: Partial<Record<BossAttackKind, React.ReactNode>> = {
    "brain-bonk": (<svg viewBox="0 0 80 64" className="w-16"><path d="M40 6 a18 14 0 1 1 18 14 a16 13 0 1 1 -6 24 a15 12 0 1 1 -24 0 a16 13 0 1 1 -6 -24 A18 14 0 1 1 40 6Z" fill="#f9a8d4" stroke="#be185d" strokeWidth="3" /><path d="M40 8 V52 M22 22 q8 6 0 12 M58 22 q-8 6 0 12" stroke="#be185d" strokeWidth="3" fill="none" /></svg>),
    "rock-throw": (<svg viewBox="0 0 80 80" className="w-16"><circle cx="40" cy="40" r="34" fill="#94a3b8" stroke="#475569" strokeWidth="4" /><path d="M18 34 l16 8 -8 14 M52 16 l-6 18 16 8" stroke="#475569" strokeWidth="3" fill="none" /><circle cx="30" cy="28" r="7" fill="#cbd5e1" /></svg>),
    "potion-throw": (<svg viewBox="0 0 60 80" className="w-12"><rect x="24" y="4" width="12" height="14" rx="3" fill="#b45309" /><path d="M24 18 h12 l4 14 a22 22 0 1 1 -20 0Z" fill="#a855f7" stroke="#6b21a8" strokeWidth="3" /><circle cx="24" cy="52" r="5" fill="#e9d5ff" /><circle cx="38" cy="62" r="4" fill="#e9d5ff" /></svg>),
    "magic-zap": (<svg viewBox="0 0 90 60" className="w-20"><path d="M86 30 L30 30" stroke="#c084fc" strokeWidth="7" strokeLinecap="round" /><path d="M30 6 l6 16 16 2 -13 10 4 16 -13 -9 -13 9 4 -16 -13 -10 16 -2Z" fill="#facc15" stroke="#a16207" strokeWidth="2" /></svg>),
    "frog-spell": (<svg viewBox="0 0 90 60" className="w-20"><path d="M86 30 L34 30" stroke="#4ade80" strokeWidth="7" strokeLinecap="round" /><circle cx="24" cy="30" r="17" fill="#22c55e" stroke="#166534" strokeWidth="3" /><circle cx="17" cy="18" r="6" fill="#bbf7d0" stroke="#166534" strokeWidth="2" /><circle cx="31" cy="18" r="6" fill="#bbf7d0" stroke="#166534" strokeWidth="2" /></svg>),
    "wing-gust": (<svg viewBox="0 0 110 70" className="w-24"><path d="M105 18 Q55 2 18 20 M105 38 Q50 24 10 42 M105 56 Q60 46 26 60" stroke="#e0f2fe" strokeWidth="8" fill="none" strokeLinecap="round" /></svg>),
  };
  const shape = shapes[kind];
  if (!shape) return null;
  return <motion.div className={`${base} bottom-[38%]`} style={{ left: "64%" }} {...travel}>{shape}</motion.div>;
}

/** Frog Spell: player briefly turned into a frog. */
function FrogOverlay() {
  return (
    <motion.svg viewBox="0 0 120 100" className="pointer-events-none absolute bottom-[4%] left-1/2 z-20 w-32 -translate-x-1/2"
      initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: [0.3, 1.15, 1], opacity: 1, y: [0, -16, 0] }} transition={{ duration: 0.5 }}>
      <ellipse cx="60" cy="66" rx="46" ry="30" fill="#22c55e" stroke="#166534" strokeWidth="4" />
      <ellipse cx="60" cy="76" rx="26" ry="17" fill="#bbf7d0" />
      <circle cx="36" cy="34" r="15" fill="#22c55e" stroke="#166534" strokeWidth="4" />
      <circle cx="84" cy="34" r="15" fill="#22c55e" stroke="#166534" strokeWidth="4" />
      <circle cx="36" cy="34" r="7" fill="white" /><circle cx="84" cy="34" r="7" fill="white" />
      <circle cx="36" cy="36" r="3.5" fill="#14532d" /><circle cx="84" cy="36" r="3.5" fill="#14532d" />
      <path d="M42 66 Q60 78 78 66" stroke="#166534" strokeWidth="4" fill="none" strokeLinecap="round" />
    </motion.svg>
  );
}

function FighterSlot({ fx, side, color, boss, character }: { fx: FightFx; side: Side; color: string; boss?: BossDef; character?: CharacterId }) {
  // Left fighter (bottom) faces right; right fighter (top) is mirrored to face left.
  const flipped = side === "top";
  const fighter = character ?? (flipped ? "bayan" : "alan");
  return (
    <div className="relative flex h-full w-[27%] items-end justify-center">
      <GroundShadow airborne={fx.states[side] === "kick" || fx.states[side] === "super"} />
      <div className="relative z-[1] h-[85%] w-full" style={fx.frozenSides[side] ? { filter: "saturate(0.55) hue-rotate(18deg) brightness(1.12)" } : undefined}>
        {boss && flipped ? (
          <BossFighter boss={boss} state={fx.states[side]} attackKind={fx.bossAttackKind} windupPower={fx.charges.find((c) => c.side === side)?.power ?? 2} onAnimationEnd={(s) => fx.onEnd(side, s)} />
        ) : (
          <Fighter state={fx.states[side]} facing={flipped ? "left" : "right"} character={fighter} color={color} hairStage={fx.hairStages[side]} impactPower={fx.impactPower[side]} windupPower={fx.charges.find((c) => c.side === side)?.power ?? 2} onAnimationEnd={(s) => fx.onEnd(side, s)} />
        )}
      </div>
      {fx.charges.filter((b) => b.side === side).map((b) => (
        <ChargeAura key={b.id} kind={b.kind} power={b.power} durationMs={b.ms} />
      ))}
      {fx.shockwaves.filter((b) => b.side === side).map((b) => (
        <Shockwave key={b.id} kind={b.kind} power={b.power} dir={flipped ? -1 : 1} />
      ))}
      {fx.particles.filter((b) => b.side === side).map((b) => (
        <ParticleBurst key={b.id} kind={b.kind} power={b.power} dir={flipped ? -1 : 1} />
      ))}
      {fx.dusts.filter((b) => b.side === side).map((b) => (
        <DustPuff key={b.id} dir={flipped ? -1 : 1} />
      ))}
      {fx.bursts
        .filter((b) => b.side === side)
        .map((b) => (
          <StarBurst key={b.id} side={side} />
        ))}
      {fx.slimes
        .filter((b) => b.side === side)
        .map((b) => (
          <SlimeSplat key={b.id} side={side} />
        ))}
      {fx.fires
        .filter((b) => b.side === side)
        .map((b) =>
          b.text === "spikes" ? (
            <SpikeMark key={b.id} />
          ) : (
            <FireMark key={b.id} side={side} emoji={b.text || "🔥"} />
          ),
        )}
      {fx.scratches
        .filter((b) => b.side === side)
        .map((b) => (
          <ScratchMarks key={b.id} side={side} />
        ))}
      {fx.frozenSides[side] && <IceCrystal shattering={fx.shattering[side]} />}
      {fx.frogSide === side && <FrogOverlay />}
      <AnimatePresence>
        {fx.popups
          .filter((p) => p.side === side)
          .map((p) => (
            <motion.div
              key={p.id}
              initial={{ x: side === "top" ? "-64%" : "-40%", y: 14, opacity: 1, scale: 0.35, rotate: -7 }}
              animate={{ x: side === "top" ? "-64%" : "-40%", y: [14, -8, -34], opacity: [1, 1, 0], scale: [0.35, 1.55, 1.18], rotate: [-7, 3, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.95, times: [0, 0.28, 1], ease: "easeOut" }}
              className="pointer-events-none absolute left-1/2 top-11 z-40 whitespace-nowrap text-3xl font-black text-[var(--dojo-danger)]"
              style={{ textShadow: "0 2px 0 white, 0 -2px 0 white, 2px 0 0 white, -2px 0 0 white" }}
            >
              {p.text}
            </motion.div>
          ))}
      </AnimatePresence>
    </div>
  );
}

/** The thrown steak flying across the arena (funny block vs Rex):
 * real steak sprite cut from the throw strip, spinning in an arc
 * from the defender's hand to the T-rex. */
function SteakFlight({ from }: { from: Side }) {
  const dir = from === "bottom" ? 1 : -1; // bottom = left fighter
  return (
    <motion.img
      src="/sprites/steak-sprite.png"
      alt=""
      className="pointer-events-none absolute bottom-[38%] z-20 w-16"
      style={{ left: from === "bottom" ? "18%" : "72%" }}
      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
      animate={{ x: dir * 232, y: [0, -70, -18], rotate: dir * 540, opacity: [1, 1, 0] }}
      transition={{ duration: 0.7, times: [0, 0.55, 1], ease: "easeOut" }}
    />
  );
}

/** The thrown barber clipper flying across the arena (Alan's heavy):
 * real clipper sprite cut from the shaving strip, spinning with its
 * cord toward the defender's head. */
function ClipperFlight({ from }: { from: Side }) {
  const dir = from === "bottom" ? 1 : -1;
  return (
    <motion.img
      src="/sprites/clipper-sprite.png"
      alt=""
      className="pointer-events-none absolute bottom-[52%] z-20 w-20"
      style={{ left: from === "bottom" ? "20%" : "66%" }}
      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
      animate={{ x: dir * 222, y: [0, -46, -6], rotate: dir * 360, opacity: [1, 1, 0] }}
      transition={{ duration: 0.55, times: [0, 0.55, 1], ease: "easeOut" }}
    />
  );
}

/** Yuki's Ice Kiss (Dec 21 2026, Nurlan): defender encased in a real
 * faceted cartoon ice crystal — fighter visible inside, blue-tinted.
 * Persists until their attack turn, then cracks and shatters. */
function IceCrystal({ shattering }: { shattering: boolean }) {
  const shards = [
    { x: -70, y: -90, r: -140 }, { x: 64, y: -110, r: 160 }, { x: -88, y: -20, r: -90 },
    { x: 86, y: -34, r: 110 }, { x: -46, y: 40, r: -60 }, { x: 52, y: 46, r: 70 },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center">
      <motion.img
        src="/sprites/ice-crystal.png"
        alt=""
        className="h-[94%] scale-x-125 object-contain drop-shadow-[0_0_14px_rgba(125,211,252,0.85)]"
        initial={{ scale: 0.55, opacity: 0, y: 26 }}
        animate={shattering
          ? { scale: [1, 1.04, 1.16], opacity: [1, 1, 0], rotate: [0, -1.6, 1.6, 0], x: [0, -3, 3, -2, 0] }
          : { scale: [0.55, 1.06, 1], opacity: 1, y: 0 }}
        transition={{ duration: shattering ? 0.7 : 0.38, ease: "easeOut" }}
      />
      {shattering && shards.map((sh, i) => (
        <motion.img
          key={i}
          src="/sprites/ice-crystal.png"
          alt=""
          className="absolute bottom-[38%] h-14 object-contain"
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.5 }}
          animate={{ x: sh.x, y: [0, sh.y, sh.y + 90], rotate: sh.r, opacity: [1, 1, 0], scale: 0.32 }}
          transition={{ duration: 0.68, delay: 0.16, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

/** Santa's sleigh ramming across the arena (Yuki's heavy, Dec 20
 * 2026): real sleigh sprite cut from her whistle strip, flies from
 * behind Yuki into the defender. */
function SleighFlight({ from }: { from: Side }) {
  const dir = from === "bottom" ? 1 : -1;
  return (
    <motion.img
      src="/sprites/sleigh-sprite.png"
      alt=""
      className="pointer-events-none absolute bottom-[30%] z-20 w-36"
      style={{ left: from === "bottom" ? "6%" : "68%", scaleX: dir }}
      initial={{ x: 0, y: 0, opacity: 0 }}
      animate={{ x: dir * 262, y: [0, -26, 4], opacity: [0, 1, 1, 0] }}
      transition={{ duration: 0.85, times: [0, 0.15, 0.85, 1], ease: "easeIn" }}
    />
  );
}

/** Bolt's combat drone flying across the arena (heavy, Dec 20
 * 2026): real drone sprite cut from his signal strip. */
function DroneFlight({ from }: { from: Side }) {
  const dir = from === "bottom" ? 1 : -1;
  return (
    <motion.img
      src="/sprites/drone-sprite.png"
      alt=""
      className="pointer-events-none absolute bottom-[58%] z-20 w-24"
      style={{ left: from === "bottom" ? "8%" : "70%", scaleX: dir }}
      initial={{ x: 0, y: 0, opacity: 0 }}
      animate={{ x: dir * 252, y: [0, -18, 6], opacity: [0, 1, 1, 0] }}
      transition={{ duration: 0.85, times: [0, 0.15, 0.85, 1], ease: "easeIn" }}
    />
  );
}

/** Bayan's cat flying across the arena (heavy, Dec 20 2026 fix):
 * real cat sprite cut from her cat strip; she releases it and it
 * leaps onto the defender. */
function CatFlight({ from }: { from: Side }) {
  const dir = from === "bottom" ? 1 : -1;
  return (
    <motion.img
      src="/sprites/cat-sprite.png"
      alt=""
      className="pointer-events-none absolute bottom-[42%] z-20 w-20"
      style={{ left: from === "bottom" ? "16%" : "72%", scaleX: dir }}
      initial={{ x: 0, y: 0, opacity: 0 }}
      animate={{ x: dir * 252, y: [0, -46, 4], opacity: [0, 1, 1, 0] }}
      transition={{ duration: 0.8, times: [0, 0.15, 0.85, 1], ease: "easeIn" }}
    />
  );
}

function Arena({
  fx,
  leftColor,
  rightColor,
  banner,
  boss,
  characters,
  arena = "dojo",
}: {
  fx: FightFx;
  leftColor: string;
  rightColor: string;
  banner?: React.ReactNode;
  boss?: BossDef;
  arena?: ArenaId;
  /** Two-player picks; when omitted the classic Alan (bottom) vs Bayan (top). */
  characters?: { bottom?: CharacterId; top?: CharacterId };
}) {
  return (
    <div className="relative flex aspect-[16/10] w-full items-end justify-between overflow-hidden rounded-[2rem] border-4 border-black/30 px-2 pb-3 shadow-[0_10px_0_rgba(0,0,0,0.22),0_24px_40px_rgba(0,0,0,0.3)]">
      <ArenaBackground arena={arena} />
      <div className="pointer-events-none absolute left-3 top-2 z-10 rounded-full bg-black/35 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
        {arenaName(arena)}
      </div>
      {banner && <div className="absolute inset-x-0 top-2 z-10 flex justify-center">{banner}</div>}
      <FighterSlot fx={fx} side="bottom" color={leftColor} character={characters?.bottom} />
      <FighterSlot fx={fx} side="top" color={rightColor} boss={boss} character={characters?.top} />
      {fx.monsters.map((m) => (
        <MonsterRunner key={m.id} from={m.side} />
      ))}
      {fx.steakFlights.map((m) => (
        <SteakFlight key={m.id} from={m.side} />
      ))}
      {fx.clipperFlights.map((m) => (
        <ClipperFlight key={m.id} from={m.side} />
      ))}
      {fx.sleighFlights.map((m) =>
        m.text.startsWith("boss:") ? <BossFlight key={m.id} kind={m.text.slice(5) as BossAttackKind} /> : m.text === "drone" ? <DroneFlight key={m.id} from={m.side} /> : m.text === "scratch" ? <CatFlight key={m.id} from={m.side} /> : <SleighFlight key={m.id} from={m.side} />,
      )}
      <AnimatePresence>
        {fx.vsIntro && (
          <motion.div
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ scale: 0, rotate: -15 }}
              animate={{ scale: [0, 1.4, 1, 1], opacity: [0, 1, 1, 0] }}
              transition={{ duration: 1.2, times: [0, 0.3, 0.7, 1], ease: "easeOut" }}
              className="font-display text-8xl text-red-600"
              style={{ textShadow: "0 4px 0 white, 0 -4px 0 white, 4px 0 0 white, -4px 0 0 white, 0 8px 24px rgba(0,0,0,0.25)" }}
            >
              VS
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function KOOverlay({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 9, delay: 0.25 }}
            className="font-display text-9xl text-[var(--dojo-danger)]"
            style={{ textShadow: "0 4px 0 white, 0 -4px 0 white, 4px 0 0 white, -4px 0 0 white" }}
          >
            K.O.!
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- Shared UI ----------

function HealthBar({ value, max, color, label, rage }: { value: number; max: number; color: string; label: string; rage?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full">
      <div className="heading-pop mb-1 flex justify-between text-base font-bold text-foreground">
        <span>{label}{rage ? " 🔥 RAGE!" : ""}</span>
        <span>
          {Math.max(0, Math.round(value))}/{max}
        </span>
      </div>
      <div className="hp-frame relative h-6 w-full overflow-hidden rounded-full bg-black/40">
        {/* ghost drain: white bar chases the real HP after a hit */}
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-white/85"
          animate={{ width: `${pct}%` }} transition={{ duration: 0.85, delay: 0.38, ease: "easeOut" }} />
        <motion.div
          className={`hp-fill relative h-full rounded-full ${rage ? "animate-pulse shadow-[0_0_18px_rgba(255,60,0,0.95)]" : ""}`}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          style={{ backgroundColor: rage ? "#ff3d00" : color }}
        />
      </div>
    </div>
  );
}

function Stickman({ pose, flipped }: { pose: Pose; flipped?: boolean }) {
  const color = "currentColor";
  const armAngle = pose === "attack" ? -40 : pose === "hit" ? 20 : pose === "block" ? -10 : 0;
  return (
    <svg viewBox="0 0 100 140" className="h-full w-full" preserveAspectRatio="xMidYMax meet" style={{ transform: flipped ? "scaleX(-1)" : undefined }}>
      <circle cx="50" cy="20" r="14" stroke={color} strokeWidth="4" fill="none" />
      <line x1="50" y1="34" x2="50" y2="80" stroke={color} strokeWidth="4" />
      <line x1="50" y1="50" x2={25} y2={50 + armAngle} stroke={color} strokeWidth="4" />
      <line x1="50" y1="50" x2={75} y2={50 + armAngle} stroke={color} strokeWidth="4" />
      <line x1="50" y1="80" x2="30" y2="120" stroke={color} strokeWidth="4" />
      <line x1="50" y1="80" x2="70" y2="120" stroke={color} strokeWidth="4" />
    </svg>
  );
}

function BeltBadge({ wins }: { wins: number }) {
  const belt = getBelt(wins);
  return (
    <div
      className="inline-flex items-center gap-2 rounded-full border-2 border-foreground/20 px-3 py-1 text-sm font-black shadow"
      style={{ backgroundColor: belt.color, color: belt.text }}
    >
      🥋 {belt.name} Belt <span className="opacity-70">• {wins} wins</span>
    </div>
  );
}

/** SF-style SUPER meter: fills dealing AND taking damage, carries
 * between rounds. Full meter = next correct answer is the SUPER.
 * Streak pips + MK combo counter ride along. */
function SuperMeter({ meter, streak, combo }: { meter: number; streak: number; combo: number }) {
  const full = meterFull(meter);
  return (
    <div className="flex w-full max-w-sm items-center gap-2">
      <span className={`font-display text-sm ${full ? "animate-pulse text-[var(--dojo-danger)]" : "text-foreground"}`}>
        {full ? "SUPER READY!" : "SUPER"}
      </span>
      <div className="h-4 flex-1 overflow-hidden rounded-full border-2 border-black/40 bg-black/45">
        <motion.div
          className={`h-full ${full ? "animate-pulse bg-[var(--dojo-danger)]" : "bg-[var(--dojo-accent)]"}`}
          animate={{ width: `${clampMeter(meter)}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className={`h-3 w-3 rounded-full border-2 border-foreground/40 ${i < streak ? "bg-[var(--dojo-accent)]" : "bg-transparent"}`} />
      ))}
      {combo >= 2 && <span className="font-display animate-pulse text-lg text-[var(--dojo-danger)]">{combo} HIT COMBO!</span>}
    </div>
  );
}

function RoundPips({ wins, color }: { wins: number; color: string }) {
  return (
    <div className="flex gap-1">
      {[0, 1].map((i) => (
        <div key={i} className="h-4 w-4 rounded-full border-2 border-black/50" style={{ backgroundColor: i < wins ? color : "transparent" }} />
      ))}
    </div>
  );
}

/** MK/SF announcer banner: ROUND 1 / FIGHT! / K.O.! / PERFECT! */
function RoundBanner({ text }: { text: string | null }) {
  return (
    <AnimatePresence>
      {text && (
        <motion.div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            key={text}
            initial={{ scale: 0.2, rotate: -8 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 240, damping: 11 }}
            className="font-display text-center text-7xl text-[var(--dojo-danger)]"
            style={{ textShadow: "0 4px 0 white, 0 -4px 0 white, 4px 0 0 white, -4px 0 0 white, 0 10px 28px rgba(0,0,0,0.35)" }}
          >
            {text}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function BigButton({
  children,
  onClick,
  variant = "primary",
  disabled,
  small,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "answer" | "p1" | "p2";
  disabled?: boolean;
  small?: boolean;
}) {
  const base = `btn-chunky font-display w-full rounded-3xl ${small ? "px-4 py-3 text-lg" : "px-6 py-4 text-[24px] leading-tight whitespace-nowrap"} transition-transform disabled:opacity-60`;
  const styles: Record<string, string> = {
    primary: "bg-[var(--dojo-primary)] text-[var(--dojo-primary-foreground)]",
    secondary:
      "bg-[var(--dojo-secondary)] text-[var(--dojo-secondary-foreground)] border-4 border-[var(--dojo-primary)]",
    answer: "bg-[var(--dojo-accent)] text-[var(--dojo-accent-foreground)]",
    p1: "bg-sky-500 text-white",
    p2: "bg-pink-500 text-white",
  };
  return (
    <button
      type="button"
      onClick={() => {
        sfx.click();
        onClick?.();
      }}
      disabled={disabled}
      className={`${base} ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

function PunchPicker({ onPick, title, heavy, light, medium }: { onPick: (p: PunchKind) => void; title: string; heavy?: { label: string; emoji: string }; light?: { label: string; emoji: string }; medium?: { label: string; emoji: string } }) {
  return (
    <div className="card-pop flex w-full flex-col gap-2 rounded-[2rem] p-3">
      <div className="font-display text-center text-xl text-[var(--dojo-primary)]">{title}</div>
      <div className="grid grid-cols-3 gap-2">
      {(Object.keys(PUNCHES) as PunchKind[]).map((k) => {
        const p = k === "heavy" && heavy ? { ...PUNCHES[k], ...heavy } : k === "light" && light ? { ...PUNCHES[k], ...light } : k === "medium" && medium ? { ...PUNCHES[k], ...medium } : PUNCHES[k];
        return (
          <button
            key={k}
            type="button"
            onClick={() => {
              sfx.click();
              onPick(k);
            }}
            className={`btn-chunky flex min-w-0 flex-col items-center gap-1 rounded-3xl px-2 py-3 text-center transition-transform ${
              k === "light"
                ? "bg-[var(--dojo-secondary)] text-[var(--dojo-secondary-foreground)]"
                : k === "medium"
                  ? "bg-[var(--dojo-accent)] text-[var(--dojo-accent-foreground)]"
                  : "bg-[var(--dojo-danger)] text-[var(--dojo-primary-foreground)]"
            }`}
          >
            <span className="text-3xl leading-none">{p.emoji}</span>
            <span className="font-display text-[15px] leading-tight">{p.label}</span>
            <span className="text-[11px] font-bold leading-tight">
              Hit -{p.damage}
              <br />
              {p.risk}
            </span>
          </button>
        );
      })}
      </div>
    </div>
  );
}

function QuestionCard({
  question,
  options,
  timeRemaining,
  timerTotal,
  timerColor,
  onAnswer,
  disabled,
  answerVariant = "answer",
  headerText,
  flash,
}: {
  question: Question;
  options: AnswerOption[];
  timeRemaining: number;
  timerTotal: number | null;
  timerColor: string;
  onAnswer: (v: AnswerOption) => void;
  disabled?: boolean;
  answerVariant?: "answer" | "p1" | "p2";
  headerText?: string;
  flash?: string | null;
}) {
  const timerPct = timerTotal ? (timeRemaining / timerTotal) * 100 : 0;
  const isFastWindow =
    timerTotal == null ? timeRemaining <= FAST_ANSWER_THRESHOLD : timerTotal - timeRemaining <= FAST_ANSWER_THRESHOLD;
  return (
    <div className="card-pop relative flex w-full flex-col items-center gap-2 rounded-[2rem] p-3">
      <AnimatePresence>
        {flash && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="font-display absolute inset-0 z-10 flex items-center justify-center rounded-[2rem] bg-[var(--dojo-accent)]/95 px-2 text-center text-3xl text-[var(--dojo-accent-foreground)]"
          >
            {flash}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="w-full">
        {timerTotal != null ? (
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full transition-all" style={{ width: `${timerPct}%`, backgroundColor: timerColor }} />
          </div>
        ) : (
          <div className="text-center text-xs font-black text-[var(--dojo-accent)]">🐢 No timer — take your time!</div>
        )}
        <div className="mt-1 text-center text-xs font-bold text-foreground/70">
          {timerTotal != null && `${timeRemaining.toFixed(1)}s`}
          {isFastWindow && !disabled ? " • ⚡ FAST!" : ""}
          {headerText ? ` • ${headerText}` : ""}
        </div>
      </div>
      {question.flagIso && (
        <motion.img
          key={question.flagIso}
          src={flagSrc(question.flagIso)}
          alt="Flag to guess"
          initial={{ rotateY: 70, scale: 0.8 }}
          animate={{ rotateY: [70, -8, 0], scale: 1, rotate: [0, -1.5, 1.5, 0] }}
          transition={{ duration: 0.7 }}
          className="h-28 w-40 rounded-xl border-4 border-black/25 object-cover shadow-[0_6px_0_rgba(0,0,0,0.2)]"
        />
      )}
      <div className={`font-display heading-pop text-[var(--dojo-primary)] ${question.flagIso ? "text-3xl" : "text-5xl"}`}>
        {question.prompt ?? `${question.a} ${question.operator} ${question.b} = ?`}
      </div>
      <div className={`grid w-full gap-2 ${question.optionsText ? "grid-cols-2" : "grid-cols-3"}`}>
        {options.map((opt) => (
          <BigButton key={opt} variant={answerVariant} onClick={() => onAnswer(opt)} disabled={disabled}>
            {opt}
          </BigButton>
        ))}
      </div>
    </div>
  );
}

/** Shared round state: punch choice -> timed question -> resolve. */
function useRound() {
  const [phase, setPhase] = useState<"intro" | "choose" | "question" | "resolving" | "ko">("choose");
  const [punch, setPunch] = useState<PunchKind>("medium");
  const [question, setQuestion] = useState<Question>(() => generateQuestion(1));
  const [options, setOptions] = useState<AnswerOption[]>([]);
  const [timeRemaining, setTimeRemaining] = useState(QUESTION_TIME);
  const [timerTotal, setTimerTotal] = useState<number | null>(QUESTION_TIME);
  const startRef = useRef(Date.now());
  const timeoutRef = useRef<() => void>(() => {});

  const begin = (p: PunchKind, level: number, custom?: { q: Question; timerSec: number | null }, timerBonusSec = 0) => {
    const q = custom?.q ?? generateQuestion(level + PUNCHES[p].levelShift);
    const total = custom ? custom.timerSec : Math.max(6, questionTime(q.level) + timerBonusSec);
    setPunch(p);
    setQuestion(q);
    setOptions(generateOptions(q.correctAnswer, q));
    setTimerTotal(total);
    setTimeRemaining(total ?? 0);
    startRef.current = Date.now();
    setPhase("question");
  };

  useEffect(() => {
    if (phase !== "question") return;
    const id = setInterval(() => {
      const elapsed = (Date.now() - startRef.current) / 1000;
      if (timerTotal == null) {
        setTimeRemaining(elapsed); // count up, no timeout
      } else {
        const remaining = timerTotal - elapsed;
        if (remaining <= 0) {
          setTimeRemaining(0);
          timeoutRef.current();
        } else setTimeRemaining(remaining);
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, question, timerTotal]);

  const elapsed = () => (Date.now() - startRef.current) / 1000;
  return { phase, setPhase, punch, question, options, timeRemaining, timerTotal, begin, elapsed, timeoutRef };
}

function useMounted() {
  const ref = useRef(true);
  useEffect(() => {
    ref.current = true;
    return () => {
      ref.current = false;
    };
  }, []);
  return ref;
}

// ---------- Screen transition wrapper ----------
function ScreenFade({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <motion.div
      key={id}
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -40 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

// ---------- Home ----------

/** Idle sprite normalized to one visual height: Bayan/Luca strips are
 * built at 320px vs 255px for the boys, so they looked giant next to
 * Alan on the home screen and in the picker (Dec 15 2026 video). */
function HeroSprite({ character, mirrored }: { character: CharacterId; mirrored?: boolean }) {
  return (
    <div className="flex h-full w-full items-end justify-center overflow-hidden">
      <div className="h-full w-full">
        <IdleSprite character={character} mirrored={mirrored} />
      </div>
    </div>
  );
}


/** Tombstone Monster Lottie (LottieFiles free, Lottie Simple License —
 * commercial use, no credit required), the one animation Nurlan liked.
 * Loaded lazily so lottie-web stays out of the first paint. */
function TombstoneMonster() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let anim: { destroy: () => void } | undefined;
    let cancelled = false;
    import("lottie-web/build/player/lottie_light").then(async (mod) => {
      const data = await fetch("/lottie/tombstone-monster.json").then((r) => r.json());
      if (cancelled || !ref.current) return;
      anim = mod.default.loadAnimation({
        container: ref.current, renderer: "svg", loop: true, autoplay: true, animationData: data,
      });
    }).catch(() => {});
    return () => { cancelled = true; anim?.destroy(); };
  }, []);
  return <span ref={ref} aria-hidden className="block h-[104px] w-[104px] shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,.35)]" />;
}

/** Compact mode carousel (Dec 23 2026, Nurlan: no long rectangles,
 * no cheap icons). Short centered pill, premium typography; Boss
 * Campaign gets the big Tombstone Monster beside stacked text. */
function ModeCarousel({
  items, index, onIndex, onLaunch, variant,
}: {
  items: { id: string; label: string }[];
  index: number;
  onIndex: (i: number) => void;
  onLaunch: () => void;
  variant: "primary" | "p1";
}) {
  const touchX = useRef<number | null>(null);
  const item = items[index];
  const move = (d: number) => { sfx.click(); onIndex((index + d + items.length) % items.length); };
  const isBoss = item.id === "boss";
  return (
    <div className="flex w-full max-w-sm flex-col items-center">
      <div
        className="flex items-center gap-2"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
        }}
      >
        <button type="button" aria-label="Previous mode" onClick={() => move(-1)}
          className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/85 text-3xl text-[var(--dojo-primary)] shadow-[0_4px_0_rgba(0,0,0,.22),0_10px_18px_rgba(0,0,0,.18)] transition-transform active:scale-90">‹</button>
        <button type="button" onClick={() => { sfx.click(); onLaunch(); }} aria-label={item.label}
          className={`relative overflow-hidden rounded-full text-white transition-transform active:scale-[.97] ${isBoss ? "py-1 pl-1 pr-7" : "px-9 py-3.5"}`}
          style={{
            background: variant === "primary"
              ? "linear-gradient(180deg,#ff7a59 0%,#f43f3f 45%,#c81e2b 100%)"
              : "linear-gradient(180deg,#38bdf8 0%,#0284c7 55%,#075985 100%)",
            boxShadow: "0 6px 0 rgba(0,0,0,.28), 0 18px 28px rgba(0,0,0,.28), inset 0 2px 0 rgba(255,255,255,.55), inset 0 -8px 14px rgba(0,0,0,.18)",
          }}>
          <span aria-hidden className="pointer-events-none absolute inset-x-6 top-1 h-1/3 rounded-full bg-white/25 blur-[2px]" />
          <AnimatePresence mode="wait">
            <motion.span key={item.id}
              initial={{ x: 46, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -46, opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 28 }}
              className="relative flex items-center justify-center gap-1 whitespace-nowrap">
              {isBoss ? (
                <>
                  <TombstoneMonster />
                  <span className="font-display text-left leading-[0.95]" style={{ textShadow: "0 3px 0 rgba(0,0,0,.35)" }}>
                    <span className="block text-[34px] tracking-wide">BOSS</span>
                    <span className="block text-[21px] tracking-[0.14em]">CAMPAIGN</span>
                  </span>
                </>
              ) : (
                <span className="font-display text-[27px] tracking-wide" style={{ textShadow: "0 3px 0 rgba(0,0,0,.35)" }}>{item.label}</span>
              )}
            </motion.span>
          </AnimatePresence>
        </button>
        <button type="button" aria-label="Next mode" onClick={() => move(1)}
          className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/85 text-3xl text-[var(--dojo-primary)] shadow-[0_4px_0_rgba(0,0,0,.22),0_10px_18px_rgba(0,0,0,.18)] transition-transform active:scale-90">›</button>
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {items.map((it, i) => (
          <button key={it.id} type="button" aria-label={`Show ${it.label}`} onClick={() => onIndex(i)} className={`h-2.5 rounded-full transition-all ${i === index ? "w-7 bg-[var(--dojo-primary)]" : "w-2.5 bg-black/25"}`} />
        ))}
      </div>
    </div>
  );
}

function HomeScreen({
  wins, grade, onGrade, subject, onSubject, onPlay, onTwoPlayer, onTrain, onCampaign, onSchoolTest, onSettings,
}: {
  wins: number;
  grade: Grade;
  onGrade: (g: Grade) => void;
  subject: Subject;
  onSubject: (s: Subject) => void;
  onPlay: () => void;
  onTwoPlayer: () => void;
  onTrain: () => void;
  onCampaign: () => void;
  onSchoolTest: () => void;
  onSettings: () => void;
}) {
  const [battleIdx, setBattleIdx] = useState(0);
  const [learnIdx, setLearnIdx] = useState(0);
  const [showTrophy, setShowTrophy] = useState(false);
  // Selection animation (Google Flow, Dec 24 2026): plays ONCE only when
  // the user taps Math (Bayan) or Flags (Alan). No autoplay on load,
  // no loop — idle sprites otherwise.
  const [selectAnim, setSelectAnim] = useState<{ who: "alan" | "bayan"; nonce: number } | null>(null);
  const pickSubject = (id: Subject) => {
    onSubject(id);
    setSelectAnim({ who: id === "flags" ? "alan" : "bayan", nonce: Date.now() });
  };
  // Parallax home (Dec 24 2026): layered depths move on pointer/touch
  // tilt + gentle idle sway. rAF lerp, transform-only (60fps, no layout).
  const parallaxRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = parallaxRoot.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layers = Array.from(root.querySelectorAll<HTMLElement>("[data-parallax]"));
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    };
    const onLeave = () => { tx = 0; ty = 0; };
    const tick = (t: number) => {
      const swayX = Math.sin(t / 2600) * 0.35;
      const swayY = Math.cos(t / 3400) * 0.22;
      cx += (tx + swayX - cx) * 0.06;
      cy += (ty + swayY - cy) * 0.06;
      for (const el of layers) {
        const d = Number(el.dataset.parallax || 0);
        el.style.transform = `translate3d(${(-cx * d).toFixed(2)}px, ${(-cy * d * 0.6).toFixed(2)}px, 0)`;
      }
      raf = requestAnimationFrame(tick);
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); root.removeEventListener("pointermove", onMove); root.removeEventListener("pointerleave", onLeave); };
  }, []);
  const battleItems = [
    { id: "1p", label: "1P Battle" },
    { id: "2p", label: "2P Battle" },
    ...(ONLINE_ENABLED ? [{ id: "online", label: "Online Battle" }] : []),
  ];
  const learnItems = [
    { id: "boss", label: "Boss Campaign" },
    { id: "school", label: "School Test" },
    { id: "training", label: "Training" },
  ];
  const launchBattle = () => {
    const id = battleItems[battleIdx].id;
    if (id === "1p") onPlay();
    else if (id === "2p") onTwoPlayer();
    else window.location.href = `/online?subject=${subject}&grade=${grade}`;
  };
  const launchLearn = () => {
    const id = learnItems[learnIdx].id;
    if (id === "boss") onCampaign();
    else if (id === "school") onSchoolTest();
    else onTrain();
  };
  return (
    <div ref={parallaxRoot} className="screen-bg relative flex min-h-dvh flex-col items-center justify-center gap-4 overflow-x-clip px-4" style={{ paddingTop: "max(3.5rem, env(safe-area-inset-top))", paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}>
      {/* Parallax decor layers: far symbols, mid clouds/hills */}
      <div aria-hidden data-parallax="6" className="pointer-events-none absolute -inset-6 z-0 select-none">
        {(subject === "flags" ? ["🌍","🚩","🧭","🌐","⭐","🗺️"] : ["➕","✖️","➗","❓","⭐","🔢"]).map((g, i) => (
          <span key={i} className="absolute text-4xl opacity-25" style={{ left: `${8 + i * 16}%`, top: `${6 + (i % 3) * 14}%` }}>{g}</span>
        ))}
      </div>
      <div aria-hidden data-parallax="12" className="pointer-events-none absolute -inset-8 z-0 select-none">
        <div className="absolute -left-10 top-24 h-24 w-56 rounded-full bg-white/50 blur-[2px]" />
        <div className="absolute -right-12 top-44 h-28 w-64 rounded-full bg-white/45 blur-[2px]" />
        <div className="absolute -left-16 bottom-10 h-40 w-72 rounded-[100%] bg-emerald-300/35" />
        <div className="absolute -right-16 bottom-24 h-36 w-72 rounded-[100%] bg-amber-300/35" />
      </div>
      <button type="button" aria-label="Settings" onClick={onSettings} className="card-pop absolute left-4 top-4 z-30 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl transition-transform active:scale-90">⚙️</button>
      <button type="button" aria-label="Trophies and belt" onClick={() => setShowTrophy((v) => !v)} className="card-pop absolute right-4 top-4 z-30 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl transition-transform active:scale-90">🏆</button>

      {/* Logo with Alan and Bayan on the sides */}
      <div className="relative z-10 flex w-full max-w-sm items-end justify-center pt-8">
        <div data-parallax="16" className="relative h-28 w-24 shrink-0 will-change-transform">
          {selectAnim?.who === "alan" ? (
            <video key={selectAnim.nonce} src="/selection/alan-select.webm" autoPlay muted playsInline
              onEnded={() => setSelectAnim(null)} aria-hidden
              className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-44 w-44 max-w-none -translate-x-[38%]" />
          ) : (
            <img src="/selection/alan-select-poster.png" alt="Alan" className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-44 w-44 max-w-none -translate-x-[38%]" />
          )}
        </div>
        <div data-parallax="9" className="flex flex-col items-center will-change-transform">
          <h1 className="font-display title-pop text-center text-[44px] leading-[0.95]">
            Brain Brawl
            <br />
            Kids
          </h1>
          <p className="heading-pop mt-1 text-center text-base font-semibold text-foreground/80">Pick a punch. Solve it. Strike!</p>
        </div>
        <div data-parallax="16" className="relative h-28 w-24 shrink-0 will-change-transform">
          {selectAnim?.who === "bayan" ? (
            <video key={selectAnim.nonce} src="/selection/bayan-select.webm" autoPlay muted playsInline
              onEnded={() => setSelectAnim(null)} aria-hidden
              className="pointer-events-none absolute -bottom-[2px] left-1/2 z-20 h-[192px] w-[192px] max-w-none -translate-x-[73%]" />
          ) : (
            <img src="/selection/bayan-select-poster.png" alt="Bayan" className="pointer-events-none absolute -bottom-[2px] left-1/2 z-20 h-[192px] w-[192px] max-w-none -translate-x-[73%]" />
          )}
        </div>
      </div>

      {/* Belt badge in normal flow (Dec 24 2026 catch): the old absolute
          popover overlapped the title and Bayan. */}
      {showTrophy && (
        <div className="card-pop -mt-1 flex items-center gap-2 rounded-full px-3 py-1.5">
          <BeltBadge wins={wins} />
          <div className="text-sm font-bold">{wins} wins</div>
        </div>
      )}

      {/* Grade 1-8, one row */}
      <div data-parallax="3" className="card-pop relative z-10 w-full max-w-sm rounded-[2rem] px-3 py-2.5 will-change-transform">
        <div className="font-display text-center text-lg leading-tight text-[var(--dojo-primary)]">Grade</div>
        <div className="mt-1.5 grid grid-cols-8 gap-1">
          {GRADES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onGrade(g)}
              aria-pressed={grade === g}
              aria-label={`Grade ${g}: ${GRADE_TOPICS[g]}`}
              className={`font-display rounded-xl py-2 text-xl transition-transform active:scale-90 ${grade === g ? "bg-[var(--dojo-accent)] text-[var(--dojo-accent-foreground)]" : "bg-white/50 text-foreground/60"}`}
              style={grade === g ? { boxShadow: "0 4px 0 rgba(0,0,0,0.25)" } : undefined}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="mt-1 text-center text-xs font-bold text-foreground/60">{subject === "flags" ? "Flags of the world" : GRADE_TOPICS[grade]}</div>
      </div>

      {/* Subject: Math / Flags */}
      <div data-parallax="4" className="card-pop relative z-10 grid w-full max-w-sm grid-cols-2 gap-1.5 rounded-[2rem] p-2 will-change-transform" role="tablist" aria-label="Subject">
        {([["math", "🔢 Math"], ["flags", "🌍 Flags"]] as [Subject, string][]).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subject === id}
            onClick={() => pickSubject(id)}
            className={`font-display rounded-2xl px-2 py-2.5 text-xl transition-transform active:scale-95 ${subject === id ? "bg-[var(--dojo-primary)] text-white" : "bg-white/50 text-foreground/60"}`}
            style={subject === id ? { boxShadow: "0 5px 0 rgba(0,0,0,0.25)" } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      <div data-parallax="5" className="relative z-10 flex w-full justify-center will-change-transform"><ModeCarousel items={battleItems} index={battleIdx} onIndex={setBattleIdx} onLaunch={launchBattle} variant="primary" /></div>
      <div data-parallax="6" className="relative z-10 flex w-full justify-center will-change-transform"><ModeCarousel items={learnItems} index={learnIdx} onIndex={setLearnIdx} onLaunch={launchLearn} variant="p1" /></div>
    </div>
  );
}

/** Pre-battle: fighter / opponent / arena choice lives here now,
 * not on the home screen (Dec 23 2026 simplification). */
function PreBattleScreen({
  character, onCharacter, opponent, onOpponent, arena, onArena, onFight, onBack,
}: {
  character: CharacterId;
  onCharacter: (c: CharacterId) => void;
  opponent: OpponentChoice;
  onOpponent: (c: OpponentChoice) => void;
  arena: ArenaId;
  onArena: (a: ArenaId) => void;
  onFight: () => void;
  onBack: () => void;
}) {
  const [pickTab, setPickTab] = useState<"you" | "opponent">("you");
  return (
    <div className="screen-bg flex min-h-screen flex-col items-center gap-4 px-4 py-6">
      <h1 className="font-display title-pop pt-2 text-center text-5xl">Get Ready!</h1>
      {/* Hero face-off inside the chosen arena */}
      <div className="relative flex aspect-[16/8] w-full max-w-sm items-end justify-center gap-6 overflow-hidden rounded-[2rem] border-4 border-black/30 pb-2 shadow-[0_10px_0_rgba(0,0,0,0.22),0_24px_40px_rgba(0,0,0,0.3)]">
        <ArenaBackground arena={arena} />
        <motion.div className="relative z-10 h-32 w-[120px]" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.2 }}>
          <HeroSprite character={character} />
        </motion.div>
        <div className="font-display relative z-10 self-center text-5xl text-red-600" style={{ textShadow: "0 3px 0 white, 0 6px 14px rgba(0,0,0,0.35)" }}>
          VS
        </div>
        <motion.div
          className="relative z-10 h-32 w-[120px]"
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 1.2, delay: 0.6 }}
        >
          {opponent === "random" ? (
            <div className="flex h-full items-center justify-center text-7xl font-black text-white drop-shadow-[0_4px_0_rgba(0,0,0,0.35)]">?</div>
          ) : (
            <HeroSprite character={opponent} mirrored />
          )}
        </motion.div>
      </div>

      <div className="card-pop w-full max-w-sm rounded-[2rem] p-3">
        <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="Pick fighters">
          <button
            type="button"
            role="tab"
            aria-selected={pickTab === "you"}
            onClick={() => setPickTab("you")}
            className={`font-display rounded-2xl px-2 py-2 text-base transition-transform active:scale-95 ${pickTab === "you" ? "bg-[var(--dojo-primary)] text-white" : "bg-white/50 text-foreground/60"}`}
            style={pickTab === "you" ? { boxShadow: "0 5px 0 rgba(0,0,0,0.25)" } : undefined}
          >
            You: {CHARACTER_NAMES[character]}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pickTab === "opponent"}
            onClick={() => setPickTab("opponent")}
            className={`font-display rounded-2xl px-2 py-2 text-base transition-transform active:scale-95 ${pickTab === "opponent" ? "bg-[var(--dojo-danger)] text-white" : "bg-white/50 text-foreground/60"}`}
            style={pickTab === "opponent" ? { boxShadow: "0 5px 0 rgba(0,0,0,0.25)" } : undefined}
          >
            Opponent: {opponent === "random" ? "Random" : CHARACTER_NAMES[opponent]}
          </button>
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {pickTab === "opponent" && (
            <button
              type="button"
              onClick={() => onOpponent("random")}
              aria-pressed={opponent === "random"}
              className={`flex flex-col items-center justify-center rounded-2xl px-0.5 py-1 transition-transform active:scale-95 ${opponent === "random" ? "bg-white" : "bg-white/40 opacity-75"}`}
              style={opponent === "random" ? { boxShadow: "0 0 0 4px var(--dojo-danger), 0 5px 0 rgba(0,0,0,0.25)" } : undefined}
            >
              <div className="flex h-14 w-12 items-center justify-center text-4xl">🎲</div>
              <div className="text-xs font-bold">Random</div>
            </button>
          )}
          {ALL_FIGHTERS.map((c) => {
            const selected = pickTab === "you" ? character === c : opponent === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={selected}
                onClick={() => (pickTab === "you" ? onCharacter(c) : onOpponent(c))}
                className={`flex flex-col items-center rounded-2xl px-0.5 py-1 transition-transform active:scale-95 ${selected ? "bg-white" : "bg-white/40 opacity-75"}`}
                style={selected ? { boxShadow: `0 0 0 4px ${CHARACTER_THEME[c].color}, 0 5px 0 rgba(0,0,0,0.25)` } : undefined}
              >
                <div className="h-14 w-12">
                  <HeroSprite character={c} mirrored={pickTab === "opponent"} />
                </div>
                <div className="text-xs font-bold">{CHARACTER_NAMES[c]}</div>
              </button>
            );
          })}
        </div>
        <div className="font-display mt-3 text-center text-xl text-[var(--dojo-primary)]">Arena</div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {ARENAS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onArena(a.id)}
              className={`overflow-hidden rounded-2xl transition-transform active:scale-95 ${arena === a.id ? "" : "opacity-70"}`}
              style={arena === a.id ? { boxShadow: "0 0 0 4px var(--dojo-accent), 0 5px 0 rgba(0,0,0,0.25)" } : undefined}
            >
              <div className="aspect-[16/9] w-full">
                <ArenaThumb arena={a.id} />
              </div>
              <div className="bg-white/90 py-0.5 text-[11px] font-bold leading-tight">{a.name}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3 pb-2">
        <BigButton onClick={onFight} variant="primary">🥊 FIGHT!</BigButton>
        <BigButton onClick={onBack} variant="secondary" small>← Back</BigButton>
      </div>
    </div>
  );
}

// ---------- Single Battle ----------

function BattleScreen({
  level,
  wins,
  character = "alan",
  opponent = "bayan",
  onVictory,
  onDefeat,
  onHome,
  boss,
  arena = "dojo",
  grade = DEFAULT_GRADE,
  subject = "math",
}: {
  subject?: Subject;
  level: number;
  wins: number;
  character?: CharacterId;
  /** Single-battle NPC fighter chosen on home (campaign uses boss). */
  opponent?: CharacterId;
  arena?: ArenaId;
  /** School grade 1-8: math + NPC strength. Campaign bosses ignore it. */
  grade?: Grade;
  onVictory: () => void;
  onDefeat: () => void;
  onHome: () => void;
  /** Campaign boss. When set: questions/timer/HP come from the boss def,
   * and the fight is a single round (boss HP is the whole match). */
  boss?: BossDef;
}) {
  const difficulty: GradeProfile = gradeProfile(grade);
  const maxPlayer = boss ? START_PLAYER_HEALTH : ROUND_PLAYER_HP;
  const maxNpc = boss?.hp ?? difficulty.npcHp;
  const [playerHealth, setPlayerHealth] = useState(maxPlayer);
  const [npcHealth, setNpcHealth] = useState(maxNpc);
  const [streak, setStreak] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const [pendingSuper, setPendingSuper] = useState<{ q: Question; options: AnswerOption[]; left: number } | null>(null);
  // Classic fighting mechanics (SF/MK/Tekken, Dec 21 2026)
  const [roundNum, setRoundNum] = useState(1);
  const [roundWins, setRoundWins] = useState({ me: 0, npc: 0 });
  const [meter, setMeter] = useState(0);
  const [npcMeter, setNpcMeter] = useState(0);
  const [combo, setCombo] = useState(0);
  const [clock, setClock] = useState(ROUND_TIME_SEC);
  const [banner, setBanner] = useState<string | null>(null);
  const firstHitRef = useRef(false);
  const lastPunchRef = useRef<{ punch: PunchKind | null; count: number }>({ punch: null, count: 0 });
  const round = useRound();
  const fx = useFightFx();
  const mounted = useMounted();

  const introPlayed = useRef(false);
  useEffect(() => {
    if (introPlayed.current) return;
    introPlayed.current = true;
    let alive = true;
    void (async () => {
      round.setPhase("intro");
      const src = CHARACTERS[character].intro?.src;
      if (src) await waitForImage(src);
      if (!alive) return;
      fx.showVsIntro();
      void fx.play("bottom", "intro");
      setBanner(boss ? boss.intro : "ROUND 1");
      await wait(1400);
      if (!alive) return;
      {
        setBanner("FIGHT!");
        await wait(650);
        if (!alive) return;
      }
      setBanner(null);
      round.setPhase("choose");
    })();
    return () => {
      alive = false;
      // StrictMode remount: allow the re-run effect to play the intro,
      // otherwise the battle hangs in phase "intro" forever.
      introPlayed.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Start the next round of a best-of-3: HP/combo/clock reset,
   * SUPER meter carries over (SF), hair stages persist. */
  const nextRound = async (newWins: { me: number; npc: number }, perfect: boolean, draw: boolean) => {
    const nextNum = draw ? roundNum : roundNum + 1;
    if (!draw) setRoundNum(nextNum);
    setBanner(perfect ? "PERFECT!" : draw ? "DRAW!" : roundLabel(nextNum, newWins.me, newWins.npc));
    round.setPhase("intro");
    await wait(1300);
    if (!mounted.current) return;
    fx.resetRound();
    setPlayerHealth(maxPlayer);
    setNpcHealth(maxNpc);
    setStreak(0);
    setCombo(0);
    setClock(ROUND_TIME_SEC);
    firstHitRef.current = false;
    lastPunchRef.current = { punch: null, count: 0 };
    setBanner("FIGHT!");
    await wait(650);
    if (!mounted.current) return;
    setBanner(null);
    round.setPhase("choose");
  };

  /** A round ended. Returns true when the match is over. */
  const endRound = async (winner: "me" | "npc" | "draw", winnerHp: number, koSide: Side | null): Promise<boolean> => {
    if (koSide) {
      round.setPhase("ko");
      setBanner("K.O.!");
      await fx.knockOut(koSide);
      setBanner(null);
    }
    if (boss) return true;
    const newWins = { ...roundWins };
    if (winner === "me") newWins.me += 1;
    if (winner === "npc") newWins.npc += 1;
    setRoundWins(newWins);
    const perfect = winner !== "draw" && isPerfect(winnerHp, winner === "me" ? maxPlayer : maxNpc);
    if (newWins.me >= ROUNDS_TO_WIN || newWins.npc >= ROUNDS_TO_WIN) {
      if (perfect) {
        setBanner("PERFECT!");
        await wait(1100);
        setBanner(null);
      }
      return true;
    }
    if (winner === "me") void fx.play("bottom", "victory");
    await nextRound(newWins, perfect, winner === "draw");
    return false;
  };

  const matchOver = async (won: boolean) => {
    if (won) sfx.victory();
    else sfx.defeat();
    if (won) void fx.play("bottom", "victory");
    else if (boss) void fx.play("top", "victory");
    await wait(1300);
    if (!mounted.current) return;
    if (won) onVictory();
    else onDefeat();
  };

  // 99s round clock (SF): runs while choosing/answering, pauses during
  // animations and the super block problem. Time over = HP decision.
  const timeOverRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (boss || (round.phase !== "choose" && round.phase !== "question") || pendingSuper) return;
    const id = setInterval(() => setClock((c) => Math.max(0, c - 0.1)), 100);
    return () => clearInterval(id);
  }, [boss, round.phase, pendingSuper]);
  useEffect(() => {
    if (!boss && clock <= 0 && (round.phase === "choose" || round.phase === "question")) timeOverRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock]);
  timeOverRef.current = () => {
    void (async () => {
      round.setPhase("resolving");
      setBanner("TIME UP!");
      await wait(1100);
      if (!mounted.current) return;
      setBanner(null);
      const w = timeOverWinner(playerHealth, maxPlayer, npcHealth, maxNpc);
      const over = await endRound(w === "a" ? "me" : w === "b" ? "npc" : "draw", w === "a" ? playerHealth : npcHealth, null);
      if (over) await matchOver(w === "a");
    })();
  };

  /** Resolve a pending SUPER after its block problem: correct answer
   * lands the super, wrong/timeout = boss funny-blocks it (chip
   * damage + meter refund, so Kai/Rex are never a total loss). */
  const resolveSuper = async (landed: boolean) => {
    if (!pendingSuper) return;
    setPendingSuper(null);
    const block = superBlockFor(character);
    let npc = npcHealth;
    let me = playerHealth;
    if (landed) {
      playUltimateAnimation();
      playHitAnimation("npc");
      sfx.punch(true);
      npc -= ULTIMATE_DAMAGE;
      setNpcHealth(npc);
      setNpcMeter((m) => clampMeter(m + (boss ? meterGainTaking(ULTIMATE_DAMAGE) : scaledNpcMeterGain(meterGainTaking(ULTIMATE_DAMAGE), difficulty))));
      await fx.strike("bottom", `-${ULTIMATE_DAMAGE}`, true, "super", "hit", effectFor(character));
      setFlash("⚡ ULTIMATE STRIKE! ⚡");
    } else if (block) {
      sfx.whoosh();
      npc -= CHIP_SUPER_BLOCKED;
      setNpcHealth(npc);
      setMeter(30); // meter refund: blocked super is not a total loss
      await fx.funnyBlock("bottom", block.prop);
      setFlash(`${block.label} Chip -${CHIP_SUPER_BLOCKED}!`);
      if (boss && npc > 0) {
        // Wrong super-block answer vs a boss: boss still gets its turn.
        await wait(650);
        if (!mounted.current) return;
        const atk = pickBossAttack(boss, "medium");
        me -= 15;
        setPlayerHealth(me);
        setMeter((m) => clampMeter(m + meterGainTaking(15)));
        sfx.punch(false);
        await fx.strike("top", "-15", true, "kick", "hit", atk.kind);
        setFlash(`${boss.name}: ${atk.name}! -15`);
      }
    }
    await wait(800);
    if (!mounted.current) return;
    setFlash(null);
    if (npc <= 0 || me <= 0) {
      const won = npc <= 0;
      const over = await endRound(won ? "me" : "npc", won ? me : npc, won ? "top" : "bottom");
      if (over) await matchOver(won);
    } else {
      await fx.breakIce("top");
      await fx.breakIce("bottom");
      round.setPhase("choose");
    }
  };
  const resolveSuperRef = useRef(resolveSuper);
  resolveSuperRef.current = resolveSuper;
  useEffect(() => {
    if (!pendingSuper) return;
    if (pendingSuper.left <= 0) {
      void resolveSuperRef.current(false);
      return;
    }
    const id = setTimeout(() => setPendingSuper((p) => (p ? { ...p, left: p.left - 0.1 } : p)), 100);
    return () => clearTimeout(id);
  }, [pendingSuper]);

  const finish = async (correct: boolean, timedOut = false) => {
    if (round.phase !== "question") return;
    round.setPhase("resolving");
    const r = resolveRound(round.punch, correct, round.elapsed(), streak, "player1", character);
    // Full SUPER meter: next correct answer unleashes the SUPER (SF),
    // in addition to the 3-in-a-row streak trigger.
    if (correct && !r.ultimate && meterFull(meter)) {
      r.ultimate = true;
      r.damage = ULTIMATE_DAMAGE;
      r.newStreak = 0;
      r.label = "⚡ SUPER METER FULL — ULTIMATE STRIKE! ⚡";
    }
    // SUPER wind-up: freeze and pose the block problem first.
    if (r.hit && r.ultimate && superBlockFor(character) && wins >= SUPER_UNLOCK_WINS) {
      setStreak(r.newStreak);
      setMeter(0);
      setCombo((c) => c + 1);
      playUltimateAnimation();
      setFlash("⚡ SUPER! Solve to land it before the funny block!");
      void fx.play("bottom", "charge");
      await wait(1100);
      if (!mounted.current) return;
      setFlash(null);
      const q = subject === "flags" ? makeSubjectQuestion(subject, grade, 1, true) : boss ? boss.gen() : generateGradeQuestion(grade, 1);
      setPendingSuper({ q, options: generateOptions(q.correctAnswer, q), left: boss ? SUPER_BLOCK_SECONDS : Math.max(8, difficulty.questionSec) });
      return;
    }
    setStreak(r.newStreak);
    let npc = npcHealth;
    let me = playerHealth;
    if (r.hit && !r.ultimate && round.punch === "heavy" && character === "alan" && opponent === "bayan" && !boss && Math.random() < difficulty.racketChance) {
      // Bayan NPC sometimes defends herself with the tennis racket.
      // Grade scales both (G5 = 25% / -16).
      sfx.whoosh();
      me -= difficulty.racketDamage;
      setPlayerHealth(me);
      setCombo(0);
      setMeter((m) => clampMeter(m + meterGainTaking(difficulty.racketDamage)));
      await fx.clipperDeflect("bottom");
      setFlash(`🎾 Bayan smashes the clipper back into Alan's face! -${difficulty.racketDamage}`);
      await wait(650);
      if (!mounted.current) return;
      setFlash(null);
      if (me <= 0) {
        const over = await endRound("npc", npc, "bottom");
        if (over) await matchOver(false);
      } else { await fx.breakIce("bottom"); round.setPhase("choose"); }
      return;
    }
    if (r.hit) {
      const newCombo = combo + 1;
      setCombo(newCombo);
      const same = lastPunchRef.current.punch === round.punch ? lastPunchRef.current.count + 1 : 1;
      lastPunchRef.current = { punch: round.punch, count: same };
      const firstHit = !firstHitRef.current;
      firstHitRef.current = true;
      const damage = r.ultimate
        ? ULTIMATE_DAMAGE + (firstHit ? 10 : 0)
        : scaledDamage(r.damage, { combo: newCombo, samePunchInRow: same, rage: isRage(me, maxPlayer), firstHit });
      if (r.ultimate) {
        playUltimateAnimation();
        setMeter(0);
      } else {
        setMeter((m) => clampMeter(m + meterGainDealing(damage, round.punch) + METER_CORRECT_BONUS));
      }
      setNpcMeter((m) => clampMeter(m + (boss ? meterGainTaking(damage) : scaledNpcMeterGain(meterGainTaking(damage), difficulty))));
      playHitAnimation("npc");
      sfx.punch(r.ultimate || round.punch === "heavy");
      npc -= damage;
      setNpcHealth(npc);
      r.label = `${firstHit ? "FIRST HIT! " : ""}${newCombo >= 2 ? `${newCombo} HIT COMBO! ` : ""}${r.label.replace(/-\d+$/, `-${damage}`)}`;
      await fx.strike("bottom", `-${damage}`, r.ultimate || round.punch !== "light", r.ultimate ? ultimateMoveFor(character, wins) : round.punch === "heavy" ? "booger" : round.punch === "medium" ? "kick" : "jab", "hit", r.ultimate || round.punch === "heavy" || character === "kai" || character === "rex" || character === "zara" || character === "yuki" || character === "bolt" || character === "nolan" ? effectFor(character, round.punch) : "none", r.ultimate ? "super" : undefined);
    } else if (r.counter > 0 || timedOut || boss) {
      // Wrong answer vs a BOSS always = boss attacks (Dec 25 2026,
      // Nurlan: "мы же хотели чтобы монстр тоже бил" — light wrong used
      // to chip-block with no boss turn). Single battle keeps light
      // safe; timer expiry = NPC attacks even on light.
      // Full NPC meter turns the counter into an NPC SUPER.
      setCombo(0);
      lastPunchRef.current = { punch: null, count: 0 };
      const npcSuper = meterFull(npcMeter);
      const counter = boss ? (npcSuper ? 55 : r.counter > 0 ? r.counter : timedOut ? 5 : 10) : npcSuper ? difficulty.npcSuperDamage : r.counter > 0 ? scaledCounter(r.counter, difficulty) : difficulty.timeoutCounter;
      const bossAttack = boss ? pickBossAttack(boss, npcSuper ? "super" : round.punch) : null;
      if (bossAttack?.tier === "super") {
        setBanner(`SUPER! ${bossAttack.name}!`);
        await wait(900);
        setBanner(null);
      }
      if (npcSuper) setNpcMeter(0);
      sfx.whoosh();
      await wait(120);
      sfx.punch(round.punch === "heavy" || npcSuper);
      playHitAnimation("player");
      me -= counter;
      setPlayerHealth(me);
      setMeter((m) => clampMeter(m + meterGainTaking(counter)));
      r.label = bossAttack ? `${bossAttack.tier === "super" ? "SUPER! " : ""}${boss!.name}: ${bossAttack.name}! -${counter}` : npcSuper ? `${CHARACTER_THEME[opponent].emoji} ${CHARACTER_NAMES[opponent]} SUPER! -${counter}` : timedOut && r.counter === 0 ? (counter > 0 ? `⏰ Too slow! Boss hits you -${counter}` : "⏰ Too slow! No hit this time.") : r.label.replace(/-\d+$/, `-${counter}`);
      if (counter <= 0) await wait(300); // Grade 1-2 timeout: no hit, just the label
      else if (character === "alan" && opponent === "bayan" && !boss && round.punch === "heavy" && !timedOut) await fx.clipperDeflect("bottom");
      else await fx.strike("top", `-${counter}`, true, npcSuper && !boss ? ultimateMoveFor(opponent, SUPER_UNLOCK_WINS) : round.punch === "heavy" ? "booger" : round.punch === "medium" ? "kick" : "jab", "hit", bossAttack ? bossAttack.kind : effectFor(opponent, round.punch), npcSuper && !boss ? "super" : undefined);
    } else {
      // Blocked light: chip damage (SF) — light is safe, not free.
      setCombo(0);
      lastPunchRef.current = { punch: null, count: 0 };
      npc -= CHIP_LIGHT;
      setNpcHealth(npc);
      setNpcMeter((m) => clampMeter(m + (boss ? METER_BLOCK_BONUS : scaledNpcMeterGain(METER_BLOCK_BONUS, difficulty))));
      sfx.whoosh();
      r.label = `Blocked! Chip -${CHIP_LIGHT}`;
      await fx.strike("bottom", `Chip -${CHIP_LIGHT}`, false, "jab", "block");
    }
    if (!mounted.current) return;
    setFlash(r.label);
    await wait(650);
    if (!mounted.current) return;
    setFlash(null);
    if (npc <= 0 || me <= 0) {
      const won = npc <= 0;
      const over = await endRound(won ? "me" : "npc", won ? me : npc, won ? "top" : "bottom");
      if (over) await matchOver(won);
    } else {
      await fx.breakIce("top");
      await fx.breakIce("bottom");
      round.setPhase("choose");
    }
  };
  round.timeoutRef.current = () => void finish(false, true);

  return (
    <motion.div animate={fx.stage} className="flex min-h-screen flex-col gap-2 screen-bg px-3 py-3">
      <RoundBanner text={banner} />
      <div className="flex items-center justify-between">
        <BeltBadge wins={wins} />
        {!boss && (
          <div className="flex items-center gap-2">
            <RoundPips wins={roundWins.me} color="var(--dojo-primary)" />
            <span className={`font-display text-3xl ${clock <= 10 ? "animate-pulse text-[var(--dojo-danger)]" : "text-foreground"}`}>{Math.ceil(clock)}</span>
            <RoundPips wins={roundWins.npc} color="var(--dojo-danger)" />
          </div>
        )}
      </div>
      <HealthBar value={npcHealth} max={maxNpc} color="var(--dojo-danger)" label={boss ? boss.name : `${CHARACTER_THEME[opponent].emoji} ${CHARACTER_NAMES[opponent]}`} rage={isRage(npcHealth, maxNpc)} />
      {(
        <div className="flex items-center gap-2 text-xs font-bold text-foreground/60">
          <span>{boss ? "BOSS SUPER" : `${CHARACTER_NAMES[opponent].toUpperCase()} SUPER`}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/45">
            <motion.div className={`h-full ${meterFull(npcMeter) ? "animate-pulse bg-[var(--dojo-danger)]" : "bg-orange-400"}`} animate={{ width: `${clampMeter(npcMeter)}%` }} />
          </div>
        </div>
      )}

      <Arena fx={fx} arena={arena} leftColor="var(--dojo-primary)" rightColor="var(--dojo-danger)" boss={boss} characters={{ bottom: character, top: opponent }} />

      <div className="flex flex-1 flex-col items-center justify-end gap-2">
        <SuperMeter meter={meter} streak={streak} combo={combo} />
        {round.phase === "intro" || round.phase === "ko" ? (
          <div className="font-display py-4 text-xl">{boss ? "Get ready…" : roundLabel(roundNum, roundWins.me, roundWins.npc)}</div>
        ) : pendingSuper ? (
          <QuestionCard
            question={pendingSuper.q}
            options={pendingSuper.options}
            timeRemaining={pendingSuper.left}
            timerTotal={boss ? SUPER_BLOCK_SECONDS : Math.max(8, difficulty.questionSec)}
            timerColor="var(--dojo-danger)"
            onAnswer={(v) => void resolveSuper(isCorrectAnswer(pendingSuper.q, v))}
            disabled={false}
            headerText="⚡ Land your SUPER before the funny block!"
            flash={flash}
          />
        ) : round.phase === "choose" ? (
          <PunchPicker
            title={boss ? `Choose your punch!` : `Round ${roundNum} — choose your punch! (Grade ${grade} • ${subject === "flags" ? "Flags of the world" : GRADE_TOPICS[grade]})`}
            light={lightFor(character)}
            heavy={heavyFor(character)}
            medium={mediumFor(character)}
            onPick={(p) => (boss && subject === "math" ? round.begin(p, 0, { q: boss.gen(), timerSec: boss.timerSec }) : round.begin(p, 0, { q: makeSubjectQuestion(subject, grade, p === "light" ? -1 : p === "heavy" ? 1 : 0), timerSec: boss ? boss.timerSec : Math.max(7, difficulty.questionSec + (p === "light" ? 3 : p === "heavy" ? -2 : 0)) }))}
          />
        ) : (
          <QuestionCard
            question={round.question}
            options={round.options}
            timeRemaining={round.timeRemaining}
            timerTotal={round.timerTotal}
            timerColor="var(--dojo-primary)"
            onAnswer={(v) => void finish(isCorrectAnswer(round.question, v))}
            disabled={round.phase !== "question"}
            headerText={`${punchDisplay(round.punch, character).emoji} ${punchDisplay(round.punch, character).label}`}
            flash={flash}
          />
        )}
      </div>

      <HealthBar value={playerHealth} max={maxPlayer} color="var(--dojo-primary)" label={`${CHARACTER_THEME[character].emoji} You • ${CHARACTER_NAMES[character]}`} rage={isRage(playerHealth, maxPlayer)} />
      <button type="button" onClick={onHome} className="text-sm font-bold text-foreground/60 underline">
        Back to home
      </button>
    </motion.div>
  );
}

// ---------- Boss Campaign ----------

function CampaignScreen({ onBack, onSelect }: { onBack: () => void; onSelect: (index: number) => void }) {
  const [unlocked] = useState(loadUnlocked);
  return (
    <div className="flex min-h-screen flex-col items-center gap-4 screen-bg px-6 py-8">
      <div className="flex flex-col items-center gap-1 pt-4">
        <div className="text-5xl">🗺️</div>
        <h1 className="font-display title-pop text-center text-5xl">Boss Campaign</h1>
        <p className="text-center text-sm text-foreground/70">Defeat each boss to unlock the next!</p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        {BOSSES.map((b, i) => {
          const locked = i > unlocked;
          const done = i < unlocked;
          return (
            <button
              key={b.id}
              type="button"
              disabled={locked}
              onClick={() => onSelect(i)}
              className={`flex items-center gap-4 rounded-[1.75rem] border-[3px] border-black/25 p-4 text-left shadow-[0_6px_0_rgba(0,0,0,0.25)] transition-transform ${
                locked ? "bg-white/50 opacity-50" : "card-pop active:translate-y-1"
              }`}
            >
              <span className="relative flex h-20 w-20 shrink-0 items-end justify-center">
                <img src={b.sprite} alt={locked ? "Locked boss" : b.name} draggable={false}
                  className={`max-h-20 object-contain ${locked ? "opacity-45 brightness-0" : "drop-shadow-[0_4px_4px_rgba(0,0,0,0.3)]"}`} />
                {locked && <span className="absolute inset-0 flex items-center justify-center text-2xl">🔒</span>}
              </span>
              <span>
                <span className="font-display block text-xl text-foreground">
                  {i + 1}. {b.name} {done ? "✅" : ""}
                </span>
                <span className="block text-sm text-foreground/70">{b.tagline}</span>
                <span className="block text-xs font-bold text-foreground/50">
                  HP {b.hp} • {b.timerSec ? `⏱ ${b.timerSec}s per question` : "🐢 no timer"}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={onBack} className="text-sm font-bold text-foreground/60 underline">
        Back to home
      </button>
    </div>
  );
}

// ---------- Two Player Battle ----------

function LevelSlider({ label, value, onChange, accent }: { label: string; value: number; onChange: (n: number) => void; accent: string }) {
  return (
    <div className="card-pop w-full rounded-[2rem] p-4">
      <div className="flex justify-between text-lg font-black" style={{ color: accent }}>
        <span>{label}</span>
        <span className="text-right text-sm">{levelDescription(value)}</span>
      </div>
      <input
        type="range"
        min={1}
        max={40}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 w-full"
        style={{ accentColor: accent }}
      />
    </div>
  );
}

const CHARACTER_NAMES: Record<CharacterId, string> = { alan: "Alan", bayan: "Bayan", mateo: "Mateo", kash: "Kash", luca: "Luca", kai: "Kai", rex: "Rex", zara: "Zara", yuki: "Yuki", bolt: "Bolt", nolan: "Nolan" };

/** Theme follows the FIGHTER, not the player slot: Bayan (girl) is pink,
 * Alan and Mateo (boys) are blue — so Mateo is never pink. Kash is orange
 * (Halloween 🎃, matches his shirt) so he reads apart from Alan/Mateo.
 * Luca is purple (Grim Reaper 💀, matches his purple transformation glow)
 * so he reads apart from everyone. */
const CHARACTER_THEME: Record<CharacterId, { color: string; emoji: string }> = {
  alan: { color: "#0ea5e9", emoji: "🌊" },
  bayan: { color: "#ec4899", emoji: "🌸" },
  mateo: { color: "#0ea5e9", emoji: "🌊" },
  kash: { color: "#f97316", emoji: "🎃" },
  luca: { color: "#7c3aed", emoji: "💀" },
  kai: { color: "#dc2626", emoji: "🐉" },
  rex: { color: "#16a34a", emoji: "🦖" },
  zara: { color: "#2563eb", emoji: "⚡" },
  yuki: { color: "#0891b2", emoji: "❄️" },
  bolt: { color: "#0d9488", emoji: "🤖" },
  nolan: { color: "#65a30d", emoji: "🎯" },
};

/** Two-player fighter pick: three buttons, the selected one highlighted. */
function CharacterPicker({ label, value, onChange, accent }: { label: string; value: CharacterId; onChange: (c: CharacterId) => void; accent: string }) {
  return (
    <div className="card-pop w-full rounded-[2rem] p-4">
      <div className="font-display text-xl" style={{ color: accent }}>{label}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(CHARACTER_NAMES) as CharacterId[]).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={`flex-1 basis-[30%] rounded-2xl px-3 py-2 text-lg font-black shadow ${value === c ? "text-white" : "bg-white text-foreground/70"}`}
            style={value === c ? { backgroundColor: accent } : undefined}
          >
            {CHARACTER_NAMES[c]}
          </button>
        ))}
      </div>
    </div>
  );
}

function TwoPlayerBattleScreen({
  level,
  onFinish,
  onHome,
  arena = "dojo",
  subject = "math",
  grade = DEFAULT_GRADE,
}: {
  subject?: Subject;
  grade?: Grade;
  level: number;
  arena?: ArenaId;
  onFinish: (winner: PlayerId, winnerChar: CharacterId) => void;
  onHome: () => void;
}) {
  const [setup, setSetup] = useState(true);
  const [levels, setLevels] = useState<Record<PlayerId, number>>({ player1: level, player2: level });
  /** Two-player fighter picks (Mateo added Nov 20 2026). Defaults keep the classic Alan vs Bayan. */
  const [chars, setChars] = useState<Record<PlayerId, CharacterId>>({ player1: "alan", player2: "bayan" });
  const [health, setHealth] = useState<Record<PlayerId, number>>({ player1: ROUND_TP_HP, player2: ROUND_TP_HP });
  const [roundNum, setRoundNum] = useState(1);
  const [roundWins, setRoundWins] = useState<Record<PlayerId, number>>({ player1: 0, player2: 0 });
  const [meters, setMeters] = useState<Record<PlayerId, number>>({ player1: 0, player2: 0 });
  const [combos, setCombos] = useState<Record<PlayerId, number>>({ player1: 0, player2: 0 });
  const [clock, setClock] = useState(ROUND_TIME_SEC);
  const [banner, setBanner] = useState<string | null>(null);
  const firstHitRef = useRef(false);
  const lastPunchRef = useRef<Record<PlayerId, { punch: PunchKind | null; count: number }>>({ player1: { punch: null, count: 0 }, player2: { punch: null, count: 0 } });
  const [streaks, setStreaks] = useState<Record<PlayerId, number>>({ player1: 0, player2: 0 });
  const [turn, setTurn] = useState<PlayerId>("player1");
  const [flash, setFlash] = useState<string | null>(null);
  /** Pending SUPER awaiting the defender's block problem (Dec 15). */
  const [pendingSuper, setPendingSuper] = useState<{ q: Question; options: AnswerOption[]; left: number; attacker: PlayerId; clipper?: boolean; damage?: number } | null>(null);
  const round = useRound();
  const fx = useFightFx();
  const mounted = useMounted();

  // The picked fighters walk in once when the fight starts, then idle takes
  // over. Wait for both intro strips to be decoded first (see BattleScreen).
  // A fighter with no intro strip (Mateo) just shows idle — Fighter handles it.
  const introPlayed = useRef(false);
  useEffect(() => {
    if (setup || introPlayed.current) return;
    introPlayed.current = true;
    let alive = true;
    void (async () => {
      const bottomSrc = CHARACTERS[chars.player1].intro?.src;
      const topSrc = CHARACTERS[chars.player2].intro?.src;
      if (bottomSrc) await waitForImage(bottomSrc);
      if (topSrc) await waitForImage(topSrc);
      if (alive) {
        fx.showVsIntro();
        void fx.play("bottom", "intro");
        void fx.play("top", "intro");
        round.setPhase("intro");
        setBanner("ROUND 1");
        await wait(1100);
        if (!alive) return;
        setBanner("FIGHT!");
        await wait(650);
        if (!alive) return;
        setBanner(null);
        round.setPhase("choose");
      }
    })();
    return () => {
      alive = false;
      // StrictMode remount: allow the re-run effect to play the intro,
      // otherwise the battle hangs in phase "intro" forever.
      introPlayed.current = false;
    };
    // fx.play only closes over refs + setState; the fx object itself is fresh each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup]);

  const sideOf = (p: PlayerId): Side => (p === "player1" ? "bottom" : "top");

  const nextRound = async (newWins: Record<PlayerId, number>, perfect: boolean, draw: boolean, starter: PlayerId) => {
    const nextNum = draw ? roundNum : roundNum + 1;
    if (!draw) setRoundNum(nextNum);
    setBanner(perfect ? "PERFECT!" : draw ? "DRAW!" : roundLabel(nextNum, newWins.player1, newWins.player2));
    round.setPhase("intro");
    await wait(1300);
    if (!mounted.current) return;
    fx.resetRound();
    setHealth({ player1: ROUND_TP_HP, player2: ROUND_TP_HP });
    setStreaks({ player1: 0, player2: 0 });
    setCombos({ player1: 0, player2: 0 });
    setClock(ROUND_TIME_SEC);
    firstHitRef.current = false;
    lastPunchRef.current = { player1: { punch: null, count: 0 }, player2: { punch: null, count: 0 } };
    setTurn(starter);
    setBanner("FIGHT!");
    await wait(650);
    if (!mounted.current) return;
    setBanner(null);
    round.setPhase("choose");
  };

  /** Round ended; true = match over (caller finishes). Meter carries. */
  const endRound = async (winner: PlayerId | "draw", winnerHp: number, koLoser: PlayerId | null): Promise<boolean> => {
    if (koLoser) {
      round.setPhase("ko");
      setBanner("K.O.!");
      await fx.knockOut(sideOf(koLoser));
      setBanner(null);
    }
    const newWins = { ...roundWins };
    if (winner !== "draw") newWins[winner] += 1;
    setRoundWins(newWins);
    const perfect = winner !== "draw" && isPerfect(winnerHp, ROUND_TP_HP);
    if (newWins.player1 >= ROUNDS_TO_WIN || newWins.player2 >= ROUNDS_TO_WIN) {
      if (perfect) { setBanner("PERFECT!"); await wait(1100); setBanner(null); }
      return true;
    }
    if (winner !== "draw") void fx.play(sideOf(winner), "victory");
    const starter: PlayerId = winner === "player1" ? "player2" : "player1"; // loser starts next round
    await nextRound(newWins, perfect, winner === "draw", starter);
    return false;
  };

  const matchOver = async (winner: PlayerId) => {
    sfx.victory();
    void fx.play(sideOf(winner), "victory");
    await wait(1300);
    if (mounted.current) onFinish(winner, chars[winner]);
  };

  const timeOverRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (setup || (round.phase !== "choose" && round.phase !== "question") || pendingSuper) return;
    const id = setInterval(() => setClock((c) => Math.max(0, c - 0.1)), 100);
    return () => clearInterval(id);
  }, [setup, round.phase, pendingSuper]);
  useEffect(() => {
    if (!setup && clock <= 0 && (round.phase === "choose" || round.phase === "question")) timeOverRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock]);
  timeOverRef.current = () => {
    void (async () => {
      round.setPhase("resolving");
      setBanner("TIME UP!");
      await wait(1100);
      if (!mounted.current) return;
      setBanner(null);
      const w = timeOverWinner(health.player1, ROUND_TP_HP, health.player2, ROUND_TP_HP);
      const winner: PlayerId | "draw" = w === "a" ? "player1" : w === "b" ? "player2" : "draw";
      const over = await endRound(winner, winner === "draw" ? 0 : health[winner], null);
      if (over && winner !== "draw") await matchOver(winner);
    })();
  };

  /** Resolve a pending SUPER: defender solved the block problem =
   * comedy block, no damage; wrong/timeout = super lands. */
  const resolveSuper = async (blocked: boolean) => {
    if (!pendingSuper) return;
    const attacker = pendingSuper.attacker;
    const defender: PlayerId = attacker === "player1" ? "player2" : "player1";
    setPendingSuper(null);
    const block = superBlockFor(chars[attacker]);
    const next = { ...health };
    if (pendingSuper.clipper) {
      if (blocked) {
        sfx.whoosh();
        next[attacker] -= 20;
        setHealth(next);
        await fx.clipperDeflect(sideOf(attacker));
        setFlash("🎾 BLOCKED! Bayan smashes the clipper back into Alan's face!");
      } else {
        sfx.punch(true);
        const clipperDmg = pendingSuper.damage ?? PUNCHES.heavy.damage;
        next[defender] -= clipperDmg;
        setHealth(next);
        await fx.strike(sideOf(attacker), `-${clipperDmg}`, true, "booger", "hit", "clipper");
        setFlash("💈 Barber Clipper! Another piece shaved!");
      }
    } else if (blocked && block) {
      sfx.whoosh();
      next[defender] -= CHIP_SUPER_BLOCKED;
      setHealth(next);
      setMeters((m) => ({ ...m, [attacker]: 30 })); // meter refund
      await fx.funnyBlock(sideOf(attacker), block.prop);
      setFlash(`${block.label} Chip -${CHIP_SUPER_BLOCKED}!`);
    } else {
      playUltimateAnimation();
      sfx.punch(true);
      next[defender] -= ULTIMATE_DAMAGE;
      setHealth(next);
      await fx.strike(sideOf(attacker), `-${ULTIMATE_DAMAGE}`, true, "super", "hit", effectFor(chars[attacker]));
      setFlash("⚡ ULTIMATE STRIKE! ⚡");
    }
    await wait(800);
    if (!mounted.current) return;
    setFlash(null);
    const loser = next.player1 <= 0 ? "player1" : next.player2 <= 0 ? "player2" : null;
    if (loser) {
      const winner = loser === "player1" ? "player2" : "player1";
      const over = await endRound(winner, next[winner], loser);
      if (over) await matchOver(winner);
    } else {
      setTurn(defender);
      await fx.breakIce(sideOf(defender));
      round.setPhase("choose");
    }
  };
  const resolveSuperRef = useRef(resolveSuper);
  resolveSuperRef.current = resolveSuper;
  useEffect(() => {
    if (!pendingSuper) return;
    if (pendingSuper.left <= 0) {
      void resolveSuperRef.current(false);
      return;
    }
    const id = setTimeout(() => setPendingSuper((p) => (p ? { ...p, left: p.left - 0.1 } : p)), 100);
    return () => clearTimeout(id);
  }, [pendingSuper]);

  const finish = async (correct: boolean, timedOut = false) => {
    if (round.phase !== "question") return;
    round.setPhase("resolving");
    const attacker = turn;
    const defender: PlayerId = attacker === "player1" ? "player2" : "player1";
    const r = resolveRound(round.punch, correct, round.elapsed(), streaks[attacker], attacker, chars[attacker]);
    if (correct && !r.ultimate && meterFull(meters[attacker])) {
      r.ultimate = true;
      r.damage = ULTIMATE_DAMAGE;
      r.newStreak = 0;
      r.label = "⚡ SUPER METER FULL — ULTIMATE STRIKE! ⚡";
    }
    // SUPER wind-up: attacker freezes, defender gets the block problem.
    if (r.hit && r.ultimate && superBlockFor(chars[attacker]) && loadWins() >= SUPER_UNLOCK_WINS) {
      setStreaks((s) => ({ ...s, [attacker]: r.newStreak }));
      setMeters((m) => ({ ...m, [attacker]: 0 }));
      setCombos((c) => ({ ...c, [attacker]: c[attacker] + 1 }));
      playUltimateAnimation();
      setFlash("⚡ SUPER! Defender, solve to funny-block it!");
      void fx.play(sideOf(attacker), "charge"); // frozen transformed wind-up while solving
      await wait(1100);
      if (!mounted.current) return;
      setFlash(null);
      const q = subject === "flags" ? makeSubjectQuestion(subject, grade, 1, true) : generateQuestion(levels[defender]);
      setPendingSuper({ q, options: generateOptions(q.correctAnswer, q), left: SUPER_BLOCK_SECONDS, attacker });
      return;
    }
    // Anti-clipper defense (Dec 16 2026, Nurlan): Alan's Barber
    // Clipper vs Bayan always gives her a block problem — solve it
    // and she smashes the clipper back with her tennis racket.
    if (r.hit && !r.ultimate && round.punch === "heavy" && chars[attacker] === "alan" && chars[defender] === "bayan") {
      setStreaks((s) => ({ ...s, [attacker]: r.newStreak }));
      setFlash("💈 Barber Clipper coming! Bayan, solve to smash it back! 🎾");
      await wait(1100);
      if (!mounted.current) return;
      setFlash(null);
      const q = subject === "flags" ? makeSubjectQuestion(subject, grade, 1, true) : generateQuestion(levels[defender]);
      setPendingSuper({ q, options: generateOptions(q.correctAnswer, q), left: SUPER_BLOCK_SECONDS, attacker, clipper: true, damage: r.damage });
      return;
    }
    setStreaks((s) => ({ ...s, [attacker]: r.newStreak }));
    const next = { ...health };
    // Heavy effect is per-fighter: Bayan's cat scratch, Kash's Roblox
    // hammer, everyone else's booger monster.
    const atkEffect = effectFor(chars[attacker], round.punch);
    const defEffect = effectFor(chars[defender]);
    if (r.hit) {
      const newCombo = combos[attacker] + 1;
      setCombos((c) => ({ ...c, [attacker]: newCombo }));
      const same = lastPunchRef.current[attacker].punch === round.punch ? lastPunchRef.current[attacker].count + 1 : 1;
      lastPunchRef.current[attacker] = { punch: round.punch, count: same };
      const firstHit = !firstHitRef.current;
      firstHitRef.current = true;
      const damage = r.ultimate ? ULTIMATE_DAMAGE + (firstHit ? 10 : 0) : scaledDamage(r.damage, { combo: newCombo, samePunchInRow: same, rage: isRage(health[attacker], ROUND_TP_HP), firstHit });
      r.damage = damage;
      r.label = `${firstHit ? "FIRST HIT! " : ""}${newCombo >= 2 ? `${newCombo} HIT COMBO! ` : ""}${r.label.replace(/-\d+$/, `-${damage}`)}`;
      if (r.ultimate) { playUltimateAnimation(); setMeters((m) => ({ ...m, [attacker]: 0 })); }
      else setMeters((m) => ({ ...m, [attacker]: clampMeter(m[attacker] + meterGainDealing(damage, round.punch) + METER_CORRECT_BONUS) }));
      setMeters((m) => ({ ...m, [defender]: clampMeter(m[defender] + meterGainTaking(damage)) }));
      sfx.punch(r.ultimate || round.punch === "heavy");
      next[defender] -= damage;
      setHealth(next);
      await fx.strike(sideOf(attacker), `-${r.damage}`, r.ultimate || round.punch !== "light", r.ultimate ? ultimateMoveFor(chars[attacker], loadWins()) : round.punch === "heavy" ? "booger" : round.punch === "medium" ? "kick" : "jab", "hit", r.ultimate || round.punch === "heavy" || chars[attacker] === "kai" || chars[attacker] === "rex" || chars[attacker] === "zara" || chars[attacker] === "yuki" || chars[attacker] === "bolt" || chars[attacker] === "nolan" ? atkEffect : "none", r.ultimate ? "super" : undefined);
    } else if (r.counter > 0 || timedOut) {
      setCombos((c) => ({ ...c, [attacker]: 0 }));
      lastPunchRef.current[attacker] = { punch: null, count: 0 };
      const counter = r.counter > 0 ? r.counter : 5; // timeout: defender hits back, forgiving
      r.counter = counter;
      if (timedOut && counter === 5) r.label = "⏰ Too slow! -5";
      sfx.whoosh();
      await wait(120);
      sfx.punch(round.punch === "heavy");
      next[attacker] -= counter;
      setHealth(next);
      setMeters((m) => ({ ...m, [attacker]: clampMeter(m[attacker] + meterGainTaking(counter)) }));
      if (chars[attacker] === "alan" && chars[defender] === "bayan" && round.punch === "heavy") await fx.clipperDeflect(sideOf(attacker));
      else await fx.strike(sideOf(defender), `-${r.counter}`, true, round.punch === "heavy" ? "booger" : "kick", "hit", round.punch === "heavy" ? defEffect : "none");
    } else {
      setCombos((c) => ({ ...c, [attacker]: 0 }));
      lastPunchRef.current[attacker] = { punch: null, count: 0 };
      next[defender] -= CHIP_LIGHT; // chip damage on block (SF)
      setHealth(next);
      setMeters((m) => ({ ...m, [defender]: clampMeter(m[defender] + METER_BLOCK_BONUS) }));
      r.label = `Blocked! Chip -${CHIP_LIGHT}`;
      sfx.whoosh();
      await fx.strike(sideOf(attacker), `Chip -${CHIP_LIGHT}`, false, "jab", "block");
    }
    if (!mounted.current) return;
    setFlash(r.label);
    await wait(700);
    if (!mounted.current) return;
    setFlash(null);
    const loser = next.player1 <= 0 ? "player1" : next.player2 <= 0 ? "player2" : null;
    if (loser) {
      const winner2 = loser === "player1" ? "player2" : "player1";
      const over = await endRound(winner2, next[winner2], loser);
      if (over) await matchOver(winner2);
    } else {
      setTurn(defender);
      await fx.breakIce(sideOf(defender));
      round.setPhase("choose");
    }
  };
  round.timeoutRef.current = () => void finish(false, true);

  if (setup) {
    return (
      <div className="flex min-h-screen flex-col items-center gap-4 screen-bg px-6 py-6">
        {/* Face-off instead of a title (Dec 24 2026): selected P1 left
            facing right, P2 right mirrored facing left, same height/feet,
            updates live as picks change — same VS as the 1P Get Ready. */}
        <div className="relative flex w-full max-w-sm items-end justify-center gap-2" aria-label={`Player 1 ${CHARACTER_NAMES[chars.player1]} versus Player 2 ${CHARACTER_NAMES[chars.player2]}`}>
          <div className="flex flex-col items-center">
            <motion.div key={chars.player1} className="h-36 w-[135px]" initial={{ x: -24, opacity: 0 }} animate={{ x: 0, y: [0, -6, 0], opacity: 1 }} transition={{ x: { duration: 0.3 }, opacity: { duration: 0.3 }, y: { repeat: Infinity, duration: 1.2 } }}>
              <HeroSprite character={chars.player1} />
            </motion.div>
            <div className="font-display text-sm" style={{ color: CHARACTER_THEME[chars.player1].color }}>P1 · {CHARACTER_NAMES[chars.player1]}</div>
          </div>
          <div className="font-display relative z-10 self-center text-5xl text-red-600" style={{ textShadow: "0 3px 0 white, 0 6px 14px rgba(0,0,0,0.35)" }}>
            VS
          </div>
          <div className="flex flex-col items-center">
            <motion.div key={chars.player2} className="h-36 w-[135px]" initial={{ x: 24, opacity: 0 }} animate={{ x: 0, y: [0, -6, 0], opacity: 1 }} transition={{ x: { duration: 0.3 }, opacity: { duration: 0.3 }, y: { repeat: Infinity, duration: 1.2, delay: 0.6 } }}>
              <HeroSprite character={chars.player2} mirrored />
            </motion.div>
            <div className="font-display text-sm" style={{ color: CHARACTER_THEME[chars.player2].color }}>P2 · {CHARACTER_NAMES[chars.player2]}</div>
          </div>
        </div>
        <p className="text-center text-sm text-foreground/70">
          Pick your fighter and level. Best of 3, 99 seconds each!
        </p>
        <CharacterPicker label={`${CHARACTER_THEME[chars.player2].emoji} Player 2 — fighter`} value={chars.player2} accent={CHARACTER_THEME[chars.player2].color} onChange={(c) => setChars((x) => ({ ...x, player2: c }))} />
        <LevelSlider label={`${CHARACTER_THEME[chars.player2].emoji} Player 2`} value={levels.player2} accent={CHARACTER_THEME[chars.player2].color} onChange={(n) => setLevels((l) => ({ ...l, player2: n }))} />
        <CharacterPicker label={`${CHARACTER_THEME[chars.player1].emoji} Player 1 — fighter`} value={chars.player1} accent={CHARACTER_THEME[chars.player1].color} onChange={(c) => setChars((x) => ({ ...x, player1: c }))} />
        <LevelSlider label={`${CHARACTER_THEME[chars.player1].emoji} Player 1`} value={levels.player1} accent={CHARACTER_THEME[chars.player1].color} onChange={(n) => setLevels((l) => ({ ...l, player1: n }))} />
        <div className="mt-2 flex w-full flex-col gap-3">
          <BigButton variant="primary" onClick={() => setSetup(false)}>
            🥊 Fight!
          </BigButton>
          <BigButton variant="secondary" onClick={onHome}>
            ← Back to home
          </BigButton>
        </div>
      </div>
    );
  }

  const isP1 = turn === "player1";

  const zone = (p: PlayerId) => {
    const active = pendingSuper ? p !== pendingSuper.attacker : turn === p;
    const label = p === "player1" ? "Player 1" : "Player 2";
    const tint = chars[p] === "bayan" ? "border-pink-500 bg-pink-50" : chars[p] === "kash" ? "border-orange-500 bg-orange-50" : chars[p] === "luca" ? "border-violet-500 bg-violet-50" : "border-sky-500 bg-sky-50";
    if (!active) {
      return (
        <div className="rounded-2xl border-2 border-dashed border-foreground/15 px-3 py-2 text-center text-sm font-bold text-foreground/50">
          {label} — get ready…
        </div>
      );
    }
    return (
      <motion.div
        key={`${p}-zone`}
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        className={`flex flex-col items-center gap-2 rounded-3xl border-4 p-2 ${tint}`}
      >
        <SuperMeter meter={meters[p]} streak={streaks[p]} combo={combos[p]} />
        {round.phase === "intro" || round.phase === "ko" ? (
          <div className="font-display py-4 text-xl">{roundLabel(roundNum, roundWins.player1, roundWins.player2)}</div>
        ) : pendingSuper ? (
          <QuestionCard
            question={pendingSuper.q}
            options={pendingSuper.options}
            timeRemaining={pendingSuper.left}
            timerTotal={SUPER_BLOCK_SECONDS}
            timerColor="var(--dojo-danger)"
            onAnswer={(v) => void resolveSuper(isCorrectAnswer(pendingSuper.q, v))}
            disabled={false}
            answerVariant={p === "player1" ? "p1" : "p2"}
            headerText={pendingSuper.clipper ? "🎾 Block the clipper! Solve to smash it back!" : chars[pendingSuper.attacker] === "kai" ? "🧯 Block the SUPER! Solve fast!" : "🥩 Block the SUPER! Solve fast!"}
            flash={flash}
          />
        ) : round.phase === "choose" ? (
          <PunchPicker title={`Round ${roundNum} — ${label}: choose your punch!`} heavy={heavyFor(chars[p])} light={lightFor(chars[p])} medium={mediumFor(chars[p])} onPick={(k) => (subject === "flags" ? round.begin(k, 0, { q: makeSubjectQuestion(subject, grade, k === "light" ? -1 : k === "heavy" ? 1 : 0), timerSec: Math.max(7, gradeProfile(grade).questionSec + (k === "light" ? 3 : k === "heavy" ? -2 : 0)) }) : round.begin(k, levels[p]))} />
        ) : (
          <QuestionCard
            question={round.question}
            options={round.options}
            timeRemaining={round.timeRemaining}
            timerTotal={round.timerTotal}
            timerColor={CHARACTER_THEME[chars[p]].color}
            onAnswer={(v) => void finish(isCorrectAnswer(round.question, v))}
            disabled={round.phase !== "question"}
            answerVariant={p === "player1" ? "p1" : "p2"}
            headerText={`${punchDisplay(round.punch, chars[p]).emoji} ${punchDisplay(round.punch, chars[p]).label}`}
            flash={flash}
          />
        )}
      </motion.div>
    );
  };

  return (
    <motion.div animate={fx.stage} className="flex min-h-screen flex-col gap-2 screen-bg px-3 py-3">
      <RoundBanner text={banner} />
      <div className="flex items-center justify-center gap-3">
        <RoundPips wins={roundWins.player1} color={CHARACTER_THEME[chars.player1].color} />
        <span className={`font-display text-3xl ${clock <= 10 ? "animate-pulse text-[var(--dojo-danger)]" : "text-foreground"}`}>{Math.ceil(clock)}</span>
        <RoundPips wins={roundWins.player2} color={CHARACTER_THEME[chars.player2].color} />
      </div>
      <HealthBar value={health.player2} max={ROUND_TP_HP} rage={isRage(health.player2, ROUND_TP_HP)} color={CHARACTER_THEME[chars.player2].color} label={`${CHARACTER_THEME[chars.player2].emoji} Player 2 • ${CHARACTER_NAMES[chars.player2]} • Lv ${levels.player2}`} />
      {zone("player2")}

      <div className="flex flex-1 flex-col justify-center">
        <Arena
          fx={fx}
          arena={arena}
          leftColor={CHARACTER_THEME[chars.player1].color}
          rightColor={CHARACTER_THEME[chars.player2].color}
          characters={{ bottom: chars.player1, top: chars.player2 }}
          banner={
            <div className="rounded-full px-4 py-1 text-sm font-black text-white shadow" style={{ backgroundColor: CHARACTER_THEME[chars[turn]].color }}>
              {isP1 ? "PLAYER 1 ATTACKS" : "PLAYER 2 ATTACKS"}
            </div>
          }
        />
      </div>

      {zone("player1")}
      <HealthBar value={health.player1} max={ROUND_TP_HP} rage={isRage(health.player1, ROUND_TP_HP)} color={CHARACTER_THEME[chars.player1].color} label={`${CHARACTER_THEME[chars.player1].emoji} Player 1 • ${CHARACTER_NAMES[chars.player1]} • Lv ${levels.player1}`} />
      <button type="button" onClick={onHome} className="text-sm font-bold text-foreground/60 underline">
        Back to home
      </button>
    </motion.div>
  );
}

// ---------- Result screens ----------

function ResultScreen({
  kind,
  wins,
  character = "alan",
  onRetry,
  onHome,
}: {
  kind: "victory" | "defeat";
  wins: number;
  character?: CharacterId;
  onRetry: () => void;
  onHome: () => void;
}) {
  const isWin = kind === "victory";
  const belt = getBelt(wins);
  const newBelt = isWin && BELTS.some((b) => b.min === wins && wins > 0);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 screen-bg px-6 py-10">
      <motion.div
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 10 }}
        className="text-7xl"
      >
        {isWin ? "🏆" : "💪"}
      </motion.div>
      <h2 className="font-display title-pop text-center text-6xl">{isWin ? "Victory!" : "Try Again!"}</h2>
      <p className="text-center text-base text-foreground/70">
        {isWin ? "You crushed the boss with math power!" : "You're getting stronger. One more try!"}
      </p>
      {isWin && <p className="font-display text-center text-xl text-[var(--dojo-primary)]">“{WIN_QUOTES[character]}”</p>}
      {newBelt && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", delay: 0.4 }}
          className="text-center text-xl font-black text-[var(--dojo-primary)]"
        >
          🎉 New belt: {belt.name}!
        </motion.div>
      )}
      <BeltBadge wins={wins} />
      <div className="flex w-full max-w-sm flex-col gap-3">
        <BigButton variant="primary" onClick={onRetry}>
          {isWin ? "Play again" : "Retry battle"}
        </BigButton>
        <BigButton variant="secondary" onClick={onHome}>
          Back to home
        </BigButton>
      </div>
    </div>
  );
}

function TwoPlayerResultScreen({ winner, winnerChar = "alan", onRetry, onHome }: { winner: PlayerId; winnerChar?: CharacterId; onRetry: () => void; onHome: () => void }) {
  const isP1 = winner === "player1";
  return (
    <div className={`flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-10 ${isP1 ? "bg-sky-100" : "bg-pink-100"}`}>
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 10 }}
        className="text-7xl"
      >
        🏆
      </motion.div>
      <h2 className={`font-display title-pop text-center text-6xl ${isP1 ? "text-sky-600" : "text-pink-600"}`}>
        {isP1 ? "Player 1 Wins!" : "Player 2 Wins!"}
      </h2>
      <p className="font-display text-center text-xl text-foreground/80">“{WIN_QUOTES[winnerChar]}”</p>
      <div className="flex w-full max-w-sm flex-col gap-3">
        <BigButton variant={isP1 ? "p1" : "p2"} onClick={onRetry}>
          Play again
        </BigButton>
        <BigButton variant="secondary" onClick={onHome}>
          Back to home
        </BigButton>
      </div>
    </div>
  );
}

// ---------- Settings ----------

function SettingsScreen({ level, setLevel, onHome }: { level: number; setLevel: (n: number) => void; onHome: () => void }) {
  const [mute, setMute] = useState(false);
  useEffect(() => setMute(isMuted()), []);
  return (
    <div className="flex min-h-screen flex-col items-center screen-bg px-6 py-8">
      <h2 className="font-display title-pop text-5xl">Settings</h2>
      <p className="mt-1 text-sm text-foreground/70">Pick a starting level.</p>
      <div className="card-pop mt-6 w-full max-w-sm rounded-[2rem] p-6">
        <div className="font-display text-center text-3xl text-[var(--dojo-primary)]">Level {level}</div>
        <input type="range" min={1} max={40} value={level} onChange={(e) => setLevel(Number(e.target.value))} className="mt-4 w-full" />
        <div className="mt-2 flex justify-between text-xs font-bold text-foreground/60">
          <span>1</span>
          <span>40</span>
        </div>
        <div className="mt-4 text-center text-sm text-foreground/70">
          {levelDescription(level)}
        </div>
      </div>
      <div className="mt-4 w-full max-w-sm">
        <BigButton
          variant={mute ? "secondary" : "answer"}
          onClick={() => {
            const v = !mute;
            setMuted(v);
            setMute(v);
          }}
        >
          {mute ? "🔇 Sound: Off" : "🔊 Sound: On"}
        </BigButton>
      </div>
      <div className="mt-4 w-full max-w-sm">
        <BigButton onClick={onHome} variant="secondary">
          ← Back to home
        </BigButton>
      </div>
    </div>
  );
}

// ---------- Root ----------

export function MathFightingDojo() {
  const [screen, setScreen] = useState<Screen>("home");
  const [currentLevel, setCurrentLevelState] = useState(1);
  // Persist question level between sessions (audit plan #5, Dec 20 2026):
  // it used to reset to 1 on every app start.
  const setCurrentLevel = useCallback((next: number | ((l: number) => number)) => {
    setCurrentLevelState((l) => {
      const v = clampLevel(typeof next === "function" ? next(l) : next);
      try { window.localStorage.setItem("mfd-level", String(v)); } catch { /* private mode */ }
      return v;
    });
  }, []);
  const [battleKey, setBattleKey] = useState(0);
  const [tpWinner, setTpWinner] = useState<PlayerId>("player1");
  const [tpWinnerChar, setTpWinnerChar] = useState<CharacterId>("alan");
  const [wins, setWins] = useState(0);
  const [character, setCharacter] = useState<CharacterId>("alan");
  const [opponent, setOpponent] = useState<OpponentChoice>("bayan");
  const [battleOpponent, setBattleOpponent] = useState<CharacterId>("bayan");
  const [campaignBoss, setCampaignBoss] = useState(0);
  const [arena, setArena] = useState<ArenaId>("dojo");
  const [grade, setGrade] = useState<Grade>(DEFAULT_GRADE);
  const [subject, setSubject] = useState<Subject>("math");

  useEffect(() => {
    setWins(loadWins());
    try {
      const savedLevel = Number(window.localStorage.getItem("mfd-level"));
      if (savedLevel >= 1) setCurrentLevelState(clampLevel(savedLevel));
      const saved = window.localStorage.getItem("mfd-character");
      if (saved && saved in CHARACTER_NAMES) setCharacter(saved as CharacterId);
      const savedOpponent = window.localStorage.getItem("mfd-opponent");
      if (isOpponentChoice(savedOpponent)) setOpponent(savedOpponent);
      const savedArena = window.localStorage.getItem("mfd-arena");
      if (savedArena && ARENAS.some((a) => a.id === savedArena)) setArena(savedArena as ArenaId);
      const savedGrade = Number(window.localStorage.getItem("mfd-grade"));
      if (isGrade(savedGrade)) setGrade(savedGrade);
      const savedSubject = window.localStorage.getItem("mfd-subject");
      if (savedSubject === "math" || savedSubject === "flags") setSubject(savedSubject);
    } catch { /* private mode / WebView storage throws */ }
  }, []);
  const pickArena = (a: ArenaId) => {
    setArena(a);
    try { window.localStorage.setItem("mfd-arena", a); } catch { /* private mode */ }
  };
  const pickGrade = (g: Grade) => {
    setGrade(g);
    try { window.localStorage.setItem("mfd-grade", String(g)); } catch { /* private mode */ }
  };
  const pickSubject = (v: Subject) => {
    setSubject(v);
    try { window.localStorage.setItem("mfd-subject", v); } catch { /* private mode */ }
  };
  const pickOpponent = (c: OpponentChoice) => {
    setOpponent(c);
    try { window.localStorage.setItem("mfd-opponent", c); } catch { /* private mode */ }
  };
  const pickCharacter = (c: CharacterId) => {
    setCharacter(c);
    try { window.localStorage.setItem("mfd-character", c); } catch { /* private mode */ }
  };

  // Warm the sprite cache at app start (home screen): the strips otherwise
  // start downloading only when the first battle mounts, leaving a blank
  // arena for ~0.7s on a cold load before the fighters pop in mid-walk-in.
  useEffect(() => {
    preloadAllStrips();
  }, []);

  const startBattle = () => {
    setBattleOpponent(resolveOpponent(opponent, character));
    setBattleKey((k) => k + 1);
    setScreen("battle");
  };
  const startTwoPlayer = () => {
    setBattleKey((k) => k + 1);
    setScreen("two-player");
  };
  const home = useCallback(() => setScreen("home"), []);

  return (
    <div className="mx-auto max-w-md overflow-x-hidden">
      <AnimatePresence mode="wait">
        <ScreenFade id={`${screen}-${battleKey}`} key={`${screen}-${battleKey}`}>
          {screen === "home" && (
            <HomeScreen
              wins={wins}
              grade={grade}
              onGrade={pickGrade}
              subject={subject}
              onSubject={pickSubject}
              onPlay={() => setScreen("prebattle")}
              onTwoPlayer={startTwoPlayer}
              onTrain={() => setScreen("training")}
              onCampaign={() => setScreen("campaign")}
              onSchoolTest={() => setScreen("school-test")}
              onSettings={() => setScreen("settings")}
            />
          )}
          {screen === "prebattle" && (
            <PreBattleScreen
              character={character}
              onCharacter={pickCharacter}
              opponent={opponent}
              onOpponent={pickOpponent}
              arena={arena}
              onArena={pickArena}
              onFight={startBattle}
              onBack={home}
            />
          )}
          {screen === "battle" && (
            <BattleScreen
              level={currentLevel}
              wins={wins}
              character={character}
              opponent={battleOpponent}
              arena={arena}
              grade={grade}
              subject={subject}
              onVictory={() => {
                const w = wins + 1;
                setWins(w);
                saveWins(w);
                setCurrentLevel((l) => Math.min(40, l + 1));
                setScreen("victory");
              }}
              onDefeat={() => setScreen("defeat")}
              onHome={home}
            />
          )}
          {screen === "two-player" && (
            <TwoPlayerBattleScreen
              level={currentLevel}
              arena={arena}
              subject={subject}
              grade={grade}
              onFinish={(w, c) => {
                setTpWinner(w);
                setTpWinnerChar(c);
                setScreen("two-player-result");
              }}
              onHome={home}
            />
          )}
          {screen === "training" && <TrainingScreen level={currentLevel} onHome={home} />}
          {screen === "school-test" && <SchoolTestScreen onHome={home} />}
          {screen === "campaign" && (
            <CampaignScreen
              onBack={home}
              onSelect={(i) => {
                setCampaignBoss(i);
                setBattleKey((k) => k + 1);
                setScreen("campaign-battle");
              }}
            />
          )}
          {screen === "campaign-battle" && (
            <BattleScreen
              level={1}
              wins={wins}
              character={character}
              boss={BOSSES[campaignBoss]}
              grade={grade}
              subject={subject}
              arena={arenaForBoss(campaignBoss)}
              onVictory={() => {
                defeatBoss(campaignBoss);
                setScreen("campaign");
              }}
              onDefeat={() => setScreen("campaign")}
              onHome={home}
            />
          )}
          {screen === "settings" && <SettingsScreen level={currentLevel} setLevel={setCurrentLevel} onHome={home} />}
          {screen === "victory" && <ResultScreen kind="victory" wins={wins} character={character} onRetry={startBattle} onHome={home} />}
          {screen === "defeat" && <ResultScreen kind="defeat" wins={wins} character={character} onRetry={startBattle} onHome={home} />}
          {screen === "two-player-result" && <TwoPlayerResultScreen winner={tpWinner} winnerChar={tpWinnerChar} onRetry={startTwoPlayer} onHome={home} />}
        </ScreenFade>
      </AnimatePresence>
    </div>
  );
}
