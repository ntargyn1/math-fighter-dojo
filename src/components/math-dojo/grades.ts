/**
 * Grade 1–8 selector (Dec 21 2026, Nurlan: "for simplicity let's do
 * grade 1-8"). One selector replaces the Rookie/Fighter/Champion
 * difficulty card: the grade picks the US-curriculum math AND gently
 * scales the NPC (HP, counter damage, timer, meter, racket deflect).
 * Alan is Grade 2, Bayan is Grade 5.
 */

export type Grade = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const GRADES: Grade[] = [1, 2, 3, 4, 5, 6, 7, 8];
export const DEFAULT_GRADE: Grade = 2;
export const isGrade = (v: unknown): v is Grade =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 8;
export const clampGrade = (g: number): Grade =>
  Math.max(1, Math.min(8, Math.round(g))) as Grade;

export const GRADE_TOPICS: Record<Grade, string> = {
  1: "+ and − to 20",
  2: "+ and − to 100",
  3: "× and ÷ facts",
  4: "Big × ÷, fractions",
  5: "Decimals, fractions",
  6: "Ratios, negatives",
  7: "Algebra, percent",
  8: "Equations, exponents",
};

/** NPC strength profile derived from the grade. Grade 5 ≈ the old
 * Fighter/Normal balance; lower grades are forgiving, higher bite. */
export interface GradeProfile {
  grade: Grade;
  npcHp: number;
  counterMultiplier: number;
  timeoutCounter: number;
  npcSuperDamage: number;
  /** Seconds for a medium question; light +3, heavy −2. */
  questionSec: number;
  npcMeterMultiplier: number;
  racketChance: number;
  racketDamage: number;
}

export const gradeProfile = (grade: Grade): GradeProfile => ({
  grade,
  npcHp: 260 + grade * 24, // G1 284 … G5 380 … G8 452
  counterMultiplier: 0.55 + grade * 0.09, // G1 .64 … G5 1.0 … G8 1.27
  timeoutCounter: grade <= 2 ? 0 : grade <= 5 ? 5 : 8,
  npcSuperDamage: 35 + grade * 4, // G1 39 … G5 55 … G8 67
  questionSec: Math.max(9, 18 - grade), // G1 17s … G5 13s … G8 10s
  npcMeterMultiplier: 0.5 + grade * 0.1, // G1 .6 … G5 1.0 … G8 1.3
  racketChance: 0.05 + grade * 0.04, // G1 9% … G5 25% … G8 37%
  racketDamage: 6 + grade * 2, // G1 8 … G5 16 … G8 22
});

export const scaledCounter = (base: number, p: GradeProfile) =>
  Math.round(base * p.counterMultiplier);
export const scaledNpcMeterGain = (gain: number, p: GradeProfile) =>
  Math.round(gain * p.npcMeterMultiplier);

export interface GradeQuestion {
  a: number;
  b: number;
  operator: "+" | "-" | "×" | "÷";
  correctAnswer: number;
  level: number;
  prompt?: string;
}

const randInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const q = (prompt: string, correctAnswer: number, grade: Grade): GradeQuestion => ({
  a: 0, b: 0, operator: "+", correctAnswer, level: grade, prompt,
});

/**
 * One question for a grade. shift: light −1 (easier slice of the
 * grade), medium 0, heavy +1 (harder slice). Answers are exact;
 * decimals are rounded to hundredths so options stay clean.
 */
