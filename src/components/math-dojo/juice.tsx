import { motion } from "framer-motion";

/** Juice pass (Dec 22 2026, Nurlan): themed cartoon particles, dust and
 * ground shadow. SVG shapes only — no emoji props, no plain circles. */
export type ParticleKind = "stars" | "fire" | "zap" | "snow" | "slime" | "hair" | "rock" | "hearts";

const COLORS: Record<ParticleKind, string[]> = {
  stars: ["#facc15", "#f97316", "#fff7ed"],
  fire: ["#ef4444", "#f97316", "#facc15"],
  zap: ["#facc15", "#38bdf8", "#fef9c3"],
  snow: ["#e0f2fe", "#7dd3fc", "#ffffff"],
  slime: ["#22c55e", "#84cc16", "#bbf7d0"],
  hair: ["#1f2937", "#374151", "#111827"],
  rock: ["#94a3b8", "#cbd5e1", "#64748b"],
  hearts: ["#f472b6", "#fb7185", "#fda4af"],
};

function Shape({ kind, color, size }: { kind: ParticleKind; color: string; size: number }) {
  const s = { width: size, height: size };
  if (kind === "zap")
    return (<svg viewBox="0 0 24 24" style={s}><path d="M13 1 L4 14 h6 L8 23 L20 9 h-7 Z" fill={color} stroke="#92400e" strokeWidth="1.4" /></svg>);
  if (kind === "fire")
    return (<svg viewBox="0 0 24 24" style={s}><path d="M12 1 Q17 8 19 13 a7 8 0 1 1 -14 0 Q6 8 12 1Z" fill={color} stroke="#7f1d1d" strokeWidth="1.2" /><path d="M12 10 q3 4 2 7 a3.4 4 0 1 1 -5 0 q0-4 3-7Z" fill="#fef3c7" /></svg>);
  if (kind === "snow")
    return (<svg viewBox="0 0 24 24" style={s}><g stroke={color} strokeWidth="2.4" strokeLinecap="round"><path d="M12 2v20M3 7l18 10M21 7L3 17" /><path d="M12 2l-3 4M12 2l3 4M12 22l-3-4M12 22l3-4" /></g></svg>);
  if (kind === "slime" || kind === "rock")
    return (<svg viewBox="0 0 24 24" style={s}><path d="M12 2 q8 9 8 14 a8 6.5 0 1 1 -16 0 q0-5 8-14Z" fill={color} stroke="rgba(0,0,0,.35)" strokeWidth="1.2" /><ellipse cx="9" cy="14" rx="2.4" ry="3.4" fill="rgba(255,255,255,.65)" /></svg>);
  if (kind === "hair")
    return (<svg viewBox="0 0 24 24" style={s}><path d="M4 20 Q6 6 14 3 M9 21 Q11 8 19 5 M3 14 Q10 10 20 12" stroke={color} strokeWidth="2.6" fill="none" strokeLinecap="round" /></svg>);
  if (kind === "hearts")
    return (<svg viewBox="0 0 24 24" style={s}><path d="M12 21 C4 15 2 10 5 6 a4.5 4.5 0 0 1 7 1 a4.5 4.5 0 0 1 7-1 c3 4 1 9-7 15Z" fill={color} stroke="#881337" strokeWidth="1.2" /></svg>);
  return (<svg viewBox="0 0 24 24" style={s}><path d="M12 1 l3 7 7.5.7 -5.6 5 1.7 7.3 L12 17.4 5.4 21 7.1 13.7 1.5 8.7 9 8Z" fill={color} stroke="#92400e" strokeWidth="1.2" /></svg>);
}

/** Burst of themed particles flying out of the contact point.
 * power 1 light / 2 heavy / 3 super-KO scales count, speed, size. */
