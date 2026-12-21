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
  levelDescription,
} from "../MathFightingDojo";
import { BELTS, getBelt, loadWins } from "../belts";
import { BOSSES, getBoss, loadUnlocked } from "../campaign";
import { CHARACTERS, MONSTER_BOOGER, type StripConfig } from "../spriteConfig";
import { makeQuestion } from "../OnlineBattle";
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
    expect(getBoss("nope").id).toBe("slime");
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
    expect(Object.keys(CHARACTERS)).toHaveLength(10);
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