export function generateGradeQuestion(grade: Grade, shift = 0): GradeQuestion {
  const hard = shift > 0;
  const easy = shift < 0;
  switch (grade) {
    case 1: {
      const max = easy ? 10 : 20;
      if (Math.random() < 0.5) {
        const a = randInt(0, max);
        const b = randInt(0, max - a);
        return { a, b, operator: "+", correctAnswer: a + b, level: 1 };
      }
      const a = randInt(1, max);
      const b = randInt(0, a);
      return { a, b, operator: "-", correctAnswer: a - b, level: 1 };
    }
    case 2: {
      // +/− to 100 with regrouping on medium/heavy.
      const max = easy ? 50 : 100;
      if (Math.random() < 0.5) {
        let a = randInt(11, max - 11);
        let b = randInt(11, max - a);
        if (!easy && (a % 10) + (b % 10) < 10) b += 10 - ((a % 10) + (b % 10));
        if (a + b > max) b = max - a;
        return { a, b, operator: "+", correctAnswer: a + b, level: 2 };
      }
      let a = randInt(21, max);
      let b = randInt(11, a - 1);
      if (!easy && a % 10 >= b % 10 && b % 10 < 9) b += 1;
      if (b >= a) b = a - 1;
      return { a, b, operator: "-", correctAnswer: a - b, level: 2 };
    }
    case 3: {
      const hi = easy ? 5 : hard ? 12 : 10;
      const x = randInt(2, hi);
      const y = randInt(2, hi);
      if (Math.random() < 0.6) return { a: x, b: y, operator: "×", correctAnswer: x * y, level: 3 };
      return { a: x * y, b: x, operator: "÷", correctAnswer: y, level: 3 };
    }
    case 4: {
      const kind = pick(easy ? ["mul", "div"] : ["mul", "div", "frac", "frac"]);
      if (kind === "mul") {
        const a = randInt(hard ? 25 : 12, hard ? 99 : 60);
        const b = randInt(3, 9);
        return { a, b, operator: "×", correctAnswer: a * b, level: 4 };
      }
      if (kind === "div") {
        const b = randInt(3, 9);
        const ans = randInt(12, hard ? 99 : 60);
        return { a: ans * b, b, operator: "÷", correctAnswer: ans, level: 4 };
      }
      // Equivalent fractions: n/d = ?/kd
      const d = pick([2, 3, 4, 5, 6]);
      const n = randInt(1, d - 1);
      const k = randInt(2, hard ? 6 : 4);
      return q(`${n}/${d} = ?/${d * k}`, n * k, 4);
    }
    case 5: {
      const kind = pick(easy ? ["dec", "frac"] : ["dec", "dec", "frac", "mul"]);
      if (kind === "dec") {
        const a = randInt(11, 199) / 10;
        const b = randInt(11, 199) / (hard ? 100 : 10);
        const ans = Math.round((a + b) * 100) / 100;
        return q(`${a} + ${b} = ?`, ans, 5);
      }
      if (kind === "mul") {
        const a = randInt(12, 49);
        const b = randInt(12, 29);
        return { a, b, operator: "×", correctAnswer: a * b, level: 5 };
      }
      // Fraction addition with the denominator given: answer is the numerator.
      const d = pick([4, 6, 8, 10, 12]);
      const n1 = randInt(1, d - 2);
      const n2 = randInt(1, d - n1 - 1);
      return q(`${n1}/${d} + ${n2}/${d} = ?/${d}`, n1 + n2, 5);
    }
    case 6: {
      const kind = pick(easy ? ["neg", "ratio"] : ["neg", "neg", "ratio", "pct"]);
      if (kind === "neg") {
        const a = randInt(-20, 20);
        const b = randInt(-20, 20);
        if (Math.random() < 0.5) return q(`${a} + (${b}) = ?`, a + b, 6);
        return q(`${a} − (${b}) = ?`, a - b, 6);
      }
      if (kind === "pct") {
        const pct = pick([10, 20, 25, 50, 75]);
        const base = pick([40, 60, 80, 100, 120, 200]);
        return q(`${pct}% of ${base} = ?`, (pct * base) / 100, 6);
      }
      const unit = randInt(2, hard ? 12 : 9);
      const parts = randInt(2, 6);
      const ask = randInt(2, 9);
      return q(`${parts} bags = ${parts * unit} marbles. ${ask} bags = ?`, ask * unit, 6);
    }
    case 7: {
      const kind = pick(easy ? ["alg", "pct"] : ["alg", "alg", "pct", "neg"]);
      if (kind === "alg") {
        const x = randInt(2, hard ? 20 : 12);
        const coef = randInt(2, hard ? 9 : 6);
        const add = randInt(1, 20);
        return q(`${coef}x + ${add} = ${coef * x + add}. x = ?`, x, 7);
      }
      if (kind === "pct") {
        const pct = pick([15, 20, 30, 40, 60, 80]);
        const base = pick([50, 80, 100, 150, 200, 300]);
        return q(`${pct}% of ${base} = ?`, (pct * base) / 100, 7);
      }
      const a = randInt(-12, 12);
      const b = randInt(-12, 12);
      return q(`${a} × (${b}) = ?`, a * b, 7);
    }
    case 8: {
      const kind = pick(easy ? ["eq", "exp"] : ["eq", "eq", "exp", "sqrt"]);
      if (kind === "eq") {
        const x = randInt(-9, 15);
        const coef = randInt(2, 8);
        const add = randInt(-15, 25);
        const rhs = coef * x + add;
        return q(`${coef}x ${add >= 0 ? "+" : "−"} ${Math.abs(add)} = ${rhs}. x = ?`, x, 8);
      }
      if (kind === "sqrt") {
        const r = randInt(4, hard ? 20 : 15);
        return q(`√${r * r} = ?`, r, 8);
      }
      const base = pick([2, 3, 4, 5, 10]);
      const exp = base === 2 ? randInt(3, hard ? 8 : 6) : randInt(2, 4);
      return q(`${base}^${exp} = ?`, base ** exp, 8);
    }
  }
}
