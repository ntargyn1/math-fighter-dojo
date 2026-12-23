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

/** Light haptic tap on impact (Android); no-op elsewhere. */
export function buzz(power: number) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
      navigator.vibrate(power >= 3 ? [28, 30, 55] : power === 2 ? 32 : 14);
  } catch { /* unsupported */ }
}
