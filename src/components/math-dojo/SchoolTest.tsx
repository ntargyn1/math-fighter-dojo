import { useEffect, useState, type ReactNode } from "react";
import { BigButton } from "./MathFightingDojo";
import { WritingPad, MarginCanvas } from "./WritingPad";

/**
 * School Test — practice problems in the same format as the Grade 2 Unit 2
 * Mid-Unit Assessment: same problem types, same paper look (numbered
 * problems, "Show your work.", "Solution ___"), new numbers every test.
 * Fourteen problems, drawn as a random mix from nineteen kinds (Nov 29,
 * 2026 — the kinds and their order change every test, so the sequence
 * can't be memorized): Lesson 9 kinds (how-many-more, yes-or-no,
 * start-unknown, two-step, model check, the fluency-sheet missing-part
 * kind, choose-the-equations, "fewer / less than", explain-how,
 * choose-equations-for-a-total, "more than" find-the-smaller, and
 * read-the-number-line-model), Lesson 10 coin kinds (count the coins'
 * total value, a coin's value), plus Unit 2 assessment kinds (decompose,
 * sum, Tyler check, number line, strategy). The two-step
 * problem now covers all five forms from
 * the Lesson 9 workbook and quiz (take away twice, add then take away,
 * take away then add, "fewer" then total, add two parts then compare) —
 * the Nov 18 quiz showed Alan stopping after step 1 and grabbing the
 * wrong pair in the split-compare form. The handwriting pad is scratch
 * work, like the margin of a test — the app grades the checkable part
 * (the answer / the Yes-No choices) and shows the model explanation so
 * the child can compare it with what they wrote.
 * Sensei shows the visual model first — the column setup the way the child
 * writes it on the pad, with "?" instead of the answer — and only then the
 * text hints, one at a time. For explain-the-error problems (number line)
 * the model is a guiding question instead of a column, so it does not hand
 * the child the answer: the child has to find the forgotten jump.
 */

// ---------- helpers ----------

const ri = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const tens = (n: number) => Math.floor(n / 10) * 10;
const tensDigit = (n: number) => Math.floor(n / 10);
const ones = (n: number) => n % 10;

/** Names used in the generated problems. Alan's friends (Nov 18: Kash,
 * Matteo, Rose, Tanner — Noah was already in the list) are in the pool,
 * so the problems use names he knows. */
const KIDS = ["Alan", "Bayan", "Mia", "Noah", "Leo", "Emma", "Sam", "Ava", "Kash", "Matteo", "Rose", "Tanner"] as const;
const kid = () => pick(KIDS);

// ---------- problem model ----------

type DecomposeOption = { text: string; correct: boolean };
type YesNoRow = { text: string; canUse: boolean };

type SchoolProblem =
  | { kind: "decompose"; a: number; b: number; itemA: string; itemB: string; options: DecomposeOption[]; intro?: string; who?: string; noun?: string }
  | { kind: "even-odd"; nums: number[]; wantEven: boolean }
  | { kind: "make-ten"; b: number; total: number; first: boolean }
  | { kind: "sum-work"; a: number; b: number }
  | { kind: "tyler"; name: string; a: number; b: number; wrong: number }
  | { kind: "yesno"; name1: string; name2: string; item: string; a: number; b: number; rows: YesNoRow[] }
  | { kind: "numberline"; name: string; start: number; end: number; jumps: number[]; claimed: number }
  | { kind: "word-sub"; name: string; item: string; a: number; b: number }
  | { kind: "missing"; start: number; end: number; item: string }
  | { kind: "word-mc"; a: number; b: number; options: number[] }
  | { kind: "strategy"; a: number; b: number }
  | { kind: "start-unknown"; mode: "add" | "sub"; total: number; b: number; item: string; name: string; ctx?: "eggs" | "books" | "ducks" | "bats" | "apples" | "grapes" | "park" }
  /** Two steps, five forms (Lesson 9 workbook + Nov 18 quiz). "minus-minus"
   * = a−b−c (take away twice); "plus-minus" = a+b−c (get more, then use
   * some); "minus-plus" = a−b+c (give away, then make more);
   * "fewer-total" = first a, second a−b, total a+(a−b) (Amy/Nell leaves);
   * "split-compare" = (a+b) is one group, compare it with c: c−(a+b)
   * (the fair horses — the quiz trap was adding a red part to the blue
   * number instead of the two red parts). name2 is the second person for
   * fewer-total / split-compare. */
  | { kind: "two-step"; form: "minus-minus" | "plus-minus" | "minus-plus" | "fewer-total" | "split-compare"; a: number; b: number; c: number; item: string; name: string; name2?: string }
  | { kind: "model-check"; total: number; part: number; correct: boolean; name: string; item: string }
  /** Kimi's cows (Nov 18 quiz Q4): which equations find how many more
   * cows than horses? "Choose all" — Alan found the two subtraction
   * forms but missed the missing-addend form (17 + ? = 56). The rows are
   * judged Yes/No one by one, like the muffins table. */
  | { kind: "choose-equations"; a: number; b: number; itemA: string; itemB: string; name: string; rows: YesNoRow[] }
  /** "Ways to Model Word Problems" fluency sheet (Nov 11 homework): one of
   * six contexts, new numbers every test. The answer is always
   * whole − known — the story just changes which part is missing. */
  | { kind: "word-missing"; ctx: "blocks" | "chairs" | "buttons" | "boxes" | "pages" | "tents"; whole: number; known: number }
  /** "Fewer / less than" (Nov 23 school work, Lesson 9 Sessions 5–6):
   * Liz/Tia jumps ("17 fewer"), the beagle/pug ("8 pounds less"), Keesha/
   * John's test scores ("13 points less"). One step: a − b. The word
   * "fewer" or "less" means subtract — the trap is adding. */
  | { kind: "fewer"; ctx: "jumps" | "pounds" | "points"; name: string; name2: string; a: number; b: number }
  /** Explain how (Nov 23 school work, Lesson 9 Session 5): "Ramin chose B
   * as the correct answer. How did Ramin get his answer?" Alan's weak
   * spot is explaining — he computes but doesn't write the conclusion.
   * The child picks the explanation; the answer is stored as the chosen
   * option index in a "number" AnswerState. */
  | { kind: "explain"; solver: string; a: number; b: number; options: string[]; correct: number }
  /** Choose equations for a TOTAL (Nov 29 school work, Lesson 9 Session 2,
   * Shari's camera): which equations find how many pictures in all? The
   * two addition forms and "? − part = part" all work; the difference
   * forms (b − a) do not. The total counterpart of choose-equations. */
  | { kind: "choose-total"; a: number; b: number; item: string; name: string; rows: YesNoRow[] }
  /** "More than" — find the smaller (Nov 29 school work, Lesson 8 Problem
   * 4 Part A: Ahmed picked up 18 more cans than Jenna; Ahmed picked up
   * 47). The bigger amount and the difference are given; the answer is
   * a − b. The trap is hearing "more" and adding. */
  | { kind: "more-than"; name: string; name2: string; item: string; a: number; b: number }
  /** Reverse number line (Nov 29 school work, Lesson 8 Apply It #1,
   * Dalila's model): read a number-line model — it jumps back from start
   * to end — and pick the subtraction equation it solves. The jumps are
   * labelled; their total is the amount taken away. */
  | { kind: "reverse-numberline"; name: string; start: number; end: number; jumps: number[]; options: string[]; correct: number }
  /** Coins — total value (Dec 1 school work, Lesson 10.1 Coin
   * Identification): count a set of coins (quarters/dimes/nickels/
   * pennies) and find the total in cents. Practices coin values and
   * skip-counting (count the biggest coins first). */
  | { kind: "coins-total"; name: string; quarters: number; dimes: number; nickels: number; pennies: number }
  /** Coins — one coin's value (Dec 1 school work, Lesson 10.1 "Label
   * each coin and the value"): how many cents is this coin worth?
   * Penny 1¢, nickel 5¢, dime 10¢, quarter 25¢. */
  | { kind: "coin-value"; coin: "penny" | "nickel" | "dime" | "quarter" };

type AnswerState =
  | { kind: "decompose"; selected: number[] }
  | { kind: "even-odd"; selected: number[] }
  | { kind: "number"; value: string }
  | { kind: "yesno"; answer: boolean | null }
  | { kind: "table"; answers: (boolean | null)[] };

function defaultAnswer(p: SchoolProblem): AnswerState {
  switch (p.kind) {
    case "decompose":
      return { kind: "decompose", selected: [] };
    case "even-odd":
      return { kind: "even-odd", selected: [] };
    case "tyler":
    case "model-check":
      return { kind: "yesno", answer: null };
    case "yesno":
    case "choose-equations":
    case "choose-total":
      return { kind: "table", answers: p.rows.map(() => null) };
    default:
      return { kind: "number", value: "" };
  }
}

// ---------- generators (same ranges as the school test) ----------

function twoDigitRegroupSum(): { a: number; b: number } {
  for (;;) {
    const a = ri(12, 68);
    const b = ri(12, 99 - a);
    if (ones(a) + ones(b) > 9 && ones(a) >= 2 && ones(b) >= 2) return { a, b };
  }
}

function genDecompose(): SchoolProblem {
  const { a, b } = twoDigitRegroupSum();
  const need = 10 - ones(a); // to make a a round ten
  const correct: string[] = [
    `${tens(a)} + ${tens(b)} + ${ones(a)} + ${ones(b)}`,
    `${tens(a) + tens(b)} + ${ones(a)} + ${ones(b)}`,
    `${a + need} + ${b - need}`,
  ];
  const traps: string[] = [
    `${tens(a)} + ${tens(b)} + 1 + 1`,
    `${tens(a) + tens(b)} + 1`,
    `${tens(a)} + ${ones(a)} + ${ones(b)}`,
  ];
  const options = shuffle([
    ...correct.map((text) => ({ text, correct: true })),
    ...traps.map((text) => ({ text, correct: false })),
  ]);
  // Rotating stories (Dec 1 2026 — Alan was tired of "the manager" every
  // day): different places, people, and things, all consistent.
  const ctx = pick([
    { intro: "The table shows the number of shirts in a store.", itemA: "T-shirts", itemB: "Sweatshirts", who: "The manager", noun: "shirts" },
    { intro: "The table shows the number of muffins in a bakery.", itemA: "Blueberry muffins", itemB: "Chocolate muffins", who: "The baker", noun: "muffins" },
    { intro: "The table shows the number of pencils in a classroom.", itemA: "Red pencils", itemB: "Blue pencils", who: "The teacher", noun: "pencils" },
    { intro: "The table shows the number of books on two shelves.", itemA: "Picture books", itemB: "Chapter books", who: "The librarian", noun: "books" },
    { intro: "The table shows the number of flowers in a garden.", itemA: "Roses", itemB: "Tulips", who: "The gardener", noun: "flowers" },
    { intro: "The table shows the number of fish in a tank.", itemA: "Goldfish", itemB: "Guppies", who: "The zookeeper", noun: "fish" },
    { intro: "The table shows the number of apples at a market.", itemA: "Red apples", itemB: "Green apples", who: "The farmer", noun: "apples" },
    { intro: "The table shows the number of toys in a toy box.", itemA: "Toy cars", itemB: "Building blocks", who: "Mom", noun: "toys" },
    { intro: "The table shows the number of crayons in a box.", itemA: "Big crayons", itemB: "Small crayons", who: "The art teacher", noun: "crayons" },
    { intro: "The table shows the number of cookies on two trays.", itemA: "Chocolate cookies", itemB: "Sugar cookies", who: "Grandma", noun: "cookies" },
  ] as const);
  return { kind: "decompose", a, b, itemA: ctx.itemA, itemB: ctx.itemB, options, intro: ctx.intro, who: ctx.who, noun: ctx.noun };
}

/** Even or odd (Dec 1 2026 — fresh kind): pick all the even (or all the
 * odd) numbers from a row of six. */
function genEvenOdd(): SchoolProblem {
  const wantEven = Math.random() < 0.5;
  const nums = new Set<number>();
  while (nums.size < 6) nums.add(ri(3, 99));
  const arr = [...nums];
  // Make sure both parities appear at least twice.
  const evens = arr.filter((n) => n % 2 === 0).length;
  if (evens < 2 || evens > 4) return genEvenOdd();
  return { kind: "even-odd", nums: arr, wantEven };
}

/** Make ten / make a round number (Dec 1 2026 — fresh kind): the missing
 * addend to reach 10, 20, 50, or 100. */
function genMakeTen(): SchoolProblem {
  const total = pick([10, 20, 20, 50, 100] as const);
  const b = ri(2, total - 2);
  return { kind: "make-ten", b, total, first: Math.random() < 0.5 };
}

function genSumWork(): SchoolProblem {
  const { a, b } = twoDigitRegroupSum();
  return { kind: "sum-work", a, b };
}