export function ParticleBurst({ kind, power = 1, dir = 1 }: { kind: ParticleKind; power?: number; dir?: 1 | -1 }) {
  const n = 7 + power * 5;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[34%] z-20">
      {Array.from({ length: n }).map((_, i) => {
        const ang = (i / n) * Math.PI * 2 + (i % 3) * 0.35;
        const dist = (46 + (i % 4) * 22) * (0.8 + power * 0.28);
        const dx = Math.cos(ang) * dist + dir * 26 * power;
        const dy = Math.sin(ang) * dist * 0.82 - 18;
        return (
          <motion.div key={i} className="absolute"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1.25, rotate: 0 }}
            animate={{ x: dx, y: [0, dy, dy + 44], opacity: [1, 1, 0], scale: 0.35, rotate: (i % 2 ? 1 : -1) * (140 + i * 22) }}
            transition={{ duration: 0.52 + power * 0.1, ease: "easeOut", times: [0, 0.55, 1] }}>
            <Shape kind={kind} color={COLORS[kind][i % 3]} size={13 + (i % 3) * 6 + power * 3} />
          </motion.div>
        );
      })}
      {/* impact flash star behind the burst */}
      <motion.svg viewBox="0 0 100 100" className="absolute -left-12 -top-12 h-24 w-24"
        initial={{ scale: 0.3, opacity: 0.95, rotate: 0 }}
        animate={{ scale: 1.15 + power * 0.35, opacity: 0, rotate: 28 }}
        transition={{ duration: 0.3, ease: "easeOut" }}>
        <path d="M50 2 L60 34 L94 22 L68 46 L98 58 L64 62 L78 94 L52 70 L34 98 L36 64 L4 74 L30 50 L2 36 L36 36 L26 4 L46 30Z" fill="#fef9c3" stroke="#f59e0b" strokeWidth="2.5" />
      </motion.svg>
    </div>
  );
}

/** Cartoon dust puffs kicked up on dash / landing. */
export function DustPuff({ dir = 1 }: { dir?: 1 | -1 }) {
  return (
    <div className="pointer-events-none absolute bottom-[1%] left-1/2 z-10">
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.svg key={i} viewBox="0 0 60 40" className="absolute" style={{ width: 34 + i * 9, left: -20 - i * 6 }}
          initial={{ x: 0, y: 0, opacity: 0.85, scale: 0.55 }}
          animate={{ x: -dir * (26 + i * 17), y: -6 - i * 3, opacity: 0, scale: 1.35 }}
          transition={{ duration: 0.55, delay: i * 0.045, ease: "easeOut" }}>
          <path d="M14 34 a12 10 0 0 1 4-19 a14 12 0 0 1 24-4 a11 10 0 0 1 8 14 a10 9 0 0 1-6 9Z" fill="#e7e5e4" stroke="rgba(0,0,0,.18)" strokeWidth="2" />
        </motion.svg>
      ))}
    </div>
  );
}

/** Soft ground shadow; squashes/fades while the fighter is airborne. */
export function GroundShadow({ airborne }: { airborne: boolean }) {
  return (
    <motion.div aria-hidden className="pointer-events-none absolute bottom-[0.5%] left-1/2 z-0 h-[4.5%] w-[72%] -translate-x-1/2 rounded-[50%] bg-black/35 blur-[3px]"
      animate={{ scaleX: airborne ? 0.55 : 1, opacity: airborne ? 0.45 : 1 }}
      transition={{ duration: 0.28, ease: "easeOut" }} />
  );
}

/** Power-up charge aura (Dec 26 2026): themed shapes converge into the
 * attacker while a glow ring tightens at the feet — the anticipation
 * beat before a heavy/super lands. power 2 heavy / 3 super. */
