import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { CHARACTERS, MONSTER_BOOGER, type CharacterId, type StripConfig } from "./spriteConfig";

/**
 * Fighter — animation state machine for one fighter.
 * Procedural motion (lunge, hitstop, knockback, KO fall) runs on the container;
 * the sprite strip inside plays frames with CSS steps(). Only the sprite element is mirrored.
 */
export type FighterState = "idle" | "intro" | "jab" | "kick" | "booger" | "block" | "hit" | "ko" | "victory" | "super" | "charge" | "extinguisher" | "steak" | "boots" | "dryer" | "magnet" | "angry" | "chase" | "haircut" | "racket" | "clipperface";
export type AttackMove = "jab" | "kick" | "booger" | "super";
export type Facing = "left" | "right";

export const HITSTOP_MS = 100;
export const LUNGE_MS = 120; // time from attack start until impact
// Melee dash (Nov 21 2026): for jab/kick the fighter DASHES to the
// opponent (a quick burst, not a walk — Nurlan's choice), strikes, then
// dashes back. Ranged heavies (booger/cat/hammer/reaper) don't dash —
// their effect travels on its own. DASH_MS must match the impact timing
// in useFightFx.strike (impact = DASH_MS + LUNGE_MS).
export const DASH_DIST = 152; // px toward the opponent (wider spacing, Dec 24 2026)
export const DASH_MS = 180; // dash-in duration (also the dash-back)
// The shark (Alan's jab) is ~256px wide and its bite lunges forward in
// the strip itself — dashing the full 130px puts half the shark BEHIND
// the opponent. It only needs a short dash.
const dashDistFor = (character: CharacterId, state: "jab" | "kick") =>
  character === "kenji" && (state === "jab" || state === "kick")
    ? 0 // Fuma Boomerang flies / Katana Slash dashes staged below
    : character === "nolan" && state === "jab"
    ? 0 // Dart Pop is ranged: dart travels, Nolan stays put
    : character === "nolan" && state === "kick"
    ? 112 // Bayonet Lunge: short dash, lunge is in the strip
      : character === "alan" && state === "jab"
    ? 112
    : // Bolt/Yuki jab: short dash (Dec 24 audit) — with wider spacing
      // the fist/heart alone fell ~100px short of the defender.
      state === "jab" && (character === "bolt" || character === "yuki")
      ? 112
      : DASH_DIST;
const BLOCK_HOLD_MS = 600;

// Preloaded strip images are held here for the app's lifetime: without a
// surviving reference the browser may garbage-collect a loading Image and
// cancel its download.
const preloadedImages: HTMLImageElement[] = [];
let preloadStarted = false;

/**
 * Start downloading every sprite strip (idempotent). Called once at app
 * start (home screen) so the strips are cached before the first battle:
 * without this, the first battle shows a blank arena for ~0.7s while the
 * PNGs download, and the fighters pop in mid-walk-in.
 */