function genTyler(): SchoolProblem {
  for (;;) {
    const a = ri(42, 95);
    const b = ri(16, a - 5);
    if (ones(a) >= ones(b) || ones(a) === 0) continue;
    const wrong = (tensDigit(a) - tensDigit(b)) * 10 + (ones(b) - ones(a));
    const right = a - b;
    if (wrong > 0 && wrong !== right) return { kind: "tyler", name: kid(), a, b, wrong };
  }
}

function genYesNo(): SchoolProblem {
  const a = ri(34, 92);
  const b = ri(11, 29);
  const rows = shuffle([
    { text: `${a} − ${b} = ?`, canUse: true },
    { text: `${b} + ? = ${a}`, canUse: true },
    { text: `${a} + ${b} = ?`, canUse: false },
    { text: `${a} − ? = ${b}`, canUse: true },
  ]);
  const n1 = kid();
  let n2 = kid();
  while (n2 === n1) n2 = kid();
  return { kind: "yesno", name1: n1, name2: n2, item: pick(["coins", "stickers", "marbles", "shells"] as const), a, b, rows };
}

function genNumberline(): SchoolProblem {
  const start = ri(21, 38);
  const j1 = 10 - ones(start);
  const j2 = 10;
  const j3 = ri(2, 8);
  const end = start + j1 + j2 + j3;
  return { kind: "numberline", name: pick(["Eliza", "Mia", "Emma"] as const), start, end, jumps: [j1, j2, j3], claimed: j2 + j3 };
}

function genWordSub(): SchoolProblem {
  for (;;) {
    const a = ri(42, 92);
    const b = ri(15, 35);
    if (ones(a) < ones(b) && a - b > 0) {
      return { kind: "word-sub", name: kid(), item: pick(["beads", "stickers", "crayons", "buttons"] as const), a, b };
    }
  }
}

function genMissing(): SchoolProblem {
  const start = ri(38, 74);
  const end = start + ri(11, 29);
  return { kind: "missing", start, end, item: pick(["flowers", "apples", "books", "balloons"] as const) };
}

function genWordMc(): SchoolProblem {
  const a = ri(24, 46);
  const b = ri(18, 36);
  const sum = a + b;
  const options = shuffle([sum, sum - 10, sum + 10, Math.abs(a - b)].filter((v, i, arr) => v >= 0 && arr.indexOf(v) === i));
  while (options.length < 4) options.push(sum + 20 + options.length);
  return { kind: "word-mc", a, b, options: shuffle(options) };
}

function genStrategy(): SchoolProblem {
  const { a, b } = twoDigitRegroupSum();
  return { kind: "strategy", a, b };
}

/** Lesson 9: the start is unknown. "add" = ? + b = total (more arrived);
 * "sub" = ? − b = total (some left / hatched). The sub form is the Lesson 9
 * Session 3 lesson (Nov 12 workbook): the start is the two parts added
 * (books on a shelf, ducks in a pond, baseball bats, Kevin's apples,
 * Rick's grapes, students cleaning the park). */
function genStartUnknown(): SchoolProblem {
  const mode = Math.random() < 0.5 ? "add" : "sub";
  if (mode === "add") {
    for (;;) {
      const total = ri(30, 95);
      const b = ri(11, 29);
      if (total - b >= 5)
        return { kind: "start-unknown", mode: "add", total, b, item: pick(["dinosaurs", "stickers", "marbles", "seashells"] as const), name: kid() };
    }
  }
  const ctx = pick(["books", "ducks", "bats", "apples", "grapes", "park", "eggs"] as const);
  for (;;) {
    const b = ri(11, 34);
    const total = ri(19, 48);
    const answer = total + b;
    // The workbook's numbers mostly need regrouping when adding the parts.
    if (answer >= 30 && answer <= 90 && (ones(b) + ones(total) >= 10 || Math.random() < 0.25)) {
      const name = ctx === "apples" ? "Kevin" : ctx === "grapes" ? "Rick" : kid();
      const item =
        ctx === "books" ? "books" : ctx === "ducks" ? "ducks" : ctx === "bats" ? "bats" : ctx === "apples" ? "apples" : ctx === "grapes" ? "grapes" : ctx === "park" ? "students" : "eggs";
      return { kind: "start-unknown", mode: "sub", total, b, item, name, ctx };
    }
  }
}

/** Lesson 9: two steps, five forms. The old form (take away twice) is
 * kept but weighted lower — the quiz showed the other four are the weak
 * spots: plus-minus (Gabe's blocks, the bus, the line), minus-plus
 * (Mariel's fruit cups), fewer-total (Amy/Nell's leaves) and
 * split-compare (the fair horses — add the two red parts FIRST). */
function genTwoStep(): SchoolProblem {
  const form = pick([
    "minus-minus",
    "plus-minus",
    "plus-minus",
    "minus-plus",
    "minus-plus",
    "fewer-total",
    "fewer-total",
    "split-compare",
    "split-compare",
  ] as const);
  if (form === "minus-minus") {
    for (;;) {
      const a = ri(42, 95);
      const b = ri(11, 29);
      const c = ri(4, 15);
      if (a - b - c >= 5)
        return { kind: "two-step", form, a, b, c, item: pick(["stickers", "teeth", "marbles", "seashells"] as const), name: kid() };
    }
  }
  if (form === "plus-minus") {
    for (;;) {
      const a = ri(30, 70);
      const b = ri(11, 29);
      const c = ri(11, 35);
      if (a + b <= 95 && a + b - c >= 5)
        return { kind: "two-step", form, a, b, c, item: "building blocks", name: kid() };
    }
  }
  if (form === "minus-plus") {
    for (;;) {
      const a = ri(42, 95);
      const b = ri(11, 29);
      const c = ri(11, 29);
      if (a - b >= 5 && a - b + c <= 99)
        return { kind: "two-step", form, a, b, c, item: "fruit cups", name: kid() };
    }
  }
  if (form === "fewer-total") {
    const n1 = kid();
    let n2 = kid();
    while (n2 === n1) n2 = kid();
    for (;;) {
      const a = ri(31, 60);
      const b = ri(11, 29);
      const c = a - b;
      if (c >= 5 && a + c <= 99)
        return { kind: "two-step", form, a, b, c, item: "leaves", name: n1, name2: n2 };
    }
  }
  // split-compare: a + b is one group (red ribbons), c is the other group.
  const ctx = pick(["horses", "marbles"] as const);
  const n1 = kid();
  let n2 = kid();
  while (n2 === n1) n2 = kid();
  for (;;) {
    const a = ri(11, 19);
    const b = ri(11, 19);
    const red = a + b;
    const c = red + ri(5, 15);
    if (c <= 99)
      return { kind: "two-step", form, a, b, c, item: ctx, name: n1, name2: n2 };
  }
}

/** Kimi's cows (Nov 18 quiz Q4): a cows, b horses — which equations find
 * how many more cows than horses? The missing-addend form (b + ? = a) is
 * the one Alan missed. */
function genChooseEquations(): SchoolProblem {
  for (;;) {
    const a = ri(34, 92);
    const b = ri(11, 29);
    if (a - b < 10) continue;
    const pair = pick([
      ["cows", "horses"],
      ["apples", "oranges"],
      ["red pens", "blue pens"],
      ["stickers", "marbles"],
    ] as const);
    const rows = shuffle([
      { text: `${a} − ? = ${b}`, canUse: true },
      { text: `${a} − ${b} = ?`, canUse: true },
      { text: `${a} + ${b} = ?`, canUse: false },
      { text: `${b} + ? = ${a}`, canUse: true },
      { text: `? − ${a} = ${b}`, canUse: false },
    ]);
    return { kind: "choose-equations", a, b, itemA: pair[0], itemB: pair[1], name: kid(), rows };
  }
}

/** Lesson 9: Elena's model — is the part-whole model drawn right? Half the
 * time the whole and a part are swapped, like on the school sheet. */
function genModelCheck(): SchoolProblem {
  const total = ri(34, 92);
  const part = ri(11, 29);
  const correct = Math.random() < 0.5;
  return { kind: "model-check", total, part, correct, name: kid(), item: pick(["marbles", "stickers", "seashells"] as const) };
}

/** "Ways to Model Word Problems" fluency sheet (Nov 11): the six homework
 * contexts. Every form asks for the missing part, so the answer is always
 * whole − known — only the story changes. Ranges match the sheet (two-digit
 * numbers, answers 14–42); regrouping is preferred, like on the sheet. */
function genWordMissing(): SchoolProblem {
  const ctx = pick(["blocks", "chairs", "buttons", "boxes", "pages", "tents"] as const);
  for (;;) {
    const whole = ri(31, 68);
    const known = ri(11, whole - 10);
    const answer = whole - known;
    if (answer >= 10 && answer <= 45 && (ones(whole) < ones(known) || Math.random() < 0.25)) {
      return { kind: "word-missing", ctx, whole, known };
    }
  }
}

/** "Fewer / less than" (Nov 23 school work): one step, a − b. The three
 * school contexts — jumps ("fewer"), dog weights ("pounds less"), test
 * scores ("points less"). Regrouping is preferred, like on the sheet. */
function genFewer(): SchoolProblem {
  const ctx = pick(["jumps", "pounds", "points"] as const);
  const n1 = kid();
  let n2 = kid();
  while (n2 === n1) n2 = kid();
  if (ctx === "jumps") {
    for (;;) {
      const a = ri(31, 68);
      const b = ri(11, 29);
      if (a - b >= 10 && (ones(a) < ones(b) || Math.random() < 0.25))
        return { kind: "fewer", ctx, name: n1, name2: n2, a, b };
    }
  }
  if (ctx === "pounds") {
    for (;;) {
      const a = ri(21, 45);
      const b = ri(5, 16);
      if (a - b >= 10) return { kind: "fewer", ctx, name: n1, name2: n2, a, b };
    }
  }
  for (;;) {
    const a = ri(61, 99);
    const b = ri(11, 25);
    if (a - b >= 40) return { kind: "fewer", ctx, name: n1, name2: n2, a, b };
  }
}

/** Explain how (Nov 23 school work): the solver got the right answer for
 * a − b — how? The correct explanation is "He subtracted b from a"; the
 * traps are adding, adding the answer, and subtracting backwards. */
function genExplain(): SchoolProblem {
  for (;;) {
    const a = ri(31, 95);
    const b = ri(11, 29);
    const answer = a - b;
    if (answer < 10 || answer > 90 || answer === b) continue; // answer===b duplicates the "added a + b" trap
    if (!(ones(a) < ones(b) || Math.random() < 0.25)) continue;
    const solver = pick(["Ramin", "Tyler", "Mia", "Leo", "Emma", "Noah"] as const);
    const options = shuffle([
      `He subtracted ${b} from ${a}.`,
      `He added ${a} + ${b}.`,
      `He added ${a} + ${answer}.`,
      `He subtracted ${a} from ${b}.`,
    ]);
    return { kind: "explain", solver, a, b, options, correct: options.indexOf(`He subtracted ${b} from ${a}.`) };
  }
}

/** Choose equations for a TOTAL (Nov 29 school work, Shari's camera): a
 * pictures one day, b the next — which equations find how many in all?
 * The additions and "? − part = part" work; the difference forms do not.
 * Mirrors genChooseEquations (the "how many more" version). */
function genChooseTotal(): SchoolProblem {
  for (;;) {
    const a = ri(21, 58);
    const b = ri(14, 39);
    if (a === b) continue;
    const item = pick(["pictures", "stickers", "marbles", "seashells"] as const);
    const rows = shuffle([
      { text: `? = ${a} + ${b}`, canUse: true },
      { text: `? = ${b} + ${a}`, canUse: true },
      { text: `? − ${b} = ${a}`, canUse: true },
      { text: `? = ${Math.max(a, b)} − ${Math.min(a, b)}`, canUse: false },
      { text: `${b} − ? = ${a}`, canUse: false },
    ]);
    return { kind: "choose-total", a, b, item, name: kid(), rows };
  }
}

/** "More than" — find the smaller (Nov 29 school work, Ahmed/Jenna cans):
 * name picked up b more than name2; name picked up a. How many did name2
 * pick up? a − b. Regrouping is preferred, like on the sheet. */
function genMoreThan(): SchoolProblem {
  const n1 = kid();
  let n2 = kid();
  while (n2 === n1) n2 = kid();
  for (;;) {
    const a = ri(34, 92);
    const b = ri(11, 29);
    if (a - b >= 10 && (ones(a) < ones(b) || Math.random() < 0.25))
      return { kind: "more-than", name: n1, name2: n2, item: pick(["cans", "stickers", "marbles", "seashells", "bottle caps"] as const), a, b };
  }
}

/** Reverse number line (Nov 29 school work, Dalila's model): the model
 * jumps back from start to end in three labelled jumps. The child picks
 * the equation it solves: start − (total of the jumps) = end. The three
 * wrong options each change one number, so only reading the model —
 * start, jump total, end — finds the right one. */