export function ChargeAura({ kind, power = 2, durationMs = 400 }: { kind: ParticleKind; power?: number; durationMs?: number }) {
  const dur = durationMs / 1000;
  const n = power >= 3 ? 14 : 10;
  return (
    <div className="pointer-events-none absolute inset-0 z-20" data-charge-aura={power}>
      {/* glow tightening at the feet */}
      <motion.div className="absolute bottom-[0.5%] left-1/2 h-[7%] w-[86%] -translate-x-1/2 rounded-[50%]"
        style={{ background: `radial-gradient(ellipse at center, ${COLORS[kind][0]}cc 0%, ${COLORS[kind][1]}55 55%, transparent 75%)` }}
        initial={{ scaleX: 1.35, opacity: 0 }}
        animate={{ scaleX: [1.35, 0.82, 1.02], opacity: [0, 0.95, 0.75] }}
        transition={{ duration: dur, times: [0, 0.8, 1], ease: "easeIn" }} />
      {/* tightening ring around the body */}
      <motion.svg viewBox="0 0 200 200" className="absolute left-1/2 top-[40%]"
        style={{ width: 150 + power * 22, height: 150 + power * 22, marginLeft: -(75 + power * 11), marginTop: -(75 + power * 11) }}
        initial={{ scale: 1.25, opacity: 0, rotate: 0 }}
        animate={{ scale: [1.25, 0.78, 0.92], opacity: [0, 0.95, 0.8], rotate: 40 }}
        transition={{ duration: dur, times: [0, 0.8, 1], ease: "easeIn" }}>
        <ellipse cx="100" cy="100" rx="86" ry="68" fill="none" stroke={COLORS[kind][0]} strokeWidth="7" strokeLinecap="round" strokeDasharray="30 16" />
        <ellipse cx="100" cy="100" rx="86" ry="68" fill="none" stroke="#fff7ed" strokeWidth="2.5" opacity="0.9" />
      </motion.svg>
      {/* rising aura flames behind the body */}
      {[0, 1, 2].map((i) => (
        <motion.svg key={`flame-${i}`} viewBox="0 0 24 24" className="absolute bottom-[2%]"
          style={{ left: `${28 + i * 18}%`, width: 30 + power * 7, height: 30 + power * 7 }}
          initial={{ y: 6, opacity: 0, scaleY: 0.5 }}
          animate={{ y: [6, -14 - power * 4], opacity: [0, 0.85, 0], scaleY: [0.5, 1.5] }}
          transition={{ duration: dur, delay: i * 0.07, ease: "easeIn" }}>
          <path d="M12 1 Q17 8 19 13 a7 8 0 1 1 -14 0 Q6 8 12 1Z" fill={COLORS[kind][i % 3]} opacity="0.8" />
        </motion.svg>
      ))}
      {/* themed shapes spiralling in toward the chest */}
      {Array.from({ length: n }).map((_, i) => {
        const ang = (i / n) * Math.PI * 2;
        const r = 50 + (i % 3) * 15 + power * 6;
        return (
          <motion.div key={i} className="absolute left-1/2 top-[42%]"
            initial={{ x: Math.cos(ang) * r, y: Math.sin(ang) * r * 0.72, opacity: 0, scale: 0.5, rotate: 0 }}
            animate={{ x: Math.cos(ang + 1.1) * 10, y: Math.sin(ang + 1.1) * 8 - 6, opacity: [0, 1, 0.9], scale: 1.05, rotate: (i % 2 ? 1 : -1) * 160 }}
            transition={{ duration: dur, delay: (i % 4) * 0.035, ease: "easeIn" }}>
            <Shape kind={kind} color={COLORS[kind][i % 3]} size={14 + (i % 3) * 6 + power * 3} />
          </motion.div>
        );
      })}
    </div>
  );
}

/** Shockwave ring at the contact point (Dec 26 2026): two thick cartoon
 * ellipses burst outward with speed ticks — heavy small, super big.
 * Sits on top of the existing particles/dust/hit-stop, doesn't replace. */
export function Shockwave({ kind, power = 2, dir = 1 }: { kind: ParticleKind; power?: number; dir?: 1 | -1 }) {
  const big = power >= 3;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[38%] z-30" data-shockwave={power}>
      {[0, 1].map((i) => (
        <motion.svg key={i} viewBox="0 0 200 200" className="absolute"
          style={{ width: big ? 230 : 168, height: big ? 230 : 168, left: big ? -115 : -84, top: big ? -115 : -84 }}
          initial={{ scale: 0.16, opacity: 1, rotate: i * 24 }}
          animate={{ scale: big ? 1.25 : 1.05, opacity: [1, 0.95, 0], rotate: i * 24 + dir * 14 }}
          transition={{ duration: big ? 0.52 : 0.42, delay: i * 0.07, times: [0, 0.55, 1], ease: [0.12, 0.8, 0.3, 1] }}>
          <ellipse cx="100" cy="100" rx="88" ry="64" fill="none"
            stroke={i === 0 ? "#fff7ed" : COLORS[kind][0]} strokeWidth={i === 0 ? 17 : 11} strokeLinecap="round"
            strokeDasharray={i === 0 ? undefined : "26 14"} opacity={i === 0 ? 0.95 : 0.9} />
          <ellipse cx="100" cy="100" rx="88" ry="64" fill="none"
            stroke={COLORS[kind][1]} strokeWidth="4" opacity="0.85" />
        </motion.svg>
      ))}
      {/* speed ticks flying past the defender */}
      {[0, 1, 2, 3].map((i) => (
        <motion.div key={`tick-${i}`} className="absolute rounded-full"
          style={{ width: big ? 54 : 40, height: 6, top: -34 + i * 22, background: COLORS[kind][i % 3], boxShadow: "0 1px 0 rgba(0,0,0,.25)" }}
          initial={{ x: dir * -8, opacity: 0.95, scaleX: 0.4 }}
          animate={{ x: dir * (big ? 118 : 92), opacity: 0, scaleX: 1.25 }}
          transition={{ duration: 0.36, delay: i * 0.03, ease: "easeOut" }} />
      ))}
    </div>
  );
}

/** Light haptic tap on impact (Android); no-op elsewhere. */
export function buzz(power: number) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
      navigator.vibrate(power >= 3 ? [28, 30, 55] : power === 2 ? 32 : 14);
  } catch { /* unsupported */ }
}
