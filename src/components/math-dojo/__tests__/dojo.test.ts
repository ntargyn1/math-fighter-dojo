// Phase-1 unit tests (7-step audit, Dec 20 2026): balance, question
// generators, belts, campaign bosses, sprite integrity, online questions.
// Run: bun run test
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  PUNCHES,
  ULTIMATE_DAMAGE,
  START_NPC_HEALTH,
  questionTime,
  generateQuestion,
  generateOptions,
  resolveRound,
  resolveOpponent,
  isOpponentChoice,
  ALL_FIGHTERS,
  levelDescription,
} from "../MathFightingDojo";
import { BELTS, getBelt, loadWins } from "../belts";
import { BOSSES, getBoss, loadUnlocked, pickBossAttack } from "../campaign";
import { CHARACTERS, MONSTER_BOOGER, type StripConfig } from "../spriteConfig";
import { makeQuestion, makeOnlineQuestion } from "../OnlineBattle";
import { GENERATORS } from "../SchoolTest";
import { arenaForBoss } from "../arenas";

// ---------- balance (audit numbers, approved Dec 20 2026) ----------

describe("balance", () => {
  it("strike damage is 15/30/50", () => {
    expect(PUNCHES.light.damage).toBe(15);
    expect(PUNCHES.medium.damage).toBe(30);
    expect(PUNCHES.heavy.damage).toBe(50);
  });
  it("counters are 0/10/25", () => {
    expect(PUNCHES.light.counter).toBe(0);
    expect(PUNCHES.medium.counter).toBe(10);
    expect(PUNCHES.heavy.counter).toBe(25);
  });
  it("SUPER damage is 100 and NPC HP is 600", () => {
    expect(ULTIMATE_DAMAGE).toBe(100);
    expect(START_NPC_HEALTH).toBe(600);
  });
  it("medium cycle (30+30+SUPER) kills NPC in ~4 cycles / 12 correct", () => {
    const cycle = PUNCHES.medium.damage * 2 + ULTIMATE_DAMAGE;
    expect(Math.ceil(START_NPC_HEALTH / cycle)).toBe(4);
  });
  it("SUPER is under 65% of a medium cycle (was ~80%)", () => {
    const cycle = PUNCHES.medium.damage * 2 + ULTIMATE_DAMAGE;
    expect(ULTIMATE_DAMAGE / cycle).toBeLessThan(0.65);
  });
  it("question timer floor is 8s at every level", () => {
    for (let l = 1; l <= 40; l++) expect(questionTime(l)).toBeGreaterThanOrEqual(8);
  });
  it("question timer: level 1 = 13s, level 6+ = 8s", () => {
    expect(questionTime(1)).toBe(13);
    expect(questionTime(6)).toBe(8);
    expect(questionTime(40)).toBe(8);
  });
});

// ---------- resolveRound: damage / fast bonus / streak SUPER ----------

describe("resolveRound", () => {
  it("correct light/medium/heavy deal base damage, streak grows", () => {
    expect(resolveRound("light", true, 5, 0)).toMatchObject({ hit: true, damage: 15, newStreak: 1, ultimate: false });
    expect(resolveRound("medium", true, 5, 1)).toMatchObject({ damage: 30, newStreak: 2 });
    expect(resolveRound("heavy", true, 5, 0)).toMatchObject({ damage: 50, newStreak: 1 });
  });
  it("fast answer (≤2s) multiplies damage ×1.5", () => {
    expect(resolveRound("light", true, 2, 0)).toMatchObject({ damage: 23, fast: true }); // round(15*1.5)
    expect(resolveRound("medium", true, 1, 0).damage).toBe(45);
    expect(resolveRound("heavy", true, 0.5, 0).damage).toBe(75);
  });
  it("slow answer gets no multiplier", () => {
    expect(resolveRound("medium", true, 2.1, 0)).toMatchObject({ damage: 30, fast: false });
  });
  it("3rd correct in a row is SUPER 100 regardless of punch/speed, streak resets", () => {
    expect(resolveRound("light", true, 9, 2)).toMatchObject({ damage: 100, ultimate: true, newStreak: 0 });
    expect(resolveRound("heavy", true, 1, 2)).toMatchObject({ damage: 100, ultimate: true });
  });
  it("wrong answer: no damage, counter applies, streak resets", () => {
    expect(resolveRound("light", false, 5, 2)).toMatchObject({ hit: false, damage: 0, counter: 0, newStreak: 0 });
    expect(resolveRound("medium", false, 5, 2).counter).toBe(10);
    expect(resolveRound("heavy", false, 5, 2).counter).toBe(25);
  });
});