function genReverseNumberline(): SchoolProblem {
  for (;;) {
    const end = ri(41, 68);
    const j1 = 10 - ones(end);
    const j2 = pick([10, 20] as const);
    const j3 = ri(2, 8);
    const jumps = [j1, j2, j3];
    const total = j1 + j2 + j3;
    const start = end + total;
    if (start > 99) continue;
    const correct = `${start} − ${total} = ${end}`;
    const options = shuffle([
      correct,
      `${start} − ${total + 10} = ${end}`,
      `${start} − ${total} = ${end + 10}`,
      `${start - 10} − ${total} = ${end}`,
    ]);
    return { kind: "reverse-numberline", name: pick(["Dalila", "Eliza", "Mia", "Emma"] as const), start, end, jumps, options, correct: options.indexOf(correct) };
  }
}

/** Coin values in cents (Lesson 10). */
const COIN_CENTS = { penny: 1, nickel: 5, dime: 10, quarter: 25 } as const;

/** Total value in cents of a set of coins. */
function coinsTotal(q: number, d: number, n: number, p: number): number {
  return 25 * q + 10 * d + 5 * n + p;
}

/** "2 quarters, 3 dimes, 1 nickel, and 4 pennies" — zero counts omitted,
 * singular/plural handled. */
function coinListText(q: number, d: number, n: number, p: number): string {
  const parts: string[] = [];
  if (q) parts.push(`${q} quarter${q > 1 ? "s" : ""}`);
  if (d) parts.push(`${d} dime${d > 1 ? "s" : ""}`);
  if (n) parts.push(`${n} nickel${n > 1 ? "s" : ""}`);
  if (p) parts.push(`${p} penn${p > 1 ? "ies" : "y"}`);
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

/** Per-type value breakdown, e.g. "2 quarters = 50¢ • 3 dimes = 30¢". */
function coinBreakdown(q: number, d: number, n: number, p: number): string {
  const parts: string[] = [];
  if (q) parts.push(`${q} quarter${q > 1 ? "s" : ""} = ${25 * q}¢`);
  if (d) parts.push(`${d} dime${d > 1 ? "s" : ""} = ${10 * d}¢`);
  if (n) parts.push(`${n} nickel${n > 1 ? "s" : ""} = ${5 * n}¢`);
  if (p) parts.push(`${p} penn${p > 1 ? "ies" : "y"} = ${p}¢`);
  return parts.join("  •  ");
}

/** Coins — total value (Lesson 10): a set of coins worth 15–99¢ with at
 * least two kinds of coin, so the child has to count by 25s, 10s, 5s,
 * then 1s. */
function genCoinsTotal(): SchoolProblem {
  for (;;) {
    const quarters = ri(0, 3);
    const dimes = ri(0, 4);
    const nickels = ri(0, 4);
    const pennies = ri(0, 9);
    const kinds = [quarters, dimes, nickels, pennies].filter((c) => c > 0).length;
    const total = coinsTotal(quarters, dimes, nickels, pennies);
    if (kinds >= 2 && total >= 15 && total <= 99)
      return { kind: "coins-total", name: kid(), quarters, dimes, nickels, pennies };
  }
}

/** Coins — one coin's value (Lesson 10): recall 1¢ / 5¢ / 10¢ / 25¢. */
function genCoinValue(): SchoolProblem {
  return { kind: "coin-value", coin: pick(["penny", "nickel", "dime", "quarter"] as const) };
}

/** Every test is a random mix (Nov 29, 2026 — Nurlan's request): the
 * generators are shuffled and the first fourteen are used, so the kinds
 * and their order change every test and Alan can't memorize the sequence.
 * Fourteen problems, like the school test. */
export const GENERATORS: (() => SchoolProblem)[] = [
  // Lesson 9 (two-digit word problems).
  genMissing,
  genYesNo,
  genStartUnknown,
  genTwoStep,
  genChooseEquations,
  genModelCheck,
  genWordMissing,
  genFewer,
  genExplain,
  genChooseTotal,
  genMoreThan,
  genReverseNumberline,
  // Lesson 10 (coins).
  genCoinsTotal,
  genCoinValue,
  // Unit 2 assessment.
  genDecompose,
  genSumWork,
  genTyler,
  genNumberline,
  genStrategy,
  // Fresh kinds (Dec 1 2026) — more variety so tests feel less repetitive.
  genEvenOdd,
  genMakeTen,
];

function genTest(): SchoolProblem[] {
  return shuffle([...GENERATORS])
    .slice(0, 14)
    .map((gen) => gen());
}

// ---------- grading ----------

function grade(p: SchoolProblem, ans: AnswerState): { correct: boolean; feedback: string } {
  switch (p.kind) {
    case "decompose": {
      if (ans.kind !== "decompose") return { correct: false, feedback: "" };
      const correctIdx = p.options.map((o, i) => (o.correct ? i : -1)).filter((i) => i >= 0);
      const ok = ans.selected.length === correctIdx.length && correctIdx.every((i) => ans.selected.includes(i));
      const sum = p.a + p.b;
      const list = p.options.filter((o) => o.correct).map((o) => o.text).join("  •  ");
      return ok
        ? { correct: true, feedback: `Correct! ${p.a} + ${p.b} = ${sum}. The ways that work: ${list}.` }
        : { correct: false, feedback: `${p.a} + ${p.b} = ${sum}. Add up each choice — only the ones that make ${sum} count: ${list}.` };
    }
    case "even-odd": {
      if (ans.kind !== "even-odd") return { correct: false, feedback: "" };
      const correctIdx = p.nums.map((n, i) => ((n % 2 === 0) === p.wantEven ? i : -1)).filter((i) => i >= 0);
      const ok = ans.selected.length === correctIdx.length && correctIdx.every((i) => ans.selected.includes(i));
      const word = p.wantEven ? "even" : "odd";
      const list = p.nums.filter((n) => (n % 2 === 0) === p.wantEven).join(", ");
      return ok
        ? { correct: true, feedback: `Correct! The ${word} numbers are: ${list}.` }
        : { correct: false, feedback: `The ${word} numbers are: ${list}. ${p.wantEven ? "Even" : "Odd"} numbers end in ${p.wantEven ? "0, 2, 4, 6, or 8" : "1, 3, 5, 7, or 9"}.` };
    }
    case "make-ten": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const answer = p.total - p.b;
      const eq = p.first ? `? + ${p.b} = ${p.total}` : `${p.b} + ? = ${p.total}`;
      const ok = Number(ans.value) === answer;
      return ok
        ? { correct: true, feedback: `Correct! ${answer} + ${p.b} = ${p.total}.` }
        : { correct: false, feedback: `${eq} — count up from ${p.b} to ${p.total}: that's ${answer}. So ? = ${answer}.` };
    }
    case "sum-work": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const ok = Number(ans.value) === p.a + p.b;
      return ok
        ? { correct: true, feedback: `Correct! ${p.a} + ${p.b} = ${p.a + p.b}.` }
        : { correct: false, feedback: `${p.a} + ${p.b} = ${p.a + p.b}. Add the ones first (${ones(p.a)} + ${ones(p.b)} = ${ones(p.a) + ones(p.b)}), then the tens.` };
    }
    case "tyler": {
      if (ans.kind !== "yesno") return { correct: false, feedback: "" };
      const right = p.a - p.b;
      const check = p.b + p.wrong;
      return ans.answer === false
        ? { correct: true, feedback: `Right — ${p.name} is wrong. Check with addition: ${p.b} + ${p.wrong} = ${check}, but it should be ${p.a}. The right answer is ${p.a} − ${p.b} = ${right}.` }
        : { correct: false, feedback: `${p.name} is wrong. Check with addition: ${p.b} + ${p.wrong} = ${check}, but it should be ${p.a}. The right answer is ${p.a} − ${p.b} = ${right}.` };
    }
    case "yesno": {
      if (ans.kind !== "table") return { correct: false, feedback: "" };
      const ok = p.rows.every((r, i) => ans.answers[i] === r.canUse);
      const usable = p.rows.filter((r) => r.canUse).map((r) => r.text).join("  •  ");
      return ok
        ? { correct: true, feedback: `All correct! These find ${p.name2}'s ${p.item}: ${usable}.` }
        : { correct: false, feedback: `Not quite. These find ${p.name2}'s ${p.item}: ${usable}. ${p.a} + ${p.b} does not — ${p.name2} has fewer, not more.` };
    }
    case "numberline": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const total = p.jumps.reduce((s, j) => s + j, 0);
      const ok = Number(ans.value) === total;
      const jumps = p.jumps.join(" + ");
      return ok
        ? { correct: true, feedback: `Correct! ${p.name} forgot the first jump (${p.jumps[0]}). ${jumps} = ${total}, so ${p.end} − ${p.start} = ${total}.` }
        : { correct: false, feedback: `${p.name} forgot the first jump (${p.jumps[0]}). Add all the jumps: ${jumps} = ${total}, so ${p.end} − ${p.start} = ${total}.` };
    }
    case "word-sub": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const ok = Number(ans.value) === p.a - p.b;
      return ok
        ? { correct: true, feedback: `Correct! ${p.a} − ${p.b} = ${p.a - p.b} ${p.item} left.` }
        : { correct: false, feedback: `${p.a} − ${p.b} = ${p.a - p.b}. ${p.name} used ${p.b}, so take them away from ${p.a}.` };
    }
    case "missing": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const ok = Number(ans.value) === p.end - p.start;
      return ok
        ? { correct: true, feedback: `Correct! ${p.start} + ? = ${p.end}, so ? = ${p.end} − ${p.start} = ${p.end - p.start}.` }
        : { correct: false, feedback: `This is a "how many more" problem: ${p.start} + ? = ${p.end}. So ? = ${p.end} − ${p.start} = ${p.end - p.start} — do not add the two numbers.` };
    }
    case "word-mc": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const ok = Number(ans.value) === p.a + p.b;
      return ok
        ? { correct: true, feedback: `Correct! ${p.a} + ${p.b} = ${p.a + p.b} pages in all.` }
        : { correct: false, feedback: `"In all" means add: ${p.a} + ${p.b} = ${p.a + p.b} pages.` };
    }
    case "strategy": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const ok = Number(ans.value) === p.a + p.b;
      const model = `One way: break into tens and ones — ${p.a} = ${tens(p.a)} + ${ones(p.a)}, ${p.b} = ${tens(p.b)} + ${ones(p.b)}. Tens: ${tens(p.a)} + ${tens(p.b)} = ${tens(p.a) + tens(p.b)}. Ones: ${ones(p.a)} + ${ones(p.b)} = ${ones(p.a) + ones(p.b)}. Then ${tens(p.a) + tens(p.b)} + ${ones(p.a) + ones(p.b)} = ${p.a + p.b}.`;
      return ok
        ? { correct: true, feedback: `Correct answer: ${p.a + p.b}. ${model}` }
        : { correct: false, feedback: `${p.a} + ${p.b} = ${p.a + p.b}. ${model}` };
    }
    case "start-unknown": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const answer = p.mode === "add" ? p.total - p.b : p.total + p.b;
      const ok = Number(ans.value) === answer;
      const how =
        p.mode === "add"
          ? `Work backwards: ? + ${p.b} = ${p.total}, so ? = ${p.total} − ${p.b} = ${answer}.`
          : `Work backwards: ? − ${p.b} = ${p.total}, so ? = ${p.total} + ${p.b} = ${answer}.`;
      return ok ? { correct: true, feedback: `Correct! ${how}` } : { correct: false, feedback: how };
    }
    case "two-step": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const { answer, how } =
        p.form === "minus-minus"
          ? { answer: p.a - p.b - p.c, how: `Do it in two steps: ${p.a} − ${p.b} = ${p.a - p.b}, then ${p.a - p.b} − ${p.c} = ${p.a - p.b - p.c}.` }
          : p.form === "plus-minus"
            ? { answer: p.a + p.b - p.c, how: `Do it in two steps: ${p.a} + ${p.b} = ${p.a + p.b}, then ${p.a + p.b} − ${p.c} = ${p.a + p.b - p.c}.` }
            : p.form === "minus-plus"
              ? { answer: p.a - p.b + p.c, how: `Do it in two steps: ${p.a} − ${p.b} = ${p.a - p.b}, then ${p.a - p.b} + ${p.c} = ${p.a - p.b + p.c}.` }
              : p.form === "fewer-total"
                ? { answer: p.a + (p.a - p.b), how: `Do it in two steps: ${p.name2} has ${p.a} − ${p.b} = ${p.a - p.b}. Then add both: ${p.a} + ${p.a - p.b} = ${p.a + (p.a - p.b)} in all.` }
                : { answer: p.c - (p.a + p.b), how: `Do it in two steps: first add the two parts of the first group: ${p.a} + ${p.b} = ${p.a + p.b}. Then compare: ${p.c} − ${p.a + p.b} = ${p.c - (p.a + p.b)}.` };
      const ok = Number(ans.value) === answer;
      return ok ? { correct: true, feedback: `Correct! ${how}` } : { correct: false, feedback: how };
    }
    case "choose-equations": {
      if (ans.kind !== "table") return { correct: false, feedback: "" };
      const ok = p.rows.every((r, i) => ans.answers[i] === r.canUse);
      const usable = p.rows.filter((r) => r.canUse).map((r) => r.text).join("  •  ");
      const diff = p.a - p.b;
      return ok
        ? { correct: true, feedback: `All correct! These find how many more: ${usable}.` }
        : { correct: false, feedback: `Not quite. ${p.a} − ${p.b} = ${diff}. These find it: ${usable}. ${p.b} + ? = ${p.a} is the same question as ${p.a} − ${p.b} = ? — a missing addend counts too. ${p.a} + ${p.b} gives the total, not the difference.` };
    }
    case "model-check": {
      if (ans.kind !== "yesno") return { correct: false, feedback: "" };
      const left = p.total - p.part;
      const why = p.correct
        ? `${p.total} is the whole, ${p.part} is one part, and ? is what's left. ${p.total} − ${p.part} = ${left}.`
        : `${p.total} is the whole (what ${p.name} started with), not a part. The parts are ${p.part} and ?. The right model has ${p.total} on top.`;
      const verdict = p.correct ? "The model is correct" : "The model is wrong";
      return ans.answer === p.correct
        ? { correct: true, feedback: `Right — ${verdict}. ${why}` }
        : { correct: false, feedback: `${verdict}. ${why}` };
    }
    case "word-missing": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const answer = p.whole - p.known;
      const ok = Number(ans.value) === answer;
      return ok
        ? { correct: true, feedback: `Correct! The missing part is ${p.whole} − ${p.known} = ${answer}.` }
        : { correct: false, feedback: `The whole is ${p.whole} and one part is ${p.known}. The missing part is ${p.whole} − ${p.known} = ${answer} — do not add the two numbers.` };
    }
    case "fewer": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const answer = p.a - p.b;
      const ok = Number(ans.value) === answer;
      const word = p.ctx === "pounds" ? "less" : "fewer";
      return ok
        ? { correct: true, feedback: `Correct! "${word}" means take away: ${p.a} − ${p.b} = ${answer}.` }
        : { correct: false, feedback: `"${word}" means take away, not add: ${p.a} − ${p.b} = ${answer}. Do not add ${p.a} + ${p.b}.` };
    }
    case "explain": {
      if (ans.kind !== "number" || ans.value === "") return { correct: false, feedback: "" };
      const answer = p.a - p.b;
      const ok = Number(ans.value) === p.correct;
      return ok
        ? { correct: true, feedback: `Right! ${p.solver} subtracted: ${p.a} − ${p.b} = ${answer}.` }
        : { correct: false, feedback: `${p.solver} subtracted to get ${answer}: ${p.a} − ${p.b} = ${answer}. Adding ${p.a} + ${p.b} gives ${p.a + p.b}, not ${answer}.` };
    }
    case "choose-total": {
      if (ans.kind !== "table") return { correct: false, feedback: "" };
      const ok = p.rows.every((r, i) => ans.answers[i] === r.canUse);
      const usable = p.rows.filter((r) => r.canUse).map((r) => r.text).join("  •  ");
      const total = p.a + p.b;
      return ok
        ? { correct: true, feedback: `All correct! These find how many in all: ${usable}.` }
        : { correct: false, feedback: `Not quite. In all means ${p.a} + ${p.b} = ${total}. These find it: ${usable}. ? − ${p.b} = ${p.a} works too — the ? is the total you start with: ${total} − ${p.b} = ${p.a}. But ${p.b} − ? = ${p.a} does not: it starts with ${p.b}, only one part, and you can't take the total ${total} away from it. Subtracting ${Math.max(p.a, p.b)} − ${Math.min(p.a, p.b)} gives the difference, not the total.` };
    }
    case "more-than": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const answer = p.a - p.b;
      const ok = Number(ans.value) === answer;
      return ok
        ? { correct: true, feedback: `Correct! ${p.name} has ${p.b} more, so ${p.name2} has fewer: ${p.a} − ${p.b} = ${answer}.` }
        : { correct: false, feedback: `${p.name} has ${p.b} MORE than ${p.name2}, so ${p.name2} has fewer. Subtract: ${p.a} − ${p.b} = ${answer}. Do not add ${p.a} + ${p.b} — "more" here tells you who has more, not to add.` };
    }
    case "reverse-numberline": {
      if (ans.kind !== "number" || ans.value === "") return { correct: false, feedback: "" };
      const total = p.jumps.reduce((s, j) => s + j, 0);
      const ok = Number(ans.value) === p.correct;
      const jumps = p.jumps.join(" + ");
      return ok
        ? { correct: true, feedback: `Right! The jumps add up to ${jumps} = ${total}, and the model lands on ${p.end}: ${p.start} − ${total} = ${p.end}.` }
        : { correct: false, feedback: `Read the model: it starts at ${p.start}, the jumps add up to ${jumps} = ${total}, and it lands on ${p.end}. So the problem is ${p.start} − ${total} = ${p.end}.` };
    }
    case "coins-total": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const total = coinsTotal(p.quarters, p.dimes, p.nickels, p.pennies);
      const ok = Number(ans.value) === total;
      const bd = coinBreakdown(p.quarters, p.dimes, p.nickels, p.pennies);
      return ok
        ? { correct: true, feedback: `Correct! ${bd}. In all: ${total}¢.` }
        : { correct: false, feedback: `Count the biggest coins first: ${bd}. Add them up: ${total}¢ in all.` };
    }
    case "coin-value": {
      if (ans.kind !== "number") return { correct: false, feedback: "" };
      const cents = COIN_CENTS[p.coin];
      const ok = Number(ans.value) === cents;
      return ok
        ? { correct: true, feedback: `Correct! A ${p.coin} is worth ${cents}¢.` }
        : { correct: false, feedback: `A ${p.coin} is worth ${cents}¢. Remember: penny 1¢, nickel 5¢, dime 10¢, quarter 25¢.` };
    }
  }
}