export function preloadAllStrips() {
  if (preloadStarted) return;
  preloadStarted = true;
  Object.values(CHARACTERS).forEach((s) => {
    Object.values(s).forEach((strip) => {
      (Array.isArray(strip) ? strip : [strip]).forEach((st) => {
        if (st) {
          const img = new Image();
          img.src = st.src;
          preloadedImages.push(img);
        }
      });
    });
  });
  // Flight overlays + Mateo's monster: not in CHARACTERS, preload too so
  // first use does not pop in blank mid-flight.
  [MONSTER_BOOGER.src, "/sprites/cat-sprite.png", "/sprites/clipper-sprite.png",
   "/sprites/drone-sprite.png", "/sprites/sleigh-sprite.png", "/sprites/steak-sprite.png"]
    .forEach((src) => { const img = new Image(); img.src = src; preloadedImages.push(img); });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Flash = "none" | "white" | "red";
const FILTERS: Record<Flash, string | undefined> = {
  none: undefined,
  white: "brightness(2.6) saturate(0.2)",
  red: "sepia(1) saturate(6) hue-rotate(-50deg) brightness(0.9)",
};

export function Fighter({
  state,
  facing,
  onAnimationEnd,
  character = "alan",
  hairStage = 0,
  impactPower = 1,
  dashScale = 1,
}: {
  state: FighterState;
  facing: Facing;
  onAnimationEnd?: (s: FighterState) => void;
  character?: CharacterId;
  /** Shaved pieces so far (Alan's clipper): idle keeps the hairstyle. */
  hairStage?: number;
  /** Juice: 1 light / 2 heavy / 3 super-KO — scales hit-stop + squash. */
  impactPower?: number;
  /** Online arena is narrower: scale dash/lunge so strikes land point-blank, not through. */
  dashScale?: number;
  color?: string;
  flash?: string;
}) {
  const controls = useAnimationControls();
  const sprites = CHARACTERS[character];
  const idleStrip = hairStage > 0 && sprites.hairIdle ? sprites.hairIdle[Math.min(hairStage, sprites.hairIdle.length) - 1] : sprites.idle;
  // Action hairstyle matches the shaved stage: stage 1-3 use the
  // stage-1 set (strip on top, hair on sides), stage 4 fully bald.
  const jabStrip = hairStage >= 4 && sprites.baldJab ? sprites.baldJab : hairStage >= 1 && sprites.s1Jab ? sprites.s1Jab : sprites.jab;
  const kickStrip = hairStage >= 4 && sprites.baldKick ? sprites.baldKick : hairStage >= 1 && sprites.s1Kick ? sprites.s1Kick : sprites.kick;
  const heavyStrip = hairStage >= 4 && sprites.baldHeavy ? sprites.baldHeavy : hairStage >= 1 && sprites.s1Heavy ? sprites.s1Heavy : sprites.booger;
  const blockStrip = hairStage >= 4 && sprites.baldBlock ? sprites.baldBlock : hairStage >= 1 && sprites.s1Block ? sprites.s1Block : sprites.block;
  const hitStrip = hairStage >= 4 && sprites.baldHit ? sprites.baldHit : hairStage >= 1 && sprites.s1Hit ? sprites.s1Hit : sprites.hit;
  // Preload every fighter strip once, on mount: strips otherwise load on
  // demand at the strip swap, so the first punch renders blank (or only the
  // top rows of a half-downloaded PNG) until its image arrives.
  // (The same preload also runs at app start — see MathFightingDojo.)
  useEffect(() => {
    preloadAllStrips();
  }, []);
  const [playId, setPlayId] = useState(0);
  const [flash, setFlash] = useState<Flash>("none");
  const [frozen, setFrozen] = useState(false);
  // Frame held while "charge" freezes the super wind-up (funny blocks).
  const [holdFrame, setHoldFrame] = useState<number | null>(null);
  // Which strip is visible; hit/ko keep the previous strip when no real strip exists.
  const [strip, setStrip] = useState<StripConfig>(sprites.idle);
  const endRef = useRef(onAnimationEnd);
  endRef.current = onAnimationEnd;
  const stripDone = useRef<() => void>(() => {});
  const d = facing === "right" ? 1 : -1; // direction toward the opponent

  useEffect(() => {
    let alive = true;
    const done = () => alive && endRef.current?.(state);
    // Hit-stop scaled by power: light 55ms, heavy 95ms, super/KO 150ms.
    const freeze = async () => {
      setFrozen(true);
      await wait(impactPower >= 3 ? 150 : impactPower === 2 ? 95 : 55);
      if (alive) setFrozen(false);
    };
    const show = (s: StripConfig) => {
      setStrip(s);
      setPlayId((n) => n + 1);
    };
    (async () => {
      controls.stop();
      switch (state) {
        case "idle":
          setFlash("none");
          setHoldFrame(null);
          show(idleStrip);
          controls.set({ x: 0, y: 0, rotate: 0, scaleY: 1, scaleX: 1, opacity: 1 });
          return done();
        case "intro": {
          // Walk-in: plays exactly once, then idle takes over (never loops).
          if (!sprites.intro) {
            show(idleStrip);
            return done();
          }
          const finished = new Promise<void>((r) => (stripDone.current = r));
          show(sprites.intro);
          await finished; // strip plays exactly once
          if (!alive) return;
          show(idleStrip);
          return done();
        }
        case "jab":
        case "kick": {
          // Melee dash (Nov 21 2026): a quick burst to the opponent
          // (idle strip, container slides fast with a slight forward
          // lean), strike, then dash back. The impact lands at
          // DASH_MS + LUNGE_MS — useFightFx times the defender's
          // reaction to that (see strike()).
          const dashDist = dashDistFor(character, state) * dashScale;
          if (character === "kenji" && state === "kick") {
            // Katana Slash (Dec 30 approved video): anticipation crouch
            // frame 0, dash frames 1-4, overhead draw frame 5, slash +
            // sparks frame 6 — dash DURING the strip dash so the blade
            // tip lands on the defender at ~520ms.
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(kickStrip);
            await wait(180);
            if (!alive) return;
            await controls.start({ x: 140 * dashScale * d, y: [0, -6, 0], transition: { duration: 0.32, ease: "easeIn" } });
            if (!alive) return;
            await freeze();
            await finished;
            if (!alive) return;
            show(idleStrip);
            await controls.start({ x: 0, y: 0, transition: { duration: DASH_MS / 1000, ease: "easeOut" } });
            if (!alive) return;
            show(idleStrip);
            return done();
          }
          show(idleStrip);
          // Anticipation: quick crouch (uneven timing) then stretch-dash.
          if (dashDist > 0) await controls.start({ scaleY: 0.9, scaleX: 1.07, y: 3, transition: { duration: 0.07, ease: "easeOut" } });
          if (!alive) return;
          await controls.start({ x: dashDist * d, rotate: 4 * d, scaleY: 0.96, scaleX: 1.05, y: 0, transition: { duration: DASH_MS / 1000, ease: "easeIn" } });
          if (!alive) return;
          const finished = new Promise<void>((r) => (stripDone.current = r));
          show(state === "jab" ? jabStrip : kickStrip);
          // Small lunge from the dashed-in position (jab 52px, Alan kick
          // 32px, Bayan jump kick 40px), with a small y-bob.
          const dist = (state === "kick" ? (character === "bayan" ? 40 : 32) : 52) * dashScale;
          const lungeMs = state === "kick" && character === "bayan" ? 450 : LUNGE_MS;
          await controls.start({ x: (dashDist + dist) * d, y: [0, -5, 0], rotate: 0, scaleY: 1, scaleX: 1, transition: { duration: lungeMs / 1000, ease: "easeIn" } });
          if (!alive) return;
          await freeze();
          if (!alive) return;
          // Wait for the strike strip to finish before dashing back —
          // the `finished` promise belongs to the strike strip.
          await finished;
          if (!alive) return;
          show(idleStrip);
          await controls.start({ x: 0, y: 0, rotate: 0, scaleY: 1, transition: { duration: DASH_MS / 1000, ease: "easeOut" } });
          if (!alive) return;
          // Landing squash-and-settle.
          await controls.start({ scaleY: [0.9, 1.04, 1], scaleX: [1.08, 0.97, 1], transition: { duration: 0.22, ease: "easeOut" } });
          if (!alive) return;
          show(idleStrip);
          return done();
        }
        case "booger":
        case "super": {
          const finished = new Promise<void>((r) => (stripDone.current = r));
          // CONTACT RULE (Dec 15 2026, Nurlan): every strike must
          // physically reach the opponent — either the fighter dashes
          // in and hits point-blank, or the effect travels to the
          // opponent (like Rex's ground spikes). Kai/Rex heavies and
          // supers therefore DASH IN like melee; classic heavies keep
          // ranged staging because their effect travels (monster
          // runner, cat, hammer, scythe marks on the defender).
          // Per-state dash (Dec 21 audit): melee heavies/supers dash
          // point-blank (Kai/Rex heavy+super, Zara storm super, Yuki
          // snow-leopard super); ranged heavies stay home and the
          // effect travels (Yuki sleigh, Bolt drone/tank shell, Zara
          // thunder bolt, classics' cat/clipper/hammer/scythe marks).
          const dashIn =
            character === "kai" ||
            character === "rex" ||
            character === "zara" || character === "kash" || character === "luca" || // thunder bolt/hammer/scythe land beside attacker: dash so they land on defender + storm bubble land beside her: dash so they land on the defender
            (state === "booger" && character === "nolan") || // Crocs Stomp lands on the defender; Kenji clone rush/frog staged below
            (state === "super" && (character === "yuki" || character === "bolt")); // leopard leap / tank point-blank shot
          if (dashIn) {
            show(idleStrip);
            await controls.start({ x: DASH_DIST * dashScale * d, rotate: 4 * d, scaleY: 0.96, transition: { duration: DASH_MS / 1000, ease: "easeIn" } });
            if (!alive) return;
          }
          if (character === "kenji") {
            // Clone Rush: clones run inside the wide strip (frames 0-10),
            // then Kenji himself kicks (12-14) — dash during the kick so
            // HE hits the defender, not just the clones (Dec 30).
            // Frog Summon: frog appears beside Kenji, jumps frames 11-15 —
            // shift during the jump so it lands ON the defender.
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(state === "super" ? (sprites.super ?? heavyStrip) : heavyStrip);
            await wait(state === "super" ? 880 : 760);
            if (!alive) return;
            await controls.start({ x: (state === "super" ? 95 : 150) * dashScale * d, y: [0, -5, 0], transition: { duration: state === "super" ? 0.38 : 0.3, ease: "easeIn" } });
            if (!alive) return;
            await freeze();
            await finished;
            if (!alive) return;
            show(idleStrip);
            await controls.start({ x: 0, y: 0, transition: { duration: DASH_MS / 1000, ease: "easeOut" } });
            if (!alive) return;
            show(idleStrip);
            return done();
          }
          show(state === "super" ? (sprites.super ?? heavyStrip) : heavyStrip);
          await controls.start({ x: (dashIn ? DASH_DIST * dashScale + 32 * dashScale : 32 * dashScale) * d, y: [0, -5, 0], rotate: 0, scaleY: 1, transition: { duration: LUNGE_MS / 1000, ease: "easeIn" } });
          if (!alive) return;
          await freeze();
          if (!alive) return;
          await finished; // strip plays exactly once, at point-blank range
          if (!alive) return;
          show(idleStrip);
          await controls.start({ x: 0, y: 0, transition: { duration: dashIn ? DASH_MS / 1000 : 0.15, ease: "easeOut" } });
          if (!alive) return;
          show(idleStrip);
          return done();
        }
        case "hit": {
          if (hitStrip) {
            // Real hit strip (Nov 21 2026): the drawing carries the recoil
            // (guard -> flinch -> recoil -> guard). Keep the impact flash
            // + hitstop, but do NOT move the container — the knockback and
            // lean-back would double the motion already drawn in the strip.
            // The strip is mirrored by `facing`, so the baked-in recoil
            // reads correctly on both sides of the arena.
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(hitStrip);
            setFlash("white");
            // Juice: body squashes along the blow during hit-stop, then
            // knockback flies out fast and stops dead (easeOut), springs back.
            const kb = impactPower >= 3 ? 44 : impactPower === 2 ? 30 : 18;
            void controls.start({ x: [0, -kb * d, -kb * 0.55 * d, 0], scaleY: [0.86, 1.05, 1], scaleX: [1.14, 0.96, 1], rotate: [0, -5 * d, 0], transition: { duration: 0.42, times: [0, 0.32, 0.7, 1], ease: "easeOut" } });
            await freeze(); // hit-stop scaled by power
            if (!alive) return;
            setFlash("red");
            await finished; // strip plays once
            if (!alive) return;
            setFlash("none");
            show(idleStrip);
            return done();
          }
          // No real strip: procedural hit (flash + squash + knockback +
          // lean-back) on top of the current strip.
          setFlash("white");
          controls.set({ scaleY: 0.9, y: 0 });
          await freeze();
          if (!alive) return;
          setFlash("red");
          // Hit reaction: the whole body recoils away from the attacker and
          // leans back (rotate pivots at the feet, so the head and torso
          // snap backward) — the "I got hit" read, not just a flash.
          await controls.start({ x: [0, -36 * d, -28 * d, -38 * d, -32 * d], rotate: [0, -12 * d, -8 * d, -12 * d, -10 * d], scaleY: 1, transition: { duration: 0.22, ease: "easeOut" } });
          if (alive) setFlash("none");
          await controls.start({ x: 0, rotate: 0, transition: { duration: 0.15 } });
          if (!alive) return;
          show(idleStrip);
          return done();
        }
        case "block":
          show(blockStrip);
          await controls.start({ x: [0, -8 * d, -8 * d, 0], scaleY: [1, 0.95, 0.95, 1], y: 0, transition: { duration: BLOCK_HOLD_MS / 1000, times: [0, 0.15, 0.85, 1] } });
          if (!alive) return;
          show(idleStrip);
          return done();
        case "charge": {
          // SUPER wind-up freeze (funny blocks, Dec 15 2026): hold the
          // transformed pose — Kai's dragon about to breathe fire,
          // Rex's T-rex mid-roar — with a charging pulse while the
          // block problem is solved (up to 12s). Never calls done():
          // the next state (super strike / idle after a funny block)
          // replaces it. Without this the attacker fell back to idle
          // after 600ms of block pose and the freeze never read.
          show(sprites.super ?? sprites.booger);
          setHoldFrame(character === "kai" ? 6 : character === "rex" ? 3 : 0);
          setFrozen(true);
          void controls.start({
            x: 0,
            scale: [1, 1.045, 1],
            rotate: [0, -1.2 * d, 0],
            transition: { duration: 0.55, repeat: Infinity, ease: "easeInOut" },
          });
          return;
        }
        case "haircut": {
          const finished = new Promise<void>((r) => (stripDone.current = r));
          const stageStrip = sprites.haircut?.[Math.min(Math.max(hairStage, 1), sprites.haircut.length) - 1];
          show(stageStrip ?? sprites.hit ?? idleStrip);
          await finished;
          if (!alive) return;
          show(idleStrip);
          return done();
        }
        case "racket":
        case "clipperface": {
          const finished = new Promise<void>((r) => (stripDone.current = r));
          show((state === "racket"
            ? hairStage >= 4 && sprites.baldRacket
              ? sprites.baldRacket
              : hairStage >= 1 && sprites.s1Racket
                ? sprites.s1Racket
                : sprites.racket
            : sprites.clipperFace) ?? sprites.hit ?? idleStrip);
          await finished;
          if (!alive) return;
          show(idleStrip);
          return done();
        }
        case "ko": {
          const koStrip =
            hairStage >= 4 && sprites.baldKo ? sprites.baldKo : hairStage >= 1 && sprites.s1Ko ? sprites.s1Ko : sprites.ko;
          if (koStrip) {
            // Real KO strip (Nov 21 2026): the drawing carries the fall
            // (stagger -> fall -> lie still). Play it once and hold the
            // last frame; do NOT rotate the container — that would double
            // the fall. The strip is mirrored by `facing`, so the fall
            // reads correctly on both sides.
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(koStrip);
            setFrozen(false); // let the strip play (not frozen)
            setFlash("white");
            await wait(90);
            if (!alive) return;
            setFlash("red");
            await wait(150);
            if (!alive) return;
            setFlash("none");
            await finished; // strip plays once, holds last frame
            // Landing thud bounce (body settles, stars moment).
            await controls.start({ y: [0, -7, 0, -3, 0], scaleY: [0.94, 1.02, 1, 1, 1], transition: { duration: 0.4, ease: "easeOut" } });
            return done(); // stays down until state returns to idle
          }
          // No real strip: procedural fall (freeze on current frame,
          // rotate -90 so the fighter lies flat).
          setFrozen(true); // interrupt current strip on its current frame
          setFlash("red");
          await controls.start({ x: -18 * d, rotate: -8 * d, transition: { duration: 0.1, ease: "easeOut" } });
          if (!alive) return;
          setFlash("none");
          await controls.start({ rotate: -90 * d, x: -30 * d, y: 6, transition: { duration: 0.45, ease: "easeIn" } });
          if (!alive) return;
          await controls.start({ y: [6, -8, 6, 2, 6], transition: { duration: 0.35, ease: "easeOut" } });
          return done(); // stays lying down until state returns to idle
        }
        case "extinguisher":
        case "steak":
        case "boots":
        case "dryer":
        case "magnet":
        case "angry":
        case "chase": {
          // Funny super-block strips (Dec 15 2026): real cartoon
          // animation, plays once; fighters without the strip fall
          // back to block (defender) / idle (angry attacker).
          const strip = sprites[state];
          if (strip) {
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(strip);
            await finished;
            if (!alive) return;
          } else if (state !== "angry" && state !== "chase") {
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(blockStrip);
            await wait(900);
            if (!alive) return;
            void finished;
          }
          show(idleStrip);
          return done();
        }
        case "victory": {
          // Victory celebration (Nov 21 2026): play the strip once, then
          // back to idle. Characters without a victory strip just stay
          // in idle (the parent fires this for the winner regardless).
          if (sprites.victory) {
            const finished = new Promise<void>((r) => (stripDone.current = r));
            show(
              hairStage >= 4 && sprites.baldVictory
                ? sprites.baldVictory
                : hairStage >= 1 && sprites.s1Victory
                  ? sprites.s1Victory
                  : sprites.victory,
            );
            await finished; // strip plays once
            if (!alive) return;
          }
          show(idleStrip);
          return done();
        }
      }
    })();
    return () => {
      alive = false;
      setFrozen(false);
      setHoldFrame(null);
    };
  }, [state, controls, sprites, d]);

  return (
    <div className="flex h-full w-full items-end justify-center">
      <motion.div
        animate={controls}
        className="relative max-w-none shrink-0"
        style={{ width: `${160 * (strip.frameWidth / 326)}%`, aspectRatio: `${strip.frameWidth} / ${strip.frameHeight}`, originY: 1, originX: 0.5, filter: FILTERS[flash] }}
        data-fighter-state={state}
      >
        <SpriteStrip key={playId} strip={strip} mirrored={facing === "left"} paused={frozen} holdFrame={holdFrame} onDone={() => stripDone.current()} />
      </motion.div>
    </div>
  );
}

/** CSS sprite player: shifts the strip one frame at a time with steps(); never reverses. */
export function SpriteStrip({ strip, mirrored, paused, holdFrame, onDone }: { strip: StripConfig; mirrored: boolean; paused: boolean; holdFrame?: number | null; onDone: () => void }) {
  const n = strip.frames;
  const ms = (n / strip.fps) * 1000;
  return (
    <div className="h-full w-full overflow-hidden" style={{ transform: mirrored ? "scaleX(-1)" : undefined }}>
      <div
        className="h-full"
        onAnimationEnd={onDone}
        style={{
          width: `${n * 100}%`,
          backgroundImage: `url(${strip.src})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
          // End at -(n-1)/n — NOT -100%. The -100% "fix" (Nov 10) broke every
          // animation live (idle/jab/intro/kick all sliced, duplicated and
          // blanked): with steps(n, jump-none) this engine lands the shifts
          // exactly on frame boundaries only with the -(n-1)/n end. Do not
          // change this value on theory alone — verify live first.
          ["--sprite-end" as string]: `${(-100 * (n - 1)) / n}%`,
          animation: `dojo-sprite ${ms}ms steps(${n}, jump-none) ${strip.loop ? "infinite" : "1 forwards"}`,
          animationPlayState: paused ? "paused" : "running",
          // Hold one frame (charge freeze): a negative delay parks the
          // paused animation mid-frame; steps() lands on frame boundaries.
          animationDelay: holdFrame != null ? `${-((holdFrame + 0.5) * ms) / n}ms` : undefined,
        }}
      />
    </div>
  );
}

/** Looping idle sprite for decorative use (e.g. the home screen, Dec 1 2026).
 * Fills its parent — give the parent the frame aspect (326:348) so the
 * character is not stretched. */
export function IdleSprite({ character, mirrored }: { character: CharacterId; mirrored?: boolean }) {
  return <SpriteStrip strip={CHARACTERS[character].idle} mirrored={!!mirrored} paused={false} onDone={() => {}} />;
}