// ---------- question generator (all levels) ----------

describe("generateQuestion", () => {
  it("answers are always correct, non-negative integers (levels 1–40)", () => {
    for (let level = 1; level <= 40; level++) {
      for (let i = 0; i < 200; i++) {
        const q = generateQuestion(level);
        expect(Number.isInteger(q.correctAnswer)).toBe(true);
        expect(q.correctAnswer).toBeGreaterThanOrEqual(0);
        const expected =
          q.operator === "+" ? q.a + q.b :
          q.operator === "-" ? q.a - q.b :
          q.operator === "×" ? q.a * q.b : q.a / q.b;
        expect(q.correctAnswer).toBe(expected);
        if (q.operator === "÷") expect(q.a % q.b).toBe(0); // whole division
        if (q.operator === "-") expect(q.a).toBeGreaterThanOrEqual(q.b);
      }
    }
  });
  it("levels 1–5 are +/− within 20, levels 6+ are ×/÷", () => {
    for (let i = 0; i < 200; i++) {
      expect(["+", "-"]).toContain(generateQuestion(3).operator);
      expect(["×", "÷"]).toContain(generateQuestion(10).operator);
    }
  });
  it("out-of-range levels clamp instead of crashing", () => {
    expect(generateQuestion(0).level).toBe(1);
    expect(generateQuestion(99).level).toBe(40);
    expect(levelDescription(0)).toContain("Level 1");
    expect(levelDescription(99)).toContain("Level 40");
  });
  it("generateOptions: 3 unique non-negative options incl. the answer", () => {
    for (let level = 1; level <= 40; level += 3) {
      for (let i = 0; i < 50; i++) {
        const q = generateQuestion(level);
        const opts = generateOptions(q.correctAnswer, q);
        expect(opts).toHaveLength(3);
        expect(new Set(opts).size).toBe(3);
        expect(opts).toContain(q.correctAnswer);
        for (const o of opts) expect(o).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it("generateOptions works for answer 0", () => {
    const opts = generateOptions(0);
    expect(opts).toHaveLength(3);
    expect(opts).toContain(0);
    expect(new Set(opts).size).toBe(3);
  });
});

// ---------- online questions (incl. the level-3 negative bug) ----------

describe("online makeQuestion", () => {
  it("answers are never negative at any level 1–5 (audit bug: level 3 subtraction)", () => {
    for (let level = 1; level <= 5; level++) {
      for (let i = 0; i < 1000; i++) {
        const q = makeQuestion(level, i);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(q.answer)).toBe(true);
      }
    }
  });
  it("4 unique non-negative choices incl. the answer", () => {
    for (let level = 1; level <= 5; level++) {
      for (let i = 0; i < 200; i++) {
        const q = makeQuestion(level, i);
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        expect(q.choices).toContain(q.answer);
        for (const c of q.choices) expect(c).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

// ---------- belts ----------

describe("belts", () => {
  it("belt thresholds are 0/3/6/10/15/20/30 and strictly increasing", () => {
    expect(BELTS.map((b) => b.min)).toEqual([0, 3, 6, 10, 15, 20, 30]);
  });
  it.each([
    [0, "White"], [2, "White"], [3, "Yellow"], [5, "Yellow"], [6, "Orange"],
    [9, "Orange"], [10, "Green"], [14, "Green"], [15, "Blue"], [19, "Blue"],
    [20, "Brown"], [29, "Brown"], [30, "Black"], [100, "Black"],
  ])("%i wins → %s belt", (wins, name) => {
    expect(getBelt(wins).name).toBe(name);
  });
  it("loadWins is safe without a browser (SSR/node)", () => {
    expect(loadWins()).toBe(0);
  });
});

// ---------- campaign bosses ----------

describe("campaign", () => {
  it("every boss has sprite art and light/medium/heavy/super attacks", () => {
    for (const b of BOSSES) {
      expect(b.sprite).toBe(`/sprites/boss-${b.id}.png`);
      expect(b.attacks.map((a) => a.tier)).toEqual(["light", "medium", "heavy", "super"]);
      expect(pickBossAttack(b, "super").tier).toBe("super");
      expect(pickBossAttack(b, "heavy").name.length).toBeGreaterThan(3);
    }
    expect(BOSSES[4].scale).toBeGreaterThan(BOSSES[0].scale); // dragon biggest
  });
  it("every boss can counter every punch tier + super (wrong answer = boss attacks)", () => {
    for (const b of BOSSES) for (const tier of ["light", "medium", "heavy", "super"] as const) {
      expect(pickBossAttack(b, tier).tier).toBe(tier);
      expect(pickBossAttack(b, tier).kind.length).toBeGreaterThan(3);
    }
  });
  it("5 bosses with audit HP (Dragon 1000→800) and sane timers", () => {
    expect(BOSSES.map((b) => b.hp)).toEqual([300, 450, 600, 750, 800]);
    for (const b of BOSSES) {
      if (b.timerSec !== null) expect(b.timerSec).toBeGreaterThanOrEqual(8);
    }
  });
  it("every boss generator produces valid non-negative integer answers", () => {
    for (const boss of BOSSES) {
      for (let i = 0; i < 500; i++) {
        const q = boss.gen();
        expect(Number.isInteger(q.correctAnswer)).toBe(true);
        expect(q.correctAnswer).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it("getBoss falls back to first boss; loadUnlocked safe in node", () => {
    expect(getBoss("dragon").name).toBe("Dragon");
    // @ts-expect-error deliberate bad id
    expect(getBoss("nope").id).toBe("graveclaw");
    expect(loadUnlocked()).toBe(0);
  });
});

// ---------- sprite integrity ----------

const PUBLIC_DIR = join(process.cwd(), "public");

function collectStrips(node: unknown, out: StripConfig[] = []): StripConfig[] {
  if (Array.isArray(node)) node.forEach((n) => collectStrips(n, out));
  else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (typeof o.src === "string" && typeof o.frames === "number") out.push(o as unknown as StripConfig);
    else Object.values(o).forEach((v) => collectStrips(v, out));
  }
  return out;
}

describe("sprites", () => {
  const strips = [...collectStrips(CHARACTERS), MONSTER_BOOGER];
  it("config references a full roster of strips", () => {
    expect(strips.length).toBeGreaterThan(100);
    expect(Object.keys(CHARACTERS)).toHaveLength(11);
  });
  it("every referenced strip file exists in public/", () => {
    const missing = strips.filter((s) => !existsSync(join(PUBLIC_DIR, s.src))).map((s) => s.src);
    expect(missing).toEqual([]);
  });
  it("every strip PNG is frames×326 wide and 348 tall", () => {
    const bad: string[] = [];
    for (const s of strips) {
      const buf = readFileSync(join(PUBLIC_DIR, s.src));
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      if (w !== s.frames * s.frameWidth || h !== s.frameHeight) bad.push(`${s.src}: ${w}x${h}, frames=${s.frames}`);
    }
    expect(bad).toEqual([]);
  });
  it("every /sprites/*.png literal in src exists", () => {
    const srcDir = join(process.cwd(), "src");
    const missing: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !p.includes("__tests__")) {
          for (const m of readFileSync(p, "utf8").matchAll(/"(\/sprites\/[^"]+\.png)"/g)) {
            if (!existsSync(join(PUBLIC_DIR, m[1]))) missing.push(m[1]);
          }
        }
      }
    };
    walk(srcDir);
    expect(missing).toEqual([]);
  });
});

// ---------- Dec 21 2026 game-logic audit regressions ----------

describe("audit regressions", () => {
  it("school test has 21 generators; explain options never duplicate (a=2b bug)", () => {
    expect(GENERATORS).toHaveLength(21);
    let seen = 0;
    for (const gen of GENERATORS) {
      for (let i = 0; i < 300; i++) {
        const p = gen();
        if (p.kind === "explain") {
          seen++;
          expect(new Set(p.options).size).toBe(4);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
  it("arenaForBoss clamps out-of-range boss index", () => {
    expect(arenaForBoss(-1)).toBe("bamboo");
    expect(arenaForBoss(4)).toBe("volcano");
    expect(arenaForBoss(99)).toBe("volcano");
  });
});

// ---------- classic fighting mechanics (SF/MK/Tekken, Dec 21 2026) ----------
import { ROUNDS_TO_WIN, ROUND_TIME_SEC, ROUND_PLAYER_HP, ROUND_NPC_HP, clampMeter, meterFull, meterGainDealing, meterGainTaking, CHIP_LIGHT, CHIP_SUPER_BLOCKED, comboMultiplier, repeatMultiplier, isRage, scaledDamage, timeOverWinner, isPerfect, roundLabel, WIN_QUOTES, CHARGE_MS, chargeMsFor} from "../mechanics";
import { GRADES, DEFAULT_GRADE, isGrade, gradeProfile, generateGradeQuestion, scaledCounter, scaledNpcMeterGain } from "../grades";

describe("fighting mechanics", () => {
  it("best of 3, 99s round timer, scaled round HP", () => {
    expect(ROUNDS_TO_WIN).toBe(2);
    expect(ROUND_TIME_SEC).toBe(99);
    expect(ROUND_PLAYER_HP).toBeLessThan(500);
    expect(ROUND_NPC_HP).toBeLessThan(START_NPC_HEALTH);
  });
  it("meter fills dealing and taking, heavy fastest, clamps at 100", () => {
    expect(meterGainDealing(50, "heavy")).toBeGreaterThan(meterGainDealing(15, "light"));
    expect(meterGainTaking(50)).toBeGreaterThan(0);
    expect(clampMeter(150)).toBe(100);
    expect(meterFull(100)).toBe(true);
    expect(meterFull(99)).toBe(false);
  });
  it("chip damage: blocked light scratches, blocked super chips more", () => {
    expect(CHIP_LIGHT).toBeGreaterThan(0);
    expect(CHIP_SUPER_BLOCKED).toBeGreaterThan(CHIP_LIGHT);
  });
  it("combo scaling slight and capped; repeat punch scaled down", () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(3)).toBeCloseTo(1.1);
    expect(comboMultiplier(20)).toBe(1.25);
    expect(repeatMultiplier(2)).toBe(1);
    expect(repeatMultiplier(3)).toBe(0.7);
  });
  it("rage under 25% HP boosts damage; first hit bonus", () => {
    expect(isRage(80, 320)).toBe(true);
    expect(isRage(81, 320)).toBe(false);
    expect(isRage(0, 320)).toBe(false);
    expect(scaledDamage(50, { rage: true })).toBe(60);
    expect(scaledDamage(15, { firstHit: true })).toBe(25);
    expect(scaledDamage(30, { combo: 3 })).toBe(33);
  });
  it("time-over decision by HP fraction, perfect, final round label", () => {
    expect(timeOverWinner(200, 320, 100, 380)).toBe("a");
    expect(timeOverWinner(100, 320, 200, 380)).toBe("b");
    expect(timeOverWinner(160, 320, 190, 380)).toBe("draw");
    expect(isPerfect(320, 320)).toBe(true);
    expect(isPerfect(319, 320)).toBe(false);
    expect(roundLabel(3, 1, 1)).toBe("FINAL ROUND");
    expect(roundLabel(2, 1, 0)).toBe("ROUND 2");
  });
  it("power-up charge: heavy/super only, snappy, super longer (Dec 26 2026)", () => {
    expect(CHARGE_MS.heavy).toBeGreaterThanOrEqual(350);
    expect(CHARGE_MS.heavy).toBeLessThanOrEqual(450);
    expect(CHARGE_MS.super).toBeGreaterThanOrEqual(500);
    expect(CHARGE_MS.super).toBeLessThanOrEqual(600);
    expect(chargeMsFor("super")).toBeGreaterThan(chargeMsFor("heavy"));
    expect(chargeMsFor(null)).toBe(0); // light/medium unchanged
    expect(chargeMsFor(undefined)).toBe(0);
    const src = readFileSync(join(__dirname, "../MathFightingDojo.tsx"), "utf8");
    expect(src).toContain('play(attacker, "windup")');
    expect(src).toContain("addShockwave(defender, kind, power)");
  });
  it("every fighter has a win quote", () => {
    for (const c of Object.keys(CHARACTERS)) expect(WIN_QUOTES[c as keyof typeof WIN_QUOTES].length).toBeGreaterThan(5);
  });
});

describe("super block hang regression (Dec 21 2026)", () => {
  it("charge wind-up is interruptible in the fx queue", () => {
    const src = readFileSync(join(__dirname, "../MathFightingDojo.tsx"), "utf8");
    // charge never calls onEnd; play() must clear its pending promise
    // before queueing angry/super, else resolveSuper deadlocks.
    expect(src).toContain('cur.current[side] === "charge"');
    expect(src).toContain("ends.current[side] = null");
  });
});

describe("attack buttons return after first hit (Dec 21 2026)", () => {
  it("duplicate intro play is deduped in the fx queue", () => {
    const src = readFileSync(join(__dirname, "../MathFightingDojo.tsx"), "utf8");
    // StrictMode remount plays intro twice; queueing the second
    // intro re-set state intro->intro in one batch, Fighter's
    // effect never reran, and every later play() (hit) queued
    // forever — phase stuck in resolving, no attack buttons,
    // in boss campaign and single battle alike.
    expect(src).toContain('s === "intro" && cur.current[side] === "intro" && ends.current[side]');
    expect(src).toContain("return ends.current[side]!.p");
  });
});

describe("Yuki ice encasement (Dec 21 2026)", () => {
  it("freeze persists as crystal and shatters before defender chooses", () => {
    const src = readFileSync(join(__dirname, "../MathFightingDojo.tsx"), "utf8");
    expect(src).toContain("/sprites/ice-crystal.png");
    expect(src).toContain("frozenRef.current[defender] = true");
    expect(src).toContain("await fx.breakIce(sideOf(defender))");
    expect(src).not.toContain("FreezeMark");
  });
});

describe("grade 1-8 selector (Dec 21 2026)", () => {
  it("default Grade 2 (Alan), validation 1-8 only", () => {
    expect(DEFAULT_GRADE).toBe(2);
    expect(GRADES).toEqual([1,2,3,4,5,6,7,8]);
    expect(isGrade(5)).toBe(true);
    expect(isGrade(0)).toBe(false);
    expect(isGrade(9)).toBe(false);
    expect(isGrade(2.5)).toBe(false);
  });
  it("NPC strength and timer scale gently with grade; G5 = old Normal", () => {
    const g1 = gradeProfile(1), g5 = gradeProfile(5), g8 = gradeProfile(8);
    expect(g5.npcHp).toBe(ROUND_NPC_HP);
    expect(scaledCounter(25, g5)).toBe(25);
    expect(g1.npcHp).toBeLessThan(g5.npcHp);
    expect(g8.npcHp).toBeGreaterThan(g5.npcHp);
    expect(g1.questionSec).toBeGreaterThan(g5.questionSec);
    expect(g8.questionSec).toBeLessThan(g5.questionSec);
    expect(g1.timeoutCounter).toBe(0);
    expect(scaledNpcMeterGain(20, g1)).toBeLessThan(20);
    expect(scaledNpcMeterGain(20, g8)).toBeGreaterThan(20);
  });
  it("questions stay in grade curriculum, answers exact, options valid", () => {
    for (const g of GRADES) {
      for (let i = 0; i < 400; i++) {
        const shift = [-1, 0, 1][i % 3];
        const qq = generateGradeQuestion(g, shift);
        expect(Number.isFinite(qq.correctAnswer)).toBe(true);
        if (!qq.prompt) {
          const expectAns = qq.operator === "+" ? qq.a + qq.b : qq.operator === "-" ? qq.a - qq.b : qq.operator === "×" ? qq.a * qq.b : qq.a / qq.b;
          expect(qq.correctAnswer).toBe(expectAns);
          if (g === 1) { expect(qq.a).toBeLessThanOrEqual(20); expect(qq.correctAnswer).toBeLessThanOrEqual(20); }
          if (g === 2) { expect(qq.a).toBeLessThanOrEqual(100); expect(qq.correctAnswer).toBeLessThanOrEqual(100); expect(qq.correctAnswer).toBeGreaterThanOrEqual(0); }
          if (g === 3) { expect(["×","÷"]).toContain(qq.operator); }
        } else {
          expect(qq.prompt.length).toBeGreaterThan(3);
          if (g <= 3) throw new Error(`grade ${g} should not use prompt questions`);
        }
        const opts = generateOptions(qq.correctAnswer, qq as never);
        expect(opts).toHaveLength(3);
        expect(new Set(opts).size).toBe(3);
        expect(opts).toContain(qq.correctAnswer);
      }
    }
  });
  it("wired: home grade grid, localStorage, battle uses grade questions", () => {
    const src = readFileSync(join(__dirname, "../MathFightingDojo.tsx"), "utf8");
    expect(src).toContain("mfd-grade");
    expect(src).toContain("generateGradeQuestion(grade");
    expect(src).toContain("GRADE_TOPICS[grade]");
    expect(src).not.toContain("mfd-difficulty");
    expect(src).not.toContain("Rookie");
  });
});

describe("opponent choice", () => {
  it("explicit opponent is used as-is, mirror allowed if chosen", () => {
    expect(resolveOpponent("alan", "bayan")).toBe("alan");
    expect(resolveOpponent("bayan", "bayan")).toBe("bayan");
  });
  it("random never picks the player's own fighter", () => {
    for (const player of ALL_FIGHTERS) {
      for (let i = 0; i < 50; i++) {
        expect(resolveOpponent("random", player, () => i / 50)).not.toBe(player);
      }
    }
  });
  it("persisted choice validation", () => {
    expect(isOpponentChoice("random")).toBe(true);
    expect(isOpponentChoice("bolt")).toBe(true);
    expect(isOpponentChoice("nope")).toBe(false);
    expect(isOpponentChoice(null)).toBe(false);
  });
});

describe("flags geography (Dec 23 2026)", () => {
  it("every country has a vendored flag svg, pools scale by grade, answers valid", async () => {
    const { COUNTRIES, flagPool, generateFlagQuestion } = await import("../flags");
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(90);
    for (const ctry of COUNTRIES) {
      expect(existsSync(join(__dirname, "../../../../public/flags", `${ctry.iso}.svg`)), ctry.iso).toBe(true);
    }
    expect(flagPool(1).every((x) => x.tier === 1)).toBe(true);
    expect(flagPool(8).length).toBe(COUNTRIES.length);
    for (const grade of [1, 2, 3, 5, 8] as const) {
      for (const shift of [-1, 0, 1]) {
        for (let i = 0; i < 100; i++) {
          const q = generateFlagQuestion(grade, shift);
          expect(q.optionsText).toHaveLength(4);
          expect(new Set(q.optionsText).size).toBe(4);
          expect(q.optionsText).toContain(q.correctText);
          const target = COUNTRIES.find((x) => x.iso === q.flagIso)!;
          expect(target.name).toBe(q.correctText);
          if (shift < 0) expect(target.tier).toBe(1);
        }
      }
      const cap = generateFlagQuestion(grade, 1, true);
      const target = COUNTRIES.find((x) => x.iso === cap.flagIso)!;
      expect(cap.correctText).toBe(target.capital);
      expect(cap.optionsText).toContain(target.capital);
    }
  });
});

// ---------- online subject + per-player grade (Dec 24 2026 catches) ----------

describe("online flags + own grade", () => {
  it("flags question: flagIso set, 4 unique text choices incl. answer, every grade", () => {
    for (const grade of [1, 2, 5, 8] as const) {
      for (let i = 0; i < 100; i++) {
        const q = makeOnlineQuestion("flags", grade, i);
        expect(q.flagIso).toBeTruthy();
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        expect(q.choices).toContain(q.answer);
        expect(typeof q.answer).toBe("string");
      }
    }
  });
  it("math question follows own grade: grade 2 stays within 100, no flagIso", () => {
    for (let i = 0; i < 500; i++) {
      const q = makeOnlineQuestion("math", 2, i);
      expect(q.flagIso).toBeUndefined();
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain(q.answer);
      expect(Math.abs(q.answer as number)).toBeLessThanOrEqual(100);
    }
  });
  it("subject+grade reach online: launch URL and hello sync wired", () => {
    const home = readFileSync(join(process.cwd(), "src/components/math-dojo/MathFightingDojo.tsx"), "utf8");
    const online = readFileSync(join(process.cwd(), "src/components/math-dojo/OnlineBattle.tsx"), "utf8");
    expect(home).toContain("/online?subject=");
    expect(online).toContain("mfd-subject");
    expect(online).toContain("generateFlagQuestion");
    expect(online).toContain("grade: myGrade");
    expect(online).not.toContain("guestLevel");
    expect(online).not.toContain("hostLevel");
  });
});