// ---------- hints (Sensei) ----------

/** Step-by-step hints for each problem, using the problem's own numbers.
 * Revealed one at a time, like a tutor: think first, then the setup, then
 * the full walkthrough. They come AFTER the visual model (see model()). */
function hints(p: SchoolProblem): string[] {
  switch (p.kind) {
    case "decompose": {
      const sum = p.a + p.b;
      const list = p.options.filter((o) => o.correct).map((o) => o.text).join("  •  ");
      return [
        `Add up each choice. Only the ones that make ${sum} are right.`,
        `Break ${p.a} into tens and ones: ${p.a} = ${tens(p.a)} + ${ones(p.a)}. Do the same for ${p.b}.`,
        `The ways that work: ${list}.`,
      ];
    }
    case "even-odd": {
      const word = p.wantEven ? "even" : "odd";
      const list = p.nums.filter((n) => (n % 2 === 0) === p.wantEven).join(", ");
      return [
        `Look at the last digit of each number.`,
        `${p.wantEven ? "Even" : "Odd"} numbers end in ${p.wantEven ? "0, 2, 4, 6, or 8" : "1, 3, 5, 7, or 9"}.`,
        `The ${word} numbers are: ${list}.`,
      ];
    }
    case "make-ten": {
      const answer = p.total - p.b;
      return [
        `Count up from ${p.b} to ${p.total}. How many steps?`,
        `${p.b} + ${answer} = ${p.total}. The missing number makes the total.`,
        `? = ${answer}.`,
      ];
    }
    case "sum-work":
      return [
        "Add the ones first, then the tens.",
        `Ones: ${ones(p.a)} + ${ones(p.b)} = ${ones(p.a) + ones(p.b)}. That's more than 9, so it makes a new ten!`,
        `${p.a} + ${p.b} = ${p.a + p.b}.`,
      ];
    case "tyler": {
      const right = p.a - p.b;
      const check = p.b + p.wrong;
      return [
        `Check with addition. If ${p.a} − ${p.b} = ${p.wrong} were right, then ${p.b} + ${p.wrong} would be ${p.a}.`,
        `${p.b} + ${p.wrong} = ${check}. Is that ${p.a}? No!`,
        `The right answer is ${p.a} − ${p.b} = ${right}.`,
      ];
    }
    case "yesno": {
      const answer = p.a - p.b;
      const usable = p.rows.filter((r) => r.canUse).map((r) => r.text).join("  •  ");
      return [
        `First find the answer: ${p.name2} has ${p.a} − ${p.b} = ${answer} ${p.item}.`,
        `Now put ${answer} where the ? is. If the sentence is true, it's Yes.`,
        `The ones that work: ${usable}.`,
      ];
    }
    case "numberline": {
      const total = p.jumps.reduce((s, j) => s + j, 0);
      return [
        `Count the jumps. ${p.name} forgot one!`,
        `The jumps are ${p.jumps.join(" + ")}.`,
        `Add them all: ${p.jumps.join(" + ")} = ${total}.`,
      ];
    }
    case "word-sub":
      return [
        `${p.name} uses ${p.b} ${p.item}, so take them away from ${p.a}.`,
        `Write it as ${p.a} − ${p.b} = ?`,
        `${p.a} − ${p.b} = ${p.a - p.b}. Check: ${p.a - p.b} + ${p.b} = ${p.a}.`,
      ];
    case "missing": {
      const answer = p.end - p.start;
      return [
        `This is a "how many more" problem: ${p.start} + ? = ${p.end}.`,
        `To find ?, subtract: ${p.end} − ${p.start}.`,
        `? = ${answer}. Check: ${p.start} + ${answer} = ${p.end}.`,
      ];
    }
    case "word-mc":
      return [
        `"In all" means add the two days together.`,
        `${p.a} + ${p.b} = ?`,
        `${p.a} + ${p.b} = ${p.a + p.b} pages.`,
      ];
    case "strategy":
      return [
        "Break both numbers into tens and ones.",
        `${p.a} = ${tens(p.a)} + ${ones(p.a)}, ${p.b} = ${tens(p.b)} + ${ones(p.b)}.`,
        `Tens: ${tens(p.a)} + ${tens(p.b)} = ${tens(p.a) + tens(p.b)}. Ones: ${ones(p.a)} + ${ones(p.b)} = ${ones(p.a) + ones(p.b)}. Total: ${p.a + p.b}.`,
      ];
    case "start-unknown": {
      const answer = p.mode === "add" ? p.total - p.b : p.total + p.b;
      return p.mode === "add"
        ? [
            "The start is missing — work backwards!",
            `? + ${p.b} = ${p.total}, so ? = ${p.total} − ${p.b}.`,
            `? = ${answer}. Check: ${answer} + ${p.b} = ${p.total}.`,
          ]
        : [
            "The start is missing — work backwards!",
            `? − ${p.b} = ${p.total}, so ? = ${p.total} + ${p.b}.`,
            `? = ${answer}. Check: ${answer} − ${p.b} = ${p.total}.`,
          ];
    }
    case "two-step": {
      if (p.form === "minus-minus") {
        const first = p.a - p.b;
        const answer = first - p.c;
        return [
          "Do it in two steps — one gift at a time.",
          `First: ${p.a} − ${p.b} = ${first}.`,
          `Then: ${first} − ${p.c} = ${answer}.`,
        ];
      }
      if (p.form === "plus-minus") {
        const first = p.a + p.b;
        const answer = first - p.c;
        return [
          "Do it in two steps. First add what he gets, then take away what he uses.",
          `First: ${p.a} + ${p.b} = ${first}.`,
          `Then: ${first} − ${p.c} = ${answer}.`,
        ];
      }
      if (p.form === "minus-plus") {
        const first = p.a - p.b;
        const answer = first + p.c;
        return [
          "Do it in two steps. First take away what she hands out, then add what she makes.",
          `First: ${p.a} − ${p.b} = ${first}.`,
          `Then: ${first} + ${p.c} = ${answer}.`,
        ];
      }
      if (p.form === "fewer-total") {
        const second = p.a - p.b;
        const answer = p.a + second;
        return [
          "Two steps: first find how many the second person has, then add both together.",
          `First: ${p.name2} has ${p.a} − ${p.b} = ${second}.`,
          `Then: ${p.a} + ${second} = ${answer} in all.`,
        ];
      }
      const group = p.a + p.b;
      const answer = p.c - group;
      return [
        "Two steps — and watch the trap: add the two parts of the FIRST group first.",
        `First: ${p.a} + ${p.b} = ${group}. Do not add a red part to the blue number!`,
        `Then compare: ${p.c} − ${group} = ${answer}.`,
      ];
    }
    case "choose-equations": {
      const diff = p.a - p.b;
      const usable = p.rows.filter((r) => r.canUse).map((r) => r.text).join("  •  ");
      return [
        `First find the answer: ${p.a} − ${p.b} = ${diff}. Now put ${diff} where the ? is.`,
        `${p.b} + ? = ${p.a} is the same question as ${p.a} − ${p.b} = ?. Check EVERY row — don't stop after two!`,
        `The ones that work: ${usable}.`,
      ];
    }
    case "model-check": {
      const left = p.total - p.part;
      return [
        "In a part-whole model, the whole goes on top and the parts go below.",
        `What did ${p.name} start with? ${p.total} — that's the whole.`,
        p.correct
          ? `The model is right: ${p.total} on top, ${p.part} and ? below. ${p.total} − ${p.part} = ${left}.`
          : `The model is wrong: it puts ${p.total} as a part, but ${p.total} is the whole. The right model has ${p.total} on top.`,
      ];
    }
    case "word-missing": {
      const answer = p.whole - p.known;
      return [
        `The whole is ${p.whole} and one part is ${p.known}. What's the missing part?`,
        `To find it, subtract: ${p.whole} − ${p.known} = ?`,
        `${p.whole} − ${p.known} = ${answer}. Check: ${p.known} + ${answer} = ${p.whole}.`,
      ];
    }
    case "fewer": {
      const answer = p.a - p.b;
      const word = p.ctx === "pounds" ? "less" : "fewer";
      return [
        `"${word}" means take away, not add.`,
        `Write it as ${p.a} − ${p.b} = ?`,
        `${p.a} − ${p.b} = ${answer}. Check: ${answer} + ${p.b} = ${p.a}.`,
      ];
    }
    case "explain": {
      const answer = p.a - p.b;
      return [
        `What did ${p.solver} do with ${p.a} and ${p.b} to get ${answer}?`,
        `The answer is ${p.a} − ${p.b} = ${answer}. Which choice says that?`,
        `${p.solver} subtracted: ${p.a} − ${p.b} = ${answer}.`,
      ];
    }
    case "choose-total": {
      const total = p.a + p.b;
      const usable = p.rows.filter((r) => r.canUse).map((r) => r.text).join("  •  ");
      return [
        `First find the answer: ${p.a} + ${p.b} = ${total}. Now put ${total} where the ? is.`,
        `? − ${p.b} = ${p.a} also finds the total — the ? comes first. But ${p.b} − ? = ${p.a} starts with ${p.b}, only one part. Check EVERY row!`,
        `The ones that work: ${usable}.`,
      ];
    }
    case "more-than": {
      const answer = p.a - p.b;
      return [
        `${p.name} has MORE. So ${p.name2} has fewer — will you add or subtract?`,
        `Write it as ${p.a} − ${p.b} = ?`,
        `${p.a} − ${p.b} = ${answer}. Check: ${answer} + ${p.b} = ${p.a}.`,
      ];
    }
    case "reverse-numberline": {
      const total = p.jumps.reduce((s, j) => s + j, 0);
      const jumps = p.jumps.join(" + ");
      return [
        `Read the model: where does it start, and where does it land?`,
        `Add the jumps: ${jumps} = ${total}. That's how far it went back.`,
        `Start − jumps = end: ${p.start} − ${total} = ${p.end}.`,
      ];
    }
    case "coins-total": {
      const total = coinsTotal(p.quarters, p.dimes, p.nickels, p.pennies);
      const bd = coinBreakdown(p.quarters, p.dimes, p.nickels, p.pennies);
      return [
        `Coin values: quarter 25¢, dime 10¢, nickel 5¢, penny 1¢. Count the biggest coins first.`,
        `${bd}.`,
        `Add them up: ${total}¢ in all.`,
      ];
    }
    case "coin-value": {
      const cents = COIN_CENTS[p.coin];
      const rel =
        p.coin === "penny"
          ? `A penny is the smallest coin — just 1 cent.`
          : p.coin === "nickel"
            ? `A nickel is worth 5 pennies.`
            : p.coin === "dime"
              ? `A dime is worth 2 nickels: 5 + 5 = 10.`
              : `Four quarters make a dollar: 25 + 25 + 25 + 25 = 100.`;
      return [`Coin values: penny 1¢, nickel 5¢, dime 10¢, quarter 25¢.`, rel, `A ${p.coin} is worth ${cents}¢.`];
    }
  }
}

