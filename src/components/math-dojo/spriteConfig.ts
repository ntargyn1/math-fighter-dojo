/**
 * Sprite strips: one horizontal row of frames, every frame the same size,
 * character drawn facing RIGHT with feet planted at the same spot in every frame.
 * Strips were re-aligned (feet anchored, centered) from the original uploads.
 */
export interface StripConfig {
  src: string;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  loop: boolean;
}

export type CharacterId = "alan" | "bayan" | "mateo" | "kash" | "luca" | "kai" | "rex" | "zara" | "yuki" | "bolt" | "nolan" | "kenji";
export type SpriteAnim = "idle" | "intro" | "jab" | "kick" | "booger" | "block" | "hit" | "ko" | "victory" | "super";

const FRAME = { frames: 6, frameWidth: 326, frameHeight: 348 } as const;
const strip = (src: string, fps: number, loop: boolean, frames: number = FRAME.frames): StripConfig => ({ src, fps, loop, frames, frameWidth: FRAME.frameWidth, frameHeight: FRAME.frameHeight });

export interface CharacterSprites {
  idle: StripConfig;
  /** Optional walk-in intro: plays once at battle start, then idle takes over. */
  intro?: StripConfig;
  jab: StripConfig;
  kick: StripConfig;
  booger: StripConfig;
  block: StripConfig;
  /** Optional real strips. When missing, hit/ko are procedural on top of the current strip. */
  hit?: StripConfig;
  ko?: StripConfig; // drop-in slot: alan-ko.png / bayan-ko.png
  /** Optional victory celebration: plays once for the battle winner. */
  victory?: StripConfig;
  /** Optional SUPER: full transformation ultimate (roster fighters,
   * Dec 15 2026). Plays on ULTIMATE when unlocked by belt; fighters
   * without a super strip keep using their heavy animation. */
  super?: StripConfig;
  /** Funny super-block strips (Dec 15 2026): defender sprays a fire
   * extinguisher / throws a giant steak, attacker rages. Real
   * cartoon strips in the same style — no emoji props. */
  extinguisher?: StripConfig;
  steak?: StripConfig;
  boots?: StripConfig;
  dryer?: StripConfig;
  magnet?: StripConfig;
  angry?: StripConfig;
  /** T-rex chases the thrown steak (funny block vs Rex super). */
  chase?: StripConfig;
  /** Haircut stages (Dec 15 2026, Alan's barber clipper): reaction
   * strip per shaved piece + persistent idle with that hairstyle
   * for the rest of the battle. Index 0 = first piece. */
  haircut?: StripConfig[];
  hairIdle?: StripConfig[];
  /** Tennis-racket clipper deflect (Bayan) / clipper-to-the-face (Alan). */
  racket?: StripConfig;
  clipperFace?: StripConfig;
  /** Bald action strips: used once any hair is shaved, so hair never
   * magically returns during attacks (Dec 16 2026). */
  baldJab?: StripConfig;
  baldKick?: StripConfig;
  baldHeavy?: StripConfig;
  baldBlock?: StripConfig;
  baldHit?: StripConfig;
  /** Stage-1 action strips (one bald strip on top, hair on sides). */
  s1Jab?: StripConfig;
  s1Kick?: StripConfig;
  s1Heavy?: StripConfig;
  s1Block?: StripConfig;
  s1Hit?: StripConfig;
  s1Racket?: StripConfig;
  baldRacket?: StripConfig;
  s1Victory?: StripConfig;
  baldVictory?: StripConfig;
  s1Ko?: StripConfig;
  baldKo?: StripConfig;
}