// ---------- small pieces ----------

/** Column arithmetic, the way the child writes it on the pad: the numbers
 * stacked, the operator on the left, a line, and "?" where the answer goes.
 * The model shows HOW to set the problem up — never the answer. */
function ColumnMath({ rows, op }: { rows: (number | string)[]; op: "+" | "−" }) {
  return (
    <div className="inline-block text-right font-black text-foreground">
      {rows.map((r, i) => (
        <div key={i} className="flex items-baseline justify-end gap-2 text-4xl leading-tight">
          <span className="w-6 text-left text-3xl">{i === 0 ? "" : op}</span>
          <span>{r}</span>
        </div>
      ))}
      <div className="my-1 border-t-[3px] border-foreground" />
      <div className="flex items-baseline justify-end gap-2 text-4xl leading-tight">
        <span className="w-6" />
        <span className="text-[var(--dojo-primary)]">?</span>
      </div>
    </div>
  );
}

/** Break both numbers into tens and ones — the setup for the "strategy"
 * and "decompose" problems. Shows the method, not the answer. */
function TensOnesSplit({ a, b }: { a: number; b: number }) {
  return (
    <div className="text-2xl font-black leading-snug text-foreground">
      <div>
        {a} = {tens(a)} + {ones(a)}
      </div>
      <div>
        {b} = {tens(b)} + {ones(b)}
      </div>
    </div>
  );
}

/** The visual model Sensei shows first: how to set the problem up, the way
 * the child writes it on the pad — column math, a tens/ones split, or the
 * right part-whole diagram. The answer is always "?", never filled in.
 * Exception: the number-line problem is an explain-the-error problem, so
 * its model is a guiding question, not a column — a column would just hand
 * the child the sum of the jumps. */
function model(p: SchoolProblem): ReactNode {
  switch (p.kind) {
    case "missing":
      return <ColumnMath rows={[p.end, p.start]} op="−" />;
    case "yesno":
      return <ColumnMath rows={[p.a, p.b]} op="−" />;
    case "start-unknown":
      return p.mode === "add" ? <ColumnMath rows={[p.total, p.b]} op="−" /> : <ColumnMath rows={[p.total, p.b]} op="+" />;
    case "two-step":
      if (p.form === "minus-minus")
        return (
          <div className="flex items-center gap-3">
            <ColumnMath rows={[p.a, p.b]} op="−" />
            <span className="text-3xl font-black text-foreground">→</span>
            <ColumnMath rows={["?", p.c]} op="−" />
          </div>
        );
      if (p.form === "plus-minus")
        return (
          <div className="flex items-center gap-3">
            <ColumnMath rows={[p.a, p.b]} op="+" />
            <span className="text-3xl font-black text-foreground">→</span>
            <ColumnMath rows={["?", p.c]} op="−" />
          </div>
        );
      if (p.form === "minus-plus")
        return (
          <div className="flex items-center gap-3">
            <ColumnMath rows={[p.a, p.b]} op="−" />
            <span className="text-3xl font-black text-foreground">→</span>
            <ColumnMath rows={["?", p.c]} op="+" />
          </div>
        );
      if (p.form === "fewer-total")
        return (
          <div className="flex items-center gap-3">
            <ColumnMath rows={[p.a, p.b]} op="−" />
            <span className="text-3xl font-black text-foreground">→</span>
            <ColumnMath rows={[p.a, "?"]} op="+" />
          </div>
        );
      return (
        <div className="flex items-center gap-3">
          <ColumnMath rows={[p.a, p.b]} op="+" />
          <span className="text-3xl font-black text-foreground">→</span>
          <ColumnMath rows={[p.c, "?"]} op="−" />
        </div>
      );
    case "choose-equations":
      return <ColumnMath rows={[p.a, p.b]} op="−" />;
    case "sum-work":
      return <ColumnMath rows={[p.a, p.b]} op="+" />;
    case "tyler":
      return <ColumnMath rows={[p.b, p.wrong]} op="+" />;
    case "word-sub":
      return <ColumnMath rows={[p.a, p.b]} op="−" />;
    case "word-mc":
      return <ColumnMath rows={[p.a, p.b]} op="+" />;
    case "numberline":
      // Explain-the-error problem: the column would hand the child the
      // answer (just add the jumps). School-style: a guiding question that
      // sends the child back to the number line to find the forgotten jump.
      return (
        <div className="text-center text-lg font-bold leading-snug text-foreground">
          Count the jumps on the number line. {p.name} got {p.claimed} — how many jumps did she add? Which one did she forget?
        </div>
      );
    case "strategy":
    case "decompose":
      return <TensOnesSplit a={p.a} b={p.b} />;
    case "even-odd":
      return (
        <div className="text-center text-lg font-bold leading-snug text-foreground">
          Even numbers end in 0, 2, 4, 6, 8. Odd numbers end in 1, 3, 5, 7, 9. Check the last digit!
        </div>
      );
    case "make-ten":
      return <ColumnMath rows={[p.total, p.b]} op="−" />;
    case "model-check":
      return <PartWholeModel whole={String(p.total)} part1={String(p.part)} part2="?" />;
    case "word-missing":
      return <ColumnMath rows={[p.whole, p.known]} op="−" />;
    case "fewer":
      return <ColumnMath rows={[p.a, p.b]} op="−" />;
    case "explain":
      return <ColumnMath rows={[p.a, p.b]} op="−" />;
    case "choose-total":
      return <ColumnMath rows={[p.a, p.b]} op="+" />;
    case "more-than":
      return <ColumnMath rows={[p.a, p.b]} op="−" />;
    case "reverse-numberline":
      // Read-the-model problem: a column would hand over the jump total.
      // A guiding question sends the child back to the number line.
      return (
        <div className="text-center text-lg font-bold leading-snug text-foreground">
          Look at the number line. It starts at {p.start} and lands on {p.end}. Add the jumps — how far back did it go?
        </div>
      );
    case "coins-total": {
      // Show what each kind of coin is worth; the child adds them up.
      const rows: string[] = [];
      if (p.quarters) rows.push(`${p.quarters} quarter${p.quarters > 1 ? "s" : ""} = ${25 * p.quarters}¢`);
      if (p.dimes) rows.push(`${p.dimes} dime${p.dimes > 1 ? "s" : ""} = ${10 * p.dimes}¢`);
      if (p.nickels) rows.push(`${p.nickels} nickel${p.nickels > 1 ? "s" : ""} = ${5 * p.nickels}¢`);
      if (p.pennies) rows.push(`${p.pennies} penn${p.pennies > 1 ? "ies" : "y"} = ${p.pennies}¢`);
      return (
        <div className="text-center text-lg font-bold leading-snug text-foreground">
          {rows.map((r, i) => (
            <div key={i}>{r}</div>
          ))}
          <div className="mt-1">Add them up — how many cents in all?</div>
        </div>
      );
    }
    case "coin-value":
      // Reference chart of the coin values.
      return (
        <div className="text-center text-lg font-bold leading-snug text-foreground">
          <div>penny = 1¢</div>
          <div>nickel = 5¢</div>
          <div>dime = 10¢</div>
          <div>quarter = 25¢</div>
        </div>
      );
  }
}

/** Numbered badge like on the school paper. */
function NumBadge({ n }: { n: number }) {
  return (
    <span className="mr-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-foreground/60 text-base font-black text-white">
      {n}
    </span>
  );
}

/** The "Solution ___" answer line from the paper. */
function AnswerLine({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <div className="mt-2 flex items-end gap-2">
      <span className="text-lg font-black text-foreground">{label ?? "Solution"}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
        placeholder="?"
        aria-label="Answer"
        className="w-24 border-b-2 border-foreground/50 bg-transparent pb-0 text-center text-3xl font-black text-[var(--dojo-primary)] outline-none placeholder:text-foreground/30 focus:border-[var(--dojo-primary)]"
      />
    </div>
  );
}

/** Number line with jump arcs, like Eliza's model on the test. */
function NumberLine({ start, jumps }: { start: number; jumps: number[] }) {
  const points = [start];
  jumps.forEach((j) => points.push(points[points.length - 1] + j));
  const end = points[points.length - 1];
  const W = 340;
  const H = 96;
  const pad = 24;
  const x = (v: number) => pad + ((v - start) / (end - start)) * (W - pad * 2);
  const y = 66;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full max-w-md">
      <line x1={8} y1={y} x2={W - 8} y2={y} stroke="#334155" strokeWidth={2} markerEnd="url(#arrow)" />
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6" fill="none" stroke="#334155" strokeWidth={1.5} />
        </marker>
      </defs>
      {points.map((p, i) => (
        <g key={i}>
          <line x1={x(p)} y1={y - 6} x2={x(p)} y2={y + 6} stroke="#334155" strokeWidth={2} />
          <text x={x(p)} y={y + 22} textAnchor="middle" fontSize={14} fontWeight={700} fill="#334155">
            {p}
          </text>
        </g>
      ))}
      {jumps.map((j, i) => {
        const x1 = x(points[i]);
        const x2 = x(points[i + 1]);
        const mx = (x1 + x2) / 2;
        return (
          <g key={i}>
            <path d={`M ${x1} ${y - 4} Q ${mx} ${y - 44} ${x2} ${y - 4}`} fill="none" stroke="#334155" strokeWidth={1.5} markerEnd="url(#arrow)" />
            <text x={mx} y={y - 34} textAnchor="middle" fontSize={14} fontWeight={700} fill="#334155">
              {j}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Part-whole model: one whole box on top, two part boxes below. */
function PartWholeModel({ whole, part1, part2 }: { whole: string; part1: string; part2: string }) {
  const box = "flex h-12 w-24 items-center justify-center rounded-lg border-2 border-foreground/50 bg-white text-2xl font-black text-foreground";
  return (
    <div className="mt-3 flex flex-col items-center">
      <div className={box}>{whole}</div>
      <div className="h-3 w-px bg-foreground/50" />
      <div className="flex gap-2">
        <div className={box}>{part1}</div>
        <div className={box}>{part2}</div>
      </div>
    </div>
  );
}

/** Visual hint shown ON the problem (Dec 1, 2026 — Nurlan's request):
 * for the kinds where Alan gets stuck on WHAT to find (the ? is not at
 * the end, or there is a hidden first step), a picture of the structure
 * sits right under the story so he can see it himself instead of asking.
 * Part-whole kinds get the bar model (whole on top, parts below, ? on
 * the missing piece); two-step problems get the two-step plan. The
 * picture shows the structure only — Alan still chooses and computes. */
function ProblemVisual({ problem }: { problem: SchoolProblem }) {
  const caption = <p className="mt-1 text-center text-sm font-bold text-foreground/50">Whole on top, parts below — find the ?</p>;
  switch (problem.kind) {
    case "start-unknown":
      return problem.mode === "add" ? (
        <div>
          <PartWholeModel whole={String(problem.total)} part1="?" part2={String(problem.b)} />
          {caption}
        </div>
      ) : (
        <div>
          <PartWholeModel whole="?" part1={String(problem.total)} part2={String(problem.b)} />
          {caption}
        </div>
      );
    case "word-missing": {
      const startMissing = problem.ctx === "chairs" || problem.ctx === "buttons" || problem.ctx === "tents";
      return (
        <div>
          <PartWholeModel
            whole={String(problem.whole)}
            part1={startMissing ? "?" : String(problem.known)}
            part2={startMissing ? String(problem.known) : "?"}
          />
          {caption}
        </div>
      );
    }
    case "missing":
      return (
        <div>
          <PartWholeModel whole={String(problem.end)} part1={String(problem.start)} part2="?" />
          {caption}
        </div>
      );
    case "fewer":
    case "more-than":
      return (
        <div>
          <PartWholeModel whole={String(problem.a)} part1="?" part2={String(problem.b)} />
          {caption}
        </div>
      );
    case "two-step": {
      const step =
        problem.form === "minus-minus"
          ? [`${problem.a} − ${problem.b} = ?`, `? − ${problem.c} = ?`]
          : problem.form === "plus-minus"
            ? [`${problem.a} + ${problem.b} = ?`, `? − ${problem.c} = ?`]
            : problem.form === "minus-plus"
              ? [`${problem.a} − ${problem.b} = ?`, `? + ${problem.c} = ?`]
              : problem.form === "fewer-total"
                ? [`${problem.a} − ${problem.b} = ?`, `${problem.a} + ? = ?`]
                : [`${problem.a} + ${problem.b} = ?`, `${problem.c} − ? = ?`];
      const box = "flex flex-col items-center rounded-lg border-2 border-foreground/50 bg-white px-3 py-2";
      return (
        <div className="mt-3 flex flex-col items-center gap-1">
          <div className="flex items-center gap-2">
            <div className={box}>
              <span className="text-xs font-black text-foreground/50">STEP 1</span>
              <span className="text-xl font-black text-foreground">{step[0]}</span>
            </div>
            <span className="text-2xl font-black text-foreground">→</span>
            <div className={box}>
              <span className="text-xs font-black text-foreground/50">STEP 2</span>
              <span className="text-xl font-black text-foreground">{step[1]}</span>
            </div>
          </div>
          <p className="text-center text-sm font-bold text-foreground/50">Two steps — do Step 1 first, then use it in Step 2.</p>
        </div>
      );
    }
    default:
      return null;
  }
}

/** Sensei help — the visual model first (how to set it up, no answer),
 * then the text hints one at a time, like a tutor. */
function HelpBox({ model, hints, level, onLevel }: { model: ReactNode; hints: string[]; level: number; onLevel: (l: number) => void }) {
  const total = hints.length + 1;
  if (level === 0) {
    return (
      <button
        type="button"
        onClick={() => onLevel(1)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--dojo-primary)]/50 bg-[var(--dojo-primary)]/5 px-4 py-3 text-lg font-black text-[var(--dojo-primary)] transition-transform active:scale-95"
      >
        🥋 Stuck? Ask Sensei for a hint
      </button>
    );
  }
  return (
    <div className="mt-4 rounded-2xl border-2 border-[var(--dojo-primary)]/40 bg-[var(--dojo-primary)]/5 p-3">
      <div className="mb-2 text-base font-black text-[var(--dojo-primary)]">🥋 Sensei says:</div>
      <div className="mb-2 flex justify-center py-1">{model}</div>
      {hints.slice(0, level - 1).map((h, i) => (
        <p key={i} className="mb-2 text-base font-bold leading-snug text-foreground last:mb-0">
          {i + 1}. {h}
        </p>
      ))}
      {level < total && (
        <button
          type="button"
          onClick={() => onLevel(level + 1)}
          className="mt-2 rounded-full bg-[var(--dojo-primary)] px-4 py-2 text-base font-black text-white transition-transform active:scale-95"
        >
          Still stuck? Next hint →
        </button>
      )}
    </div>
  );
}

// ---------- problem view ----------

function ProblemView({
  problem,
  index,
  answer,
  onAnswer,
}: {
  problem: SchoolProblem;
  index: number;
  answer: AnswerState;
  onAnswer: (a: AnswerState) => void;
}) {
  const n = index + 1;
  const num = (v: string) => onAnswer({ kind: "number", value: v });
  const numVal = answer.kind === "number" ? answer.value : "";

  switch (problem.kind) {
    case "decompose": {
      const sel = answer.kind === "decompose" ? answer.selected : [];
      const toggle = (i: number) =>
        onAnswer({ kind: "decompose", selected: sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i] });
      const letters = ["A", "B", "C", "D", "E", "F"];
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.intro ?? "The table shows the number of shirts in a store."}
          </p>
          <table className="my-3 w-56 border-2 border-foreground/40 text-center text-lg">
            <tbody>
              <tr className="border-b-2 border-foreground/40">
                <td className="border-r-2 border-foreground/40 px-3 py-1 text-left font-bold">{problem.itemA}</td>
                <td className="px-3 py-1">{problem.a}</td>
              </tr>
              <tr>
                <td className="border-r-2 border-foreground/40 px-3 py-1 text-left font-bold">{problem.itemB}</td>
                <td className="px-3 py-1">{problem.b}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-lg leading-snug text-foreground">
            {problem.who ?? "The manager"} wants to know the total number of {problem.noun ?? "shirts"}. Which addition problems show a way to find {problem.a} + {problem.b}?
            Choose all the correct answers.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {problem.options.map((o, i) => {
              const on = sel.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggle(i)}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-xl font-bold transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)]/10" : "border-foreground/20 bg-white"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base font-black ${
                      on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/40 text-foreground"
                    }`}
                  >
                    {letters[i]}
                  </span>
                  <span className="text-foreground">{o.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    case "even-odd": {
      const sel = answer.kind === "even-odd" ? answer.selected : [];
      const toggle = (i: number) =>
        onAnswer({ kind: "even-odd", selected: sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i] });
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            Choose all the {problem.wantEven ? "even" : "odd"} numbers.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {problem.nums.map((num, i) => {
              const on = sel.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggle(i)}
                  className={`flex h-14 w-16 items-center justify-center rounded-xl border-2 text-2xl font-black transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/20 bg-white text-foreground"
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    case "make-ten":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            What number makes {problem.total}? {problem.first ? `? + ${problem.b} = ${problem.total}` : `${problem.b} + ? = ${problem.total}`}
          </p>
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "sum-work":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            What is the sum of {problem.a} and {problem.b}? Show your work.
          </p>
          <p className="mt-2 text-3xl font-black text-[var(--dojo-primary)]">
            {problem.a} + {problem.b} = ___
          </p>
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "tyler":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} solved this subtraction problem.
          </p>
          <p className="mt-2 text-center text-2xl font-black leading-snug text-foreground">
            {problem.a}
            <br />− {problem.b}
            <br />
            <span className="inline-block w-24 border-t-2 border-foreground/60" />
            <br />
            {problem.wrong}
          </p>
          <p className="mt-2 text-lg leading-snug text-foreground">
            Is {problem.name}&rsquo;s answer correct? Explain how you can use addition to check the answer.
          </p>
          <div className="mt-3 flex gap-2">
            {(["Yes", "No"] as const).map((label) => {
              const val = label === "Yes";
              const on = answer.kind === "yesno" && answer.answer === val;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onAnswer({ kind: "yesno", answer: val })}
                  className={`flex-1 rounded-2xl border-2 px-4 py-3 text-xl font-black transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/20 bg-white text-foreground"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="mt-3">
            <WritingPad label="Explain — write how to check with addition." />
          </div>
        </div>
      );
    case "yesno": {
      const vals = answer.kind === "table" ? answer.answers : [null, null, null, null];
      const set = (i: number, v: boolean) => {
        const next = [...vals];
        next[i] = v;
        onAnswer({ kind: "table", answers: next });
      };
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name1} has {problem.a} {problem.item}. {problem.name2} has {problem.b} fewer {problem.item} than {problem.name1}. How many{" "}
            {problem.item} does {problem.name2} have?
          </p>
          <p className="mt-2 text-lg leading-snug text-foreground">
            Decide if each equation can be used to find the number of {problem.item} {problem.name2} has. Choose Yes or No for each equation.
          </p>
          <table className="mt-3 w-full border-2 border-foreground/40 text-center">
            <thead>
              <tr className="border-b-2 border-foreground/40 bg-foreground/5">
                <th className="px-2 py-2 text-left text-base">Equation</th>
                <th className="px-2 py-2 text-base">Yes</th>
                <th className="px-2 py-2 text-base">No</th>
              </tr>
            </thead>
            <tbody>
              {problem.rows.map((r, i) => (
                <tr key={i} className="border-b border-foreground/20">
                  <td className="px-2 py-2 text-left text-lg font-bold text-foreground">{r.text}</td>
                  {([true, false] as const).map((v) => (
                    <td key={String(v)} className="px-2 py-2">
                      <button
                        type="button"
                        onClick={() => set(i, v)}
                        className={`h-11 w-11 rounded-full border-2 text-base font-black transition-transform active:scale-95 ${
                          vals[i] === v ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/40 bg-white text-foreground"
                        }`}
                      >
                        {v ? "✓" : "✕"}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "numberline":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} drew this model to solve a subtraction problem. {problem.name} said she solved {problem.end} − {problem.start} ={" "}
            {problem.claimed}. Her teacher says her answer is not correct.
          </p>
          <NumberLine start={problem.start} jumps={problem.jumps} />
          <p className="mt-2 text-lg leading-snug text-foreground">Explain {problem.name}&rsquo;s error and how she can fix it.</p>
          <div className="mt-3">
            <WritingPad label="Explain — what did she forget?" />
          </div>
          <div className="mt-2 flex items-end gap-2">
            <span className="text-lg font-black text-foreground">The right answer is</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={numVal}
              onChange={(e) => num(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="?"
              aria-label="Correct answer"
              className="w-20 border-b-2 border-foreground/50 bg-transparent pb-0 text-center text-3xl font-black text-[var(--dojo-primary)] outline-none placeholder:text-foreground/30 focus:border-[var(--dojo-primary)]"
            />
          </div>
        </div>
      );
    case "word-sub":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} has {problem.a} {problem.item}. {problem.name} uses {problem.b} of them to make a bracelet. How many {problem.item}{" "}
            does {problem.name} have now? Find {problem.a} − {problem.b}. Show your work.
          </p>
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "missing":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />A garden has {problem.start} {problem.item}. Then more {problem.item} are planted. Now there are {problem.end}{" "}
            {problem.item} in the garden. How many more {problem.item} were planted? Show your work.
          </p>
          <ProblemVisual problem={problem} />
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "word-missing": {
      const story =
        problem.ctx === "blocks"
          ? `Tony has ${problem.known} building blocks. Then he buys more blocks. Now he has ${problem.whole} blocks. How many blocks does Tony buy?`
          : problem.ctx === "chairs"
            ? `There are some chairs in the art room. Mrs. Lopez brings in ${problem.known} more chairs. Now there are ${problem.whole} chairs. How many chairs were in the room at the start?`
            : problem.ctx === "buttons"
              ? `Jen has some buttons. She gets ${problem.known} more buttons from her mom. Now she has ${problem.whole} buttons. How many buttons did Jen have to begin with?`
              : problem.ctx === "boxes"
                ? `Colby packs ${problem.whole} boxes in one day. He packs ${problem.known} boxes in the morning and some boxes after lunch. How many boxes does Colby pack after lunch?`
                : problem.ctx === "pages"
                  ? `Ayanna reads ${problem.known} pages of her book at school. Later she reads more pages at home. Now she has read ${problem.whole} pages. How many pages does Ayanna read at home?`
                  : `The camp has some tents. Campers set up ${problem.known} more tents. Now the camp has ${problem.whole} tents. How many tents did the camp have to begin with?`;
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {story} Show your work.
          </p>
          <ProblemVisual problem={problem} />
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    }
    case "fewer": {
      const story =
        problem.ctx === "jumps"
          ? `${problem.name} makes ${problem.a} jumps with a jump rope. ${problem.name2} makes ${problem.b} fewer jumps. How many jumps does ${problem.name2} make?`
          : problem.ctx === "pounds"
            ? `A beagle weighs ${problem.a} pounds. A pug weighs ${problem.b} pounds less than the beagle. How many pounds does the pug weigh?`
            : `${problem.name}'s math test score is ${problem.a}. ${problem.name2}'s score is ${problem.b} points less than ${problem.name}'s score. What is ${problem.name2}'s score?`;
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {story} Show your work.
          </p>
          <ProblemVisual problem={problem} />
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    }
    case "explain": {
      const letters = ["A", "B", "C", "D"];
      const chosen = numVal === "" ? null : Number(numVal);
      const answer = problem.a - problem.b;
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.solver} solved {problem.a} − {problem.b} and got the right answer, {answer}. How did {problem.solver} get the answer? Choose
            the best explanation.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {problem.options.map((text, i) => {
              const on = chosen === i;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => num(String(i))}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-xl font-bold transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)]/10" : "border-foreground/20 bg-white"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base font-black ${
                      on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/40 text-foreground"
                    }`}
                  >
                    {letters[i]}
                  </span>
                  <span className="text-foreground">{text}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3">
            <WritingPad label="Explain — write it in your own words too." />
          </div>
        </div>
      );
    }
    case "word-mc": {
      const letters = ["A", "B", "C", "D"];
      const chosen = numVal === "" ? null : Number(numVal);
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            Mike reads {problem.a} pages of a book on Monday and {problem.b} pages on Tuesday. How many pages does Mike read in all?
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {problem.options.map((v, i) => {
              const on = chosen === v;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => num(String(v))}
                  className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-3 text-left text-xl font-black transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/20 bg-white text-foreground"
                  }`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-current text-sm">{letters[i]}</span>
                  {v}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    case "strategy":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            What strategy would you use to solve {problem.a} + {problem.b}? Explain and then solve.
          </p>
          <div className="mt-3">
            <WritingPad label="Explain your strategy." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "start-unknown":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.mode === "add"
              ? `${problem.name} had some ${problem.item}. Then ${problem.name} got ${problem.b} more. Now ${problem.name} has ${problem.total} ${problem.item}. How many ${problem.item} did ${problem.name} have in the beginning?`
              : problem.ctx === "books"
                ? `Some books are on a shelf. Students take ${problem.b} books from the shelf. Then there are ${problem.total} books on the shelf. How many books are on the shelf to begin with?`
                : problem.ctx === "ducks"
                  ? `There are some ducks in a pond. Then ${problem.b} ducks fly away. Now there are ${problem.total} ducks in the pond. How many ducks are in the pond at the start?`
                  : problem.ctx === "bats"
                    ? `A sports store sells baseball bats. In one week, ${problem.b} bats are sold. Then the store has ${problem.total} bats left. How many bats does the store have to begin with?`
                    : problem.ctx === "apples"
                      ? `Kevin picks some apples. He uses ${problem.b} of the apples to make pies. He has ${problem.total} apples left. How many apples does Kevin pick?`
                      : problem.ctx === "grapes"
                        ? `Rick has some grapes. Rick eats ${problem.b} of the grapes. Then he has ${problem.total} grapes left. How many grapes does Rick start with?`
                        : problem.ctx === "park"
                          ? `Students help clean the park. At noon, ${problem.b} students go home. Now there are ${problem.total} students cleaning the park. How many students helped at the start?`
                          : problem.item === "eggs"
                            ? `A dinosaur had some eggs in a nest. After ${problem.b} eggs hatched, there were still ${problem.total}. How many were in the nest in the beginning?`
                            : `${problem.name} had some ${problem.item}. ${problem.name} gave ${problem.b} away. Now ${problem.name} has ${problem.total} left. How many ${problem.item} did ${problem.name} have in the beginning?`}
          </p>
          <ProblemVisual problem={problem} />
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "two-step":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.form === "minus-minus"
              ? `${problem.name} found ${problem.a} ${problem.item}. ${problem.name} gave ${problem.b} to a museum and ${problem.c} to a friend. How many ${problem.item} does ${problem.name} have left? Show your work.`
              : problem.form === "plus-minus"
                ? `${problem.name} has ${problem.a} building blocks. ${problem.name} gets ${problem.b} more building blocks. Then ${problem.name} uses ${problem.c} building blocks to make a barn. How many building blocks does ${problem.name} have left? Show your work.`
                : problem.form === "minus-plus"
                  ? `${problem.name} makes ${problem.a} fruit cups for field day. ${problem.name} hands out ${problem.b} fruit cups. Then ${problem.name} makes ${problem.c} more fruit cups. How many fruit cups does ${problem.name} have now? Show your work.`
                  : problem.form === "fewer-total"
                    ? `${problem.name} finds ${problem.a} leaves. ${problem.name2} finds ${problem.b} fewer leaves than ${problem.name}. How many leaves do they find in all? Show your work.`
                    : problem.item === "horses"
                      ? `At the fair, ${problem.a} small horses and ${problem.b} large horses win a red ribbon. ${problem.c} horses win a blue ribbon. How many fewer horses win a red ribbon than a blue ribbon? Show your work.`
                      : `${problem.name} has ${problem.a} red marbles and ${problem.b} blue marbles. ${problem.name2} has ${problem.c} marbles. How many fewer marbles does ${problem.name} have than ${problem.name2}? Show your work.`}
          </p>
          <ProblemVisual problem={problem} />
          <div className="mt-3">
            <WritingPad label="Show your work — step 1, then step 2." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "choose-equations": {
      const vals = answer.kind === "table" ? answer.answers : [null, null, null, null, null];
      const set = (i: number, v: boolean) => {
        const next = [...vals];
        next[i] = v;
        onAnswer({ kind: "table", answers: next });
      };
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} has {problem.a} {problem.itemA} and {problem.b} {problem.itemB}. Which equations can {problem.name} use to find how
            many more {problem.itemA} than {problem.itemB} there are? Choose all the correct answers.
          </p>
          <p className="mt-2 text-lg leading-snug text-foreground">
            Decide if each equation can be used. Choose Yes or No for each equation — check every row!
          </p>
          <table className="mt-3 w-full border-2 border-foreground/40 text-center">
            <thead>
              <tr className="border-b-2 border-foreground/40 bg-foreground/5">
                <th className="px-2 py-2 text-left text-base">Equation</th>
                <th className="px-2 py-2 text-base">Yes</th>
                <th className="px-2 py-2 text-base">No</th>
              </tr>
            </thead>
            <tbody>
              {problem.rows.map((r, i) => (
                <tr key={i} className="border-b border-foreground/20">
                  <td className="px-2 py-2 text-left text-lg font-bold text-foreground">{r.text}</td>
                  {([true, false] as const).map((v) => (
                    <td key={String(v)} className="px-2 py-2">
                      <button
                        type="button"
                        onClick={() => set(i, v)}
                        className={`h-11 w-11 rounded-full border-2 text-base font-black transition-transform active:scale-95 ${
                          vals[i] === v ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/40 bg-white text-foreground"
                        }`}
                      >
                        {v ? "✓" : "✕"}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "model-check":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} has {problem.total} {problem.item}. {problem.name} gives {problem.part} {problem.item} to a friend. How many{" "}
            {problem.item} does {problem.name} have left?
          </p>
          <p className="mt-2 text-lg leading-snug text-foreground">Does this model show the problem correctly?</p>
          <PartWholeModel
            whole={problem.correct ? String(problem.total) : "?"}
            part1={problem.correct ? String(problem.part) : String(problem.total)}
            part2={problem.correct ? "?" : String(problem.part)}
          />
          <div className="mt-3 flex gap-2">
            {(["Yes", "No"] as const).map((label) => {
              const val = label === "Yes";
              const on = answer.kind === "yesno" && answer.answer === val;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onAnswer({ kind: "yesno", answer: val })}
                  className={`flex-1 rounded-2xl border-2 px-4 py-3 text-xl font-black transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/20 bg-white text-foreground"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="mt-3">
            <WritingPad label="Explain — why or why not?" />
          </div>
        </div>
      );
    case "choose-total": {
      const vals = answer.kind === "table" ? answer.answers : [null, null, null, null, null];
      const set = (i: number, v: boolean) => {
        const next = [...vals];
        next[i] = v;
        onAnswer({ kind: "table", answers: next });
      };
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} takes {problem.a} {problem.item} on Monday and {problem.b} {problem.item} on Tuesday. Which equations could{" "}
            {problem.name} solve to find how many {problem.item} in all? Choose all the correct answers.
          </p>
          <p className="mt-2 text-lg leading-snug text-foreground">
            Decide if each equation can be used. Choose Yes or No for each equation — check every row!
          </p>
          <table className="mt-3 w-full border-2 border-foreground/40 text-center">
            <thead>
              <tr className="border-b-2 border-foreground/40 bg-foreground/5">
                <th className="px-2 py-2 text-left text-base">Equation</th>
                <th className="px-2 py-2 text-base">Yes</th>
                <th className="px-2 py-2 text-base">No</th>
              </tr>
            </thead>
            <tbody>
              {problem.rows.map((r, i) => (
                <tr key={i} className="border-b border-foreground/20">
                  <td className="px-2 py-2 text-left text-lg font-bold text-foreground">{r.text}</td>
                  {([true, false] as const).map((v) => (
                    <td key={String(v)} className="px-2 py-2">
                      <button
                        type="button"
                        onClick={() => set(i, v)}
                        className={`h-11 w-11 rounded-full border-2 text-base font-black transition-transform active:scale-95 ${
                          vals[i] === v ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/40 bg-white text-foreground"
                        }`}
                      >
                        {v ? "✓" : "✕"}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "more-than":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} and {problem.name2} pick up {problem.item}. {problem.name} picked up {problem.b} more {problem.item} than{" "}
            {problem.name2}. {problem.name} picked up {problem.a} {problem.item}. How many {problem.item} did {problem.name2} pick up? Show
            your work.
          </p>
          <ProblemVisual problem={problem} />
          <div className="mt-3">
            <WritingPad label="Show your work." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "reverse-numberline": {
      const letters = ["A", "B", "C", "D"];
      const chosen = numVal === "" ? null : Number(numVal);
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} makes this model to solve a subtraction problem. The model starts at {problem.start} and lands on {problem.end}.
            What problem does {problem.name} solve? Choose the right equation.
          </p>
          <NumberLine start={problem.end} jumps={problem.jumps} />
          <div className="mt-3 flex flex-col gap-2">
            {problem.options.map((text, i) => {
              const on = chosen === i;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => num(String(i))}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-xl font-bold transition-transform active:scale-95 ${
                    on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)]/10" : "border-foreground/20 bg-white"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base font-black ${
                      on ? "border-[var(--dojo-primary)] bg-[var(--dojo-primary)] text-white" : "border-foreground/40 text-foreground"
                    }`}
                  >
                    {letters[i]}
                  </span>
                  <span className="text-foreground">{text}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3">
            <WritingPad label="Show your work — add the jumps." />
          </div>
        </div>
      );
    }
    case "coins-total":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            {problem.name} has {coinListText(problem.quarters, problem.dimes, problem.nickels, problem.pennies)}. How many cents does{" "}
            {problem.name} have in all? Show your work.
          </p>
          <div className="mt-3">
            <WritingPad label="Show your work — count the biggest coins first." />
          </div>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
    case "coin-value":
      return (
        <div>
          <p className="text-lg leading-snug text-foreground">
            <NumBadge n={n} />
            How many cents is a {problem.coin} worth?
          </p>
          <AnswerLine value={numVal} onChange={num} />
        </div>
      );
  }
}

// ---------- screen ----------

/** The test autosaves to localStorage, so closing or minimizing the app
 * mid-test resumes where the child left off — answers, position and score
 * all come back. The handwriting on the pads is scratch work and is not
 * saved; the typed answers are what count. */
const STORAGE_KEY = "mfd-school-test-v4";

type SavedTest = {
  problems: SchoolProblem[];
  idx: number;
  answers: Record<number, AnswerState>;
  checked: Record<number, boolean>;
  results: Record<number, boolean>;
  hintLevel: Record<number, number>;
  done: boolean;
};

const KNOWN_KINDS = new Set([
  "decompose",
  "sum-work",
  "tyler",
  "yesno",
  "numberline",
  "word-sub",
  "missing",
  "word-mc",
  "strategy",
  "start-unknown",
  "two-step",
  "choose-equations",
  "model-check",
  "word-missing",
  "fewer",
  "explain",
  "choose-total",
  "more-than",
  "reverse-numberline",
  "coins-total",
  "coin-value",
  "even-odd",
  "make-ten",
]);

function loadSaved(): SavedTest | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SavedTest;
    if (!s || !Array.isArray(s.problems) || s.problems.length === 0) return null;
    if (!s.problems.every((p) => p && KNOWN_KINDS.has(p.kind))) return null;
    return s;
  } catch {
    return null;
  }
}

/** Short label for a problem kind, used in the score review and the
 * history's "Missed" list. */
function kindLabel(kind: string): string {
  switch (kind) {
    case "decompose":
      return "Ways to add";
    case "even-odd":
      return "Even or odd";
    case "make-ten":
      return "Make ten";
    case "sum-work":
      return "Sum";
    case "tyler":
      return "Check Tyler";
    case "yesno":
      return "Yes or No";
    case "numberline":
      return "Number line";
    case "word-sub":
      return "Word problem";
    case "missing":
      return "How many more";
    case "word-mc":
      return "Pages";
    case "start-unknown":
      return "Start unknown";
    case "two-step":
      return "Two steps";
    case "choose-equations":
      return "Equations";
    case "model-check":
      return "Model check";
    case "word-missing":
      return "Missing part";
    case "fewer":
      return "Fewer / less than";
    case "explain":
      return "Explain how";
    case "choose-total":
      return "Equations for a total";
    case "more-than":
      return "More than";
    case "reverse-numberline":
      return "Read the model";
    case "coins-total":
      return "Counting coins";
    case "coin-value":
      return "Coin value";
    default:
      return "Strategy";
  }
}

/** History of finished tests (Nov 29, 2026 — Nurlan's request): every
 * completed test is recorded with its date, score, and a per-problem
 * breakdown, so progress can be followed over time. Stored separately
 * from the in-progress test, so it survives starting a new test. */
const HISTORY_KEY = "mfd-school-test-history";

type HistoryEntry = {
  date: string; // ISO timestamp
  score: number;
  total: number;
  breakdown: { kind: string; correct: boolean }[];
};

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const h = JSON.parse(raw) as HistoryEntry[];
    if (!Array.isArray(h)) return [];
    return h.filter((e) => e && typeof e.date === "string" && typeof e.score === "number" && typeof e.total === "number" && Array.isArray(e.breakdown));
  } catch {
    return [];
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${date} · ${time}`;
}

/** The list of past test results: date, score with a bar, and which
 * kinds were missed (so the next practice can target them). */
function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  if (entries.length === 0) {
    return <p className="py-2 text-center text-base text-foreground/60">No finished tests yet. Finish a test and it will show up here.</p>;
  }
  return (
    <div className="flex flex-col">
      {entries.map((e, i) => {
        const missed = e.breakdown.filter((b) => !b.correct).map((b) => kindLabel(b.kind));
        return (
          <div key={i} className="border-b border-foreground/10 py-2 last:border-0">
            <div className="flex items-center justify-between">
              <span className="text-base font-bold text-foreground">{formatDate(e.date)}</span>
              <span className="text-base font-black text-[var(--dojo-primary)]">
                {e.score} / {e.total}
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-foreground/10">
              <div className="h-full bg-[var(--dojo-primary)]" style={{ width: `${e.total ? (e.score / e.total) * 100 : 0}%` }} />
            </div>
            {missed.length > 0 ? (
              <p className="mt-1 text-sm text-foreground/60">Missed: {missed.join(", ")}</p>
            ) : (
              <p className="mt-1 text-sm text-foreground/60">Perfect! 🎉</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SchoolTestScreen({ onHome }: { onHome: () => void }) {
  const [saved] = useState<SavedTest | null>(() => loadSaved());
  const [problems, setProblems] = useState<SchoolProblem[]>(() => saved?.problems ?? genTest());
  const [idx, setIdx] = useState(() =>
    saved && saved.idx >= 0 && saved.idx < saved.problems.length ? saved.idx : 0,
  );
  const [answers, setAnswers] = useState<Record<number, AnswerState>>(saved?.answers ?? {});
  const [checked, setChecked] = useState<Record<number, boolean>>(saved?.checked ?? {});
  const [results, setResults] = useState<Record<number, boolean>>(saved?.results ?? {});
  const [hintLevel, setHintLevel] = useState<Record<number, number>>(saved?.hintLevel ?? {});
  const [done, setDone] = useState(saved?.done ?? false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [showHistory, setShowHistory] = useState(false);
  // Brief lock on the Next button right after Check, so the second tap of
  // an accidental double-tap on "Check answer" can't skip the feedback
  // (Dec 1 2026 — Alan lost a point this way).
  const [nextLocked, setNextLocked] = useState(false);

  useEffect(() => {
    try {
      const s: SavedTest = { problems, idx, answers, checked, results, hintLevel, done };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Storage unavailable — the test still works, it just won't resume.
    }
  }, [problems, idx, answers, checked, results, hintLevel, done]);

  const problem = problems[idx];
  const answer = answers[idx] ?? defaultAnswer(problem);
  const setAnswer = (a: AnswerState) => {
    setAnswers((m) => ({ ...m, [idx]: a }));
    if (checked[idx]) {
      setChecked((m) => { const next = { ...m }; delete next[idx]; return next; });
      setResults((m) => { const next = { ...m }; delete next[idx]; return next; });
    }
  };

  const check = () => {
    const g = grade(problem, answer);
    setResults((m) => ({ ...m, [idx]: g.correct }));
    setChecked((m) => ({ ...m, [idx]: true }));
    setNextLocked(true);
    window.setTimeout(() => setNextLocked(false), 700);
  };

  /** Undo an accidental Check (Dec 1 2026): un-grades this problem so a
   * slipped finger — an extra digit, a tap before finishing — doesn't
   * count as a mistake. The typed answer stays for fixing. */
  const undoCheck = () => {
    setChecked((m) => {
      const next = { ...m };
      delete next[idx];
      return next;
    });
    setResults((m) => {
      const next = { ...m };
      delete next[idx];
      return next;
    });
  };

  const newTest = () => {
    setProblems(genTest());
    setIdx(0);
    setAnswers({});
    setChecked({});
    setResults({});
    setHintLevel({});
    setDone(false);
  };

  /** Finish the test: record it in the history (once), then show the
   * score. The guard keeps a double-tap from recording twice; a reload
   * on the score screen never re-records because this only runs from
   * the "See my score" button. */
  const finishTest = () => {
    if (done) return;
    const entry: HistoryEntry = {
      date: new Date().toISOString(),
      score: problems.filter((_, i) => results[i]).length,
      total: problems.length,
      breakdown: problems.map((p, i) => ({ kind: p.kind, correct: !!results[i] })),
    };
    const next = [entry, ...history].slice(0, 50);
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable — the history just won't persist.
    }
    setDone(true);
  };

  const score = Object.values(results).filter(Boolean).length;

  if (done) {
    return (
      <div className="flex min-h-screen flex-col items-center gap-4 screen-bg px-4 py-8">
        <div className="text-5xl">📝</div>
        <h2 className="font-display title-pop text-center text-4xl">
          You got {score} out of {problems.length}!
        </h2>
        <p className="text-center text-base text-foreground/70">
          {score === problems.length ? "Perfect — just like the real test!" : score >= 10 ? "Great work! Look at the ones you missed." : "Good practice! Try again with new numbers."}
        </p>
        <div className="w-full max-w-md rounded-3xl bg-white p-4 shadow md:max-w-xl">
          {problems.map((p, i) => (
            <div key={i} className="flex items-center gap-3 border-b border-foreground/10 py-2 last:border-0">
              <span className="text-xl">{results[i] ? "✅" : "❌"}</span>
              <span className="text-base font-bold text-foreground">
                Problem {i + 1} — {kindLabel(p.kind)}
              </span>
            </div>
          ))}
        </div>
        <div className="w-full max-w-md rounded-3xl bg-white p-4 shadow md:max-w-xl">
          <h3 className="mb-1 text-lg font-black text-foreground">📅 Past tests</h3>
          <HistoryList entries={history} />
        </div>
        <div className="flex w-full max-w-md flex-col gap-3 md:max-w-xl">
          <BigButton variant="primary" onClick={newTest}>
            🔄 New test
          </BigButton>
          <BigButton variant="secondary" onClick={onHome}>
            ← Back to home
          </BigButton>
        </div>
      </div>
    );
  }

  const g = checked[idx] ? grade(problem, answer) : null;

  return (
    <>
      {/* Empty side margins are a drawing canvas too (wide screens only). */}
      <MarginCanvas resetKey={idx} />
      <div className="relative z-10 mx-auto flex min-h-screen w-full flex-col gap-3 screen-bg px-3 py-4 md:max-w-3xl lg:max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-2xl font-black text-[var(--dojo-primary)]">Unit 2 Practice Test</h2>
          <p className="text-sm font-bold text-foreground/60">Solve the problems. • Form: Practice</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            aria-label="Past tests"
            className="min-h-[44px] rounded-full bg-white px-3 py-2 text-sm font-black text-foreground shadow transition-transform active:scale-95"
          >
            📅 History
          </button>
          <span className="rounded-full bg-white px-3 py-1 text-sm font-black text-foreground shadow">
            {idx + 1} / {problems.length}
          </span>
        </div>
      </div>
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4" onClick={() => setShowHistory(false)}>
          <div className="mt-10 w-full max-w-md rounded-3xl bg-white p-4 shadow-lg md:max-w-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-lg font-black text-foreground">📅 Past tests</h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                aria-label="Close history"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-foreground/30 text-base font-black text-foreground transition-transform active:scale-95"
              >
                ✕
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              <HistoryList entries={history} />
            </div>
          </div>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/70">
        <div className="h-full bg-[var(--dojo-primary)] transition-all" style={{ width: `${((idx + 1) / problems.length) * 100}%` }} />
      </div>

      {/* The paper page */}
      <div className="w-full rounded-3xl bg-white p-4 shadow-lg md:p-6">
        <ProblemView problem={problem} index={idx} answer={answer} onAnswer={setAnswer} />
        <HelpBox
          model={model(problem)}
          hints={hints(problem)}
          level={hintLevel[idx] ?? 0}
          onLevel={(l) => setHintLevel((m) => ({ ...m, [idx]: l }))}
        />
        {g && (
          <div
            className={`mt-4 rounded-2xl border-2 p-3 text-base font-bold leading-snug ${
              g.correct ? "border-green-500 bg-green-50 text-green-800" : "border-amber-500 bg-amber-50 text-amber-900"
            }`}
          >
            {g.correct ? "✅ " : "💡 "}
            {g.feedback}
            {!g.correct && (
              <button
                type="button"
                onClick={undoCheck}
                className="mt-2 block min-h-[44px] rounded-full bg-white px-3 py-2 text-sm font-black text-amber-900 shadow transition-transform active:scale-95"
              >
                ↩️ Oops — accidental tap, let me fix it
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => idx > 0 && setIdx(idx - 1)}
          disabled={idx === 0}
          className="rounded-2xl bg-white/70 px-4 py-3 text-lg font-black text-foreground/70 shadow disabled:opacity-40"
        >
          ← Back
        </button>
        {!checked[idx] ? (
          <div className="flex-1">
            <BigButton variant="primary" small onClick={check}>
              ✓ Check answer
            </BigButton>
          </div>
        ) : idx < problems.length - 1 ? (
          <div className="flex-1">
            <BigButton variant="primary" small disabled={nextLocked} onClick={() => setIdx(idx + 1)}>
              Next problem →
            </BigButton>
          </div>
        ) : (
          <div className="flex-1">
            <BigButton variant="primary" small disabled={nextLocked} onClick={finishTest}>
              🏁 See my score
            </BigButton>
          </div>
        )}
      </div>
      <button type="button" onClick={onHome} className="min-h-[44px] px-4 text-sm font-bold text-foreground/60 underline">
        Back to home
      </button>
      </div>
    </>
  );
}