export const CHARACTERS: Record<CharacterId, CharacterSprites> = {
  alan: {
    // Dec 20 2026: Alan regenerated in Kazakhstan-flag shirt (blue tee,
    // gold sun-and-eagle emblem, variant A chosen by Nurlan) — all 12
    // strips via Krea (Kling strikes, Seedance states), height ~255px.
    idle: strip("/sprites/alan-idle-v8.png", 12, true, 12),
    intro: strip("/sprites/alan-intro-v4.png", 10, false, 12),
    // Jab is the SHARK BITE: shark teeth, transform into a shark in the
    // same blue tee, lunge bite, transform back. 21f @ 10fps.
    jab: strip("/sprites/alan-shark-v2.png", 14, false, 12),
    kick: strip("/sprites/alan-kick-v3.png", 16, false, 14),
    booger: strip("/sprites/alan-clipper-v2.png", 12, false, 23), // Barber Clipper: cowboy lasso by the cord, throws it
    block: strip("/sprites/alan-block-v5.png", 20, true, 12),
    hit: strip("/sprites/alan-hit-v2.png", 16, false, 12),
    ko: strip("/sprites/alan-ko-v2.png", 12, false, 9),
    victory: strip("/sprites/alan-victory-v2.png", 12, false, 12),
    extinguisher: strip("/sprites/alan-extinguisher-v2.png", 16, false, 14),
    steak: strip("/sprites/alan-steak-v2.png", 16, false, 13),
    boots: strip("/sprites/alan-boots-v1.png", 10, false, 14),
    dryer: strip("/sprites/alan-dryer-v1.png", 8, false, 12),
    magnet: strip("/sprites/alan-magnet-v1.png", 10, false, 13),
    clipperFace: strip("/sprites/alan-clipperface-v2.png", 12, false, 15),
  },
  bayan: {
    idle: strip("/sprites/bayan-idle-v8.png", 12, true, 12),
    intro: strip("/sprites/bayan-intro-v1.png", 10, false, 14),
    jab: strip("/sprites/bayan-jab-v6.png", 28, false, 12),
    kick: strip("/sprites/bayan-jumpkick-v2.png", 16, false, 13),
    booger: strip("/sprites/bayan-cat-v3.png", 12, false, 16),
    block: strip("/sprites/bayan-block-v2.png", 20, true, 12),
    // Nov 21 2026 (FlexFox prompts): real hit + KO strips.
    // Hit: guard -> flinch -> recoil (eyes shut, pained) -> guard.
    // KO: stagger, lean back, falls FLAT on her back, lies still.
    hit: strip("/sprites/bayan-hit-v1.png", 28, false, 12),
    ko: strip("/sprites/bayan-ko-v1.png", 12, false, 28),
    // Nov 21 2026: victory — crouch, jump with arms raised, big smile, land.
    victory: strip("/sprites/bayan-victory-v1.png", 12, false, 12),
    extinguisher: strip("/sprites/bayan-extinguisher-v1.png", 24, false, 21),
    steak: strip("/sprites/bayan-steak-v1.png", 24, false, 23),
    boots: strip("/sprites/bayan-boots-v1.png", 10, false, 14),
    dryer: strip("/sprites/bayan-dryer-v1.png", 8, false, 12),
    magnet: strip("/sprites/bayan-magnet-v1.png", 10, false, 13),
    haircut: [strip("/sprites/bayan-haircut1-v2.png", 12, false, 19), strip("/sprites/bayan-haircut2-v3.png", 10, false, 13), strip("/sprites/bayan-haircut3-v2.png", 12, false, 19), strip("/sprites/bayan-haircut4-v3.png", 12, false, 18)],
    // Dec 22 P2: hairidle3b/2b are STAGE-1 hair (bald top + long side/back
    // hair), matching s1 actions — 3b wired as stage 1 (v5); stages 2/3
    // keep v4 bald+ponytail (wiring 2b/3b there would restore hair).
    hairIdle: [strip("/sprites/bayan-hairidle1-v4.png", 12, true, 12), strip("/sprites/bayan-hairidle2-v4.png", 12, true, 12), strip("/sprites/bayan-hairidle3-v4.png", 12, true, 12), strip("/sprites/bayan-hairidle4-v4.png", 12, true, 12)],
    racket: strip("/sprites/bayan-racket-v2.png", 12, false, 17),
    baldJab: strip("/sprites/bayan-baldjab-v1.png", 24, false, 12),
    baldKick: strip("/sprites/bayan-baldkick-v3.png", 24, false, 12),
    baldHeavy: strip("/sprites/bayan-baldcat-v3.png", 12, false, 9),
    baldBlock: strip("/sprites/bayan-baldblock-v1.png", 20, true, 12),
    baldHit: strip("/sprites/bayan-baldhit-v1.png", 12, false, 12),
    s1Jab: strip("/sprites/bayan-s1jab-v1.png", 24, false, 12),
    s1Kick: strip("/sprites/bayan-s1kick-v1.png", 24, false, 12),
    s1Heavy: strip("/sprites/bayan-s1cat-v2.png", 12, false, 8),
    s1Block: strip("/sprites/bayan-s1block-v1.png", 20, true, 12),
    s1Hit: strip("/sprites/bayan-s1hit-v1.png", 12, false, 12),
    s1Racket: strip("/sprites/bayan-s1racket-v2.png", 12, false, 12),
    baldRacket: strip("/sprites/bayan-baldracket-v2.png", 12, false, 12),
    s1Victory: strip("/sprites/bayan-s1victory-v1.png", 12, false, 12),
    baldVictory: strip("/sprites/bayan-baldvictory-v1.png", 12, false, 12),
    s1Ko: strip("/sprites/bayan-s1ko-v1.png", 12, false, 16),
    baldKo: strip("/sprites/bayan-baldko-v2.png", 12, false, 16), // Dec 24: legs/shoes restored (v1 truncated at knees), head-cut fall frames replaced
  },
  /** Mateo (Alan's friend, Nov 20 2026): same strikes as Alan for now —
   * jab / kick / booger (monster) / block. v8: v7 body + v5 face +
   * lighter skin. v9 (Nov 20): v8 + slightly snub nose. Alan's exact
   * body and limbs, Mateo's curly hair, v5 face, snub nose, white
   * shirt, dark blue shorts, light skin. Scaled 0.80 about the feet
   * (Alan's height). No intro strip yet (idle plays at battle start).
   * v10 (Nov 20): idle rebuilt — stable stance like Alan's (only
   * frames 1-6, no sideways lean; feet and left edge steady). v11
   * (Nov 20): idle rebuilt again — only frames 1-4, the single
   * outlier frame removed; now as steady as Alan (1px spans). */
  mateo: {
    idle: strip("/sprites/mateo-idle-v12.png", 12, true, 12),
    jab: strip("/sprites/mateo-jab-v9.png", 28, false, 12),
    kick: strip("/sprites/mateo-kick-v10.png", 12, false, 11),
    booger: strip("/sprites/mateo-booger-v10.png", 10, false, 14),
    block: strip("/sprites/mateo-block-v9.png", 20, true, 12),
    extinguisher: strip("/sprites/mateo-extinguisher-v1.png", 24, false, 21),
    steak: strip("/sprites/mateo-steak-v1.png", 24, false, 23),
    // Nov 21 2026 (FlexFox prompts): real hit strip. Guard -> impact
    // (white star at the cheek) -> recoil (eyes shut, pained) -> guard.
    // KO v2 (Nov 21): the v1 video never fell (only leaned back); v2 with
    // the stronger "topples over backwards and lands flat" wording falls
    // flat on his back and lies still. Note: his KO guard is ~195px (the
    // video drew him small and the lying body is wide), vs 255px idle.
    hit: strip("/sprites/mateo-hit-v2.png", 16, false, 12), // Dec 22 P2 recoil-left; intruding-arm frames excluded
    ko: strip("/sprites/mateo-ko-v2.png", 12, false, 28),
    // Nov 21 2026: victory — jump with arms raised, big smile, land.
    victory: strip("/sprites/mateo-victory-v1.png", 12, false, 12),
  },
  /** Kash (Alan's friend, Nov 20 2026): same scheme as Mateo — Alan's
   * body with Kash's face and clothes. Short light-brown hair, dark
   * glasses, dark grey Happy Halloween Pikachu shirt, grey-blue shorts.
   * Heavy is NOT a booger: the "booger" slot holds the Roblox
   * sledgehammer strip (28f). v1: full Roblox body. v2 (Nov 20): Kash's
   * OWN body kept — only the head becomes the Roblox box head and the
   * huge red sledgehammer is added; he slams it down. Scaled 0.80
   * about the feet (Alan's height). No intro strip yet. Idle v2
   * (Nov 20): rebuilt — stable stance like Alan's (only frames 1-6,
   * no sideways lean; feet and left edge steady). Idle v3 (Nov 20):
   * rebuilt again — only frames 1-4, the single outlier frame
   * removed; now as steady as Alan. Heavy v3 (Nov 20): hammer
   * draw/raise/slam slowed down — 6 frames each (was 4), ending
   * guard cut to 4; impact ~1.8s. Heavy v4 (Nov 20): REAL down-swing
   * — the v3 slam frames were just blurred wind-up, no hit; new
   * video generated of the hammer actually slamming down with a
   * dust impact; impact ~1.9s. */
  kash: {
    idle: strip("/sprites/kash-idle-v5.png", 12, true, 12), // Dec 22 P2 gaze-right
    jab: strip("/sprites/kash-jab-v1.png", 28, false, 12),
    kick: strip("/sprites/kash-kick-v1.png", 16, false, 14),
    booger: strip("/sprites/kash-roblox-v4.png", 12, false, 28),
    block: strip("/sprites/kash-block-v1.png", 20, true, 12),
    extinguisher: strip("/sprites/kash-extinguisher-v1.png", 24, false, 21),
    steak: strip("/sprites/kash-steak-v1.png", 24, false, 23),
    // Nov 21 2026 (FlexFox prompts): real hit + KO strips.
    // Hit: guard -> flinch -> recoil (eyes shut, pained) -> guard.
    // KO: stagger, lean back, falls FLAT on his back, lies still.
    hit: strip("/sprites/kash-hit-v2.png", 16, false, 12), // Dec 22 P2 recoil-left
    ko: strip("/sprites/kash-ko-v1.png", 12, false, 28),
    // Nov 21 2026: victory — arms raised, big smile. (The video opens
    // with a punch — frames f5/f8 are NOT in the strip.)
    victory: strip("/sprites/kash-victory-v1.png", 12, false, 12),
  },
  /** Luca (Kash's brother, Nov 20 2026): Bayan's body/height/limbs —
   * built on Bayan's idle strip, NOT scaled 0.80 (stays ~320px tall
   * like Bayan — measured 320 vs her 319). BLOND hair (light yellow
   * under the cap). Black cap, glasses, grey t-shirt, black shorts
   * with red trim, black sneakers. Heavy is NOT a booger: the "booger"
   * slot holds the Grim Reaper scythe strip (28f) — Luca glows purple,
   * transforms into the Grim Reaper (black hooded robe, scythe),
   * swings the scythe down. v2 (Nov 20): blond hair — all strips
   * rebuilt from the blond guard. v3 (Nov 20): boyish face — the v2
   * face looked like Bayan's; new face with strong straight eyebrows,
   * narrower eyes, more angular jaw. Idle rebuilt from eyes-open
   * stable frames 8-10 only (frame 7 had closed eyes). No intro
   * strip yet. */
  luca: {
    idle: strip("/sprites/luca-idle-v5.png", 12, true, 12),
    jab: strip("/sprites/luca-jab-v3.png", 28, false, 12),
    kick: strip("/sprites/luca-kick-v5.png", 20, false, 15), // Dec 24: Google Flow flat 2D kick, cream keyed, idle height/feet, gaze right, foot contact
    booger: strip("/sprites/luca-reaper-v6.png", 12, false, 28), // Dec 24: frame 23 broken hold (blade missing) -> impact pose, frame 25 shoes sliced -> idle guard
    block: strip("/sprites/luca-block-v3.png", 20, true, 12),
    extinguisher: strip("/sprites/luca-extinguisher-v1.png", 24, false, 21),
    steak: strip("/sprites/luca-steak-v1.png", 24, false, 23),
    // Nov 21 2026 (FlexFox prompts): real hit strip. Guard -> recoil
    // (eyes shut, pained grimace, fists up) -> guard. KO v2 (Nov 21):
    // the v1 video never fell; v2 with the faster "suddenly stumbles,
    // loses his balance at once" wording falls flat with X-shaped eyes
    // and lies still. Note: his KO guard is ~261px vs 320 idle (the
    // lying body is wide, forcing a small scale).
    hit: strip("/sprites/luca-hit-v1.png", 28, false, 12),
    ko: strip("/sprites/luca-ko-v2.png", 12, false, 28),
    // Nov 21 2026: victory — jump with arms raised, big smile, cap stays on.
    victory: strip("/sprites/luca-victory-v1.png", 12, false, 12),
  },
  /** Kai, the dragon boy (Dec 15 2026) — first of the transforming-kid
   * roster (Nurlan's direction: ready-made fighters with unique
   * abilities instead of a character creator). Messy dark hair with a
   * red-orange streak, amber eyes, orange dragon tee, navy pants, red
   * sneakers. Heavy ("booger" slot) = Dragon Breath: wings + horns +
   * claws burst out and he breathes fire. Super = FULL transformation
   * into a chibi dragon breathing a huge flame (unlocks at Green
   * belt). All 9 strips generated Dec 15 via the FlexFox prompts from
   * kai-guard-v1.png; jab/kick extracted denser (15f/19f @ 24fps) for
   * smoother motion. Boy scale: 255px tall like Alan. No intro strip. */
  kai: {
    idle: strip("/sprites/kai-idle-v3.png", 12, true, 12), // Dec 22 P2 gaze-right, ping-pong loop
    jab: strip("/sprites/kai-light-v1.png", 30, false, 19), // Dragon Breath (themed light, Dec 15)
    kick: strip("/sprites/kai-medium-v3.png", 24, false, 22), // Dragon Cyclone: fire wings+tail, flies high, spins in a fire tornado flip kick (airborne height preserved)
    booger: strip("/sprites/kai-heavy2-v1.png", 20, false, 19), // Dragon Claws X-slash
    block: strip("/sprites/kai-block-v1.png", 20, true, 10),
    hit: strip("/sprites/kai-hit-v2.png", 16, false, 12), // Dec 22 P2 recoil-left; intruding red fist erased/excluded
    ko: strip("/sprites/kai-ko-v2.png", 12, false, 12), // Dec 22 P2 flat KO, full size
    victory: strip("/sprites/kai-victory-v1.png", 12, false, 14),
    super: strip("/sprites/kai-super-v1.png", 18, false, 22),
    steak: strip("/sprites/kai-steak-v1.png", 24, false, 23),
    boots: strip("/sprites/kai-boots-v1.png", 10, false, 10),
    dryer: strip("/sprites/kai-dryer-v1.png", 8, false, 10),
    magnet: strip("/sprites/kai-magnet-v1.png", 10, false, 10),
    angry: strip("/sprites/kai-angry-v1.png", 24, false, 21),
  },
  /** Rex, the dinosaur boy (Dec 15 2026) — second transforming-kid
   * roster fighter. Green mohawk crest (Nurlan picked it over the
   * spiky-hair v1), green eyes, green footprint tee, khaki cargo
   * shorts. Heavy ("booger" slot) = Tail Swipe: tail + back spikes +
   * claws burst out, spin tail swipe. Super = FULL transformation
   * into a chibi T-rex that roars (Green belt unlock, same as Kai).
   * v2 strips are frame-trimmed (guard start, no long tails). */
  rex: {
    idle: strip("/sprites/rex-idle-v2.png", 12, true, 12),
    jab: strip("/sprites/rex-light-v1.png", 24, false, 15), // Claw Slash (themed light, Dec 15)
    kick: strip("/sprites/rex-medium-v2.png", 20, false, 16), // Dino Stomp: tail+spikes, HIGH jump, stomp down (airborne height preserved)
    booger: strip("/sprites/rex-heavy-v2.png", 20, false, 19),
    block: strip("/sprites/rex-block-v1.png", 20, true, 9),
    hit: strip("/sprites/rex-hit-v1.png", 28, false, 10),
    ko: strip("/sprites/rex-ko-v2.png", 12, false, 12), // Dec 22 P2 flat KO (hair tip clipped in source)
    victory: strip("/sprites/rex-victory-v2.png", 8, false, 5),
    super: strip("/sprites/rex-super-v2.png", 20, false, 18),
    extinguisher: strip("/sprites/rex-extinguisher-v1.png", 24, false, 21),
    angry: strip("/sprites/rex-angry-v1.png", 24, false, 21),
    chase: strip("/sprites/rex-chase-v1.png", 24, false, 19),
  },
  /** Zara, the lightning girl (Dec 19-20 2026, Nurlan's design: Black
   * girl, puff ponytails with yellow lightning clips, electric-blue
   * eyes, yellow tee with BLUE bolt). Light Spark Punch, medium
   * Lightning Kick (Kling 4.5), heavy Thunder Bolt, super Storm Form
   * (Kling 4.5 fixed camera). Funny-block defender strips vs Kai/Rex
   * supers included; rubber-boots block vs HER super not built yet. */
  zara: {
    idle: strip("/sprites/zara-idle-v1.png", 12, true, 12),
    jab: strip("/sprites/zara-jab-v1.png", 16, false, 7),
    kick: strip("/sprites/zara-kick-v2.png", 14, false, 12), // Dec 22 P2 forward kick full size, foot to x313
    booger: strip("/sprites/zara-heavy-v2.png", 12, false, 10), // Thunder Bolt, Kling 4.5 solid bolt
    block: strip("/sprites/zara-block-v1.png", 12, true, 7),
    hit: strip("/sprites/zara-hit-v1.png", 12, false, 8),
    ko: strip("/sprites/zara-ko-v2.png", 8, false, 9),
    victory: strip("/sprites/zara-victory-v1.png", 14, false, 14),
    super: strip("/sprites/zara-super-v1.png", 16, false, 15),
    extinguisher: strip("/sprites/zara-extinguisher-v1.png", 14, false, 9),
    steak: strip("/sprites/zara-steak-v1.png", 14, false, 7),
    angry: strip("/sprites/zara-angry-v1.png", 14, false, 10),
  },
  /** Yuki, the ice girl (Dec 20 2026, Nurlan's move picks): light
   * Ice Kiss (heart snowflake freezes the opponent), medium Snow
   * Tornado Kick, heavy Santa Sleigh (she whistles, Santa rams the
   * opponent), super Snow Leopard transformation. Kling 4.5 for
   * strikes/super, Seedance for states. Hair-dryer funny block vs
   * her super not built yet. */
  yuki: {
    idle: strip("/sprites/yuki-idle-v2.png", 12, true, 12),
    jab: strip("/sprites/yuki-jab-v1.png", 14, false, 7),
    kick: strip("/sprites/yuki-kick-v1.png", 14, false, 9),
    booger: strip("/sprites/yuki-heavy-v1.png", 12, false, 10),
    block: strip("/sprites/yuki-block-v1.png", 12, true, 7),
    hit: strip("/sprites/yuki-hit-v1.png", 12, false, 8),
    ko: strip("/sprites/yuki-ko-v1.png", 12, false, 10),
    victory: strip("/sprites/yuki-victory-v1.png", 14, false, 10),
    super: strip("/sprites/yuki-super-v1.png", 14, false, 12),
    extinguisher: strip("/sprites/yuki-extinguisher-v1.png", 14, false, 9),
    steak: strip("/sprites/yuki-steak-v2.png", 10, false, 12),
    angry: strip("/sprites/yuki-angry-v1.png", 14, false, 9),
  },
  /** Bolt, the cyborg boy (Dec 20 2026, Nurlan's picks): light
   * Rocket Punch (fist on cable), medium Jet Kick, heavy Call Drone
   * (drone flies across arena as overlay sprite), super Tank Mode.
   * Magnet funny block vs his super not built yet. */
  bolt: {
    idle: strip("/sprites/bolt-idle-v2.png", 12, true, 12),
    jab: strip("/sprites/bolt-jab-v3.png", 12, false, 9),
    kick: strip("/sprites/bolt-kick-v2.png", 14, false, 10),
    booger: strip("/sprites/bolt-heavy-v2.png", 12, false, 11),
    block: strip("/sprites/bolt-block-v2.png", 15, true, 9),
    hit: strip("/sprites/bolt-hit-v1.png", 12, false, 8),
    ko: strip("/sprites/bolt-ko-v1.png", 12, false, 9),
    victory: strip("/sprites/bolt-victory-v1.png", 14, false, 10),
    super: strip("/sprites/bolt-super-v2.png", 14, false, 12),
    extinguisher: strip("/sprites/bolt-extinguisher-v2.png", 14, false, 9),
    steak: strip("/sprites/bolt-steak-v3.png", 10, false, 11),
    angry: strip("/sprites/bolt-angry-v2.png", 14, false, 9),
  },
  /** Nolan v1 (Dec 25-26 2026, c6abee22): original chibi, smaller
   * head, green Crocs, toy blaster with bayonet. Restored Dec 26 at
   * Nurlan's request after v2/v3 redraws. Light Dart Pop ranged,
   * medium Bayonet Lunge short dash, heavy Crocs Stomp dash,
   * super Dart Barrage ranged. Block reuses idle. */
  nolan: {
    idle: strip("/sprites/nolan-idle-v1.png", 12, true, 12),
    jab: strip("/sprites/nolan-light-v1.png", 14, false, 14), // Dart Pop (ranged, no dash)
    kick: strip("/sprites/nolan-medium-v1.png", 14, false, 14), // Bayonet Lunge (short dash)
    booger: strip("/sprites/nolan-heavy-v1.png", 14, false, 16), // Crocs Stomp (dash)
    block: strip("/sprites/nolan-idle-v1.png", 12, true, 12),
    hit: strip("/sprites/nolan-hit-v1.png", 16, false, 14),
    ko: strip("/sprites/nolan-ko-v1.png", 12, false, 16),
    victory: strip("/sprites/nolan-victory-v1.png", 12, false, 16),
    super: strip("/sprites/nolan-super-v1.png", 14, false, 16), // Dart Barrage (ranged)
  },
  /** Kenji (Dec 30 2026): ninja kid, red headband, mask. Anchor-first
   * pipeline (neutral anchor -> storyboard sheets -> video clips ->
   * chroma-keyed strips, height normalized to ~253px like Bayan/Alan).
   * Light Fuma Boomerang (ranged), medium Katana Slash (dash draw-slash from
   * the low stance, Dec 30 approved video; replaces Log Trick), heavy Triple Clone Rush (wide 620px frames),
   * super Giant Frog Summon (hand signs -> palm -> circle -> frog
   * squash/stretch landing, wide 652px frames), funny block red
   * umbrella (placeholder incoming shurikens removed from strip).
   * Hit/KO procedural (no strips yet); victory = proud pose + frog. */
  kenji: {
    idle: strip("/sprites/kenji-idle-v2.png", 8, true, 8), // low katana stance, breathing sway (Dec 30 approved video)
    jab: strip("/sprites/kenji-light-v1.png", 14, false, 16), // Fuma Boomerang (ranged)
    kick: { src: "/sprites/kenji-katana-v1.png", fps: 14, loop: false, frames: 18, frameWidth: 580, frameHeight: 348 }, // Katana Slash: dash draw-slash, sparks frame 6, resheath
    booger: { src: "/sprites/kenji-heavy-v1.png", fps: 14, loop: false, frames: 18, frameWidth: 620, frameHeight: 348 }, // Triple Clone Rush
    block: strip("/sprites/kenji-block-v1.png", 16, false, 14), // umbrella funny block
    victory: { src: "/sprites/kenji-victory-v1.png", fps: 10, loop: false, frames: 10, frameWidth: 652, frameHeight: 348 },
    super: { src: "/sprites/kenji-super-v1.png", fps: 12, loop: false, frames: 20, frameWidth: 652, frameHeight: 348 }, // Giant Frog Summon
  },
};

/**
 * The booger monster, separated from Alan's strip: Alan's old booger strip
 * (v4) had him vanish for frames 11-27 (only the booger/monster was drawn),
 * so he looked like he turned into the monster. Now Alan's strip (v5) shows
 * only Alan (throw, then guard), and the monster is its own strip that runs
 * across the arena to the defender. 17 frames: booger flies, lands, grows
 * into the monster, runs, slaps (last frames = the impact).
 */
export const MONSTER_BOOGER: StripConfig = strip("/sprites/monster-booger.png", 12, false, 17);
