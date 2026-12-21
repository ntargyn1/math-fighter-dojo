/**
 * Arena backgrounds (Dec 20 2026 overnight redesign, Nurlan asked for
 * arenas + full UI redesign). Pure inline SVG scenes — no external
 * images, no emoji props. Each scene: sky/wall, midground shapes,
 * ground the fighters stand on. viewBox 640x400 (16/10), slice-cropped.
 */
export type ArenaId = "dojo" | "bamboo" | "sunset" | "snow" | "volcano" | "beach";

export const ARENAS: { id: ArenaId; name: string }[] = [
  { id: "dojo", name: "Dojo Hall" },
  { id: "bamboo", name: "Bamboo Forest" },
  { id: "sunset", name: "Sunset Rooftop" },
  { id: "snow", name: "Snow Mountain" },
  { id: "volcano", name: "Volcano" },
  { id: "beach", name: "Beach" },
];

export const arenaName = (id: ArenaId) => ARENAS.find((a) => a.id === id)?.name ?? "Dojo Hall";

/** Boss campaign rotates arenas per boss; final boss gets the volcano. */
export const arenaForBoss = (index: number): ArenaId =>
  (["bamboo", "beach", "snow", "sunset", "volcano"] as ArenaId[])[Math.max(0, Math.min(index, 4))];

function DojoScene() {
  return (
    <>
      <rect width="640" height="400" fill="#f7e3bd" />
      <rect width="640" height="270" fill="#f3d9ae" />
      {/* shoji windows */}
      {[70, 250, 430].map((x) => (
        <g key={x}>
          <rect x={x} y="42" width="140" height="180" rx="6" fill="#fff7e0" stroke="#8a5a33" strokeWidth="8" />
          <path d={`M${x + 47} 42 V222 M${x + 93} 42 V222 M${x} 102 H${x + 140} M${x} 162 H${x + 140}`} stroke="#c99a63" strokeWidth="4" />
        </g>
      ))}
      {/* hanging banner */}
      <rect x="292" y="0" width="56" height="118" fill="#c62828" />
      <circle cx="320" cy="52" r="20" fill="#fff7e0" />
      <path d="M306 92 h28 M320 78 v28" stroke="#fff7e0" strokeWidth="7" strokeLinecap="round" />
      {/* wooden floor */}
      <rect y="270" width="640" height="130" fill="#b97e46" />
      {[292, 318, 346, 376].map((y) => (
        <rect key={y} y={y} width="640" height="4" fill="#9a6535" />
      ))}
      <ellipse cx="320" cy="352" rx="270" ry="34" fill="#a56c3a" />
      <ellipse cx="320" cy="348" rx="270" ry="34" fill="#c98d52" />
    </>
  );
}

function BambooScene() {
  const stalks = [18, 58, 104, 150, 470, 516, 562, 606];
  return (
    <>
      <rect width="640" height="400" fill="#bfe8c9" />
      <circle cx="520" cy="70" r="38" fill="#fff3b0" />
      <path d="M0 250 Q160 190 320 240 T640 230 V400 H0 Z" fill="#7cc78f" />
      {stalks.map((x, i) => (
        <g key={x}>
          <rect x={x} y={-10 + (i % 3) * 18} width="17" height="330" rx="8" fill={i % 2 ? "#3e9e57" : "#54b96e"} />
          {[60, 140, 220].map((y) => (
            <rect key={y} x={x - 2} y={y + (i % 3) * 18} width="21" height="6" rx="3" fill="#2e7d45" />
          ))}
          <path d={`M${x + 8} ${44 + (i % 3) * 18} q34 -22 52 -6 q-30 16 -52 6`} fill="#2e7d45" />
        </g>
      ))}
      <rect y="318" width="640" height="82" fill="#5da86e" />
      <ellipse cx="320" cy="356" rx="275" ry="32" fill="#79c489" />
    </>
  );
}

function SunsetScene() {
  return (
    <>
      <rect width="640" height="400" fill="#ffb26b" />
      <rect width="640" height="200" fill="#ff8e63" />
      <circle cx="320" cy="215" r="62" fill="#ffe29a" />
      {/* city skyline */}
      <path d="M0 400 V250 h52 v-46 h44 v70 h40 V196 h54 v84 h42 v-58 h50 v58 h44 V206 h52 v74 h40 v-44 h48 v44 h42 v-66 h50 v66 h46 V400 Z" fill="#7a4a6e" />
      {Array.from({ length: 26 }, (_, i) => (
        <rect key={i} x={18 + (i % 13) * 48} y={252 + Math.floor(i / 13) * 44} width="10" height="13" fill="#ffd97a" opacity="0.9" />
      ))}
      {/* rooftop */}
      <rect y="318" width="640" height="82" fill="#5b3a5e" />
      <rect y="318" width="640" height="10" fill="#8a5a7d" />
      <ellipse cx="320" cy="358" rx="275" ry="30" fill="#6e4870" />
    </>
  );
}

function SnowScene() {
  return (
    <>
      <rect width="640" height="400" fill="#cfe9fb" />
      <circle cx="96" cy="66" r="34" fill="#ffffff" opacity="0.95" />
      <path d="M-20 320 L150 120 L300 320 Z" fill="#9fc7e8" />
      <path d="M110 168 L150 120 L192 170 L168 158 L150 176 L132 156 Z" fill="#ffffff" />
      <path d="M300 320 L470 96 L660 320 Z" fill="#8ab8dd" />
      <path d="M424 150 L470 96 L518 152 L492 138 L470 160 L448 136 Z" fill="#ffffff" />
      {/* pine trees */}
      {[36, 86, 540, 592].map((x) => (
        <g key={x}>
          <path d={`M${x} 190 l26 58 h-52 Z M${x} 226 l30 62 h-60 Z`} fill="#2e7d6b" />
          <rect x={x - 5} y="284" width="10" height="26" fill="#7a4a33" />
        </g>
      ))}
      <rect y="312" width="640" height="88" fill="#f4fbff" />
      <ellipse cx="320" cy="356" rx="278" ry="32" fill="#e2f2fd" />
      {Array.from({ length: 30 }, (_, i) => (
        <circle key={i} cx={(i * 83) % 640} cy={(i * 47) % 260} r={i % 3 === 0 ? 4 : 2.6} fill="#ffffff" opacity="0.9" />
      ))}
    </>
  );
}

function VolcanoScene() {
  return (
    <>
      <rect width="640" height="400" fill="#4a2c3d" />
      <circle cx="540" cy="64" r="30" fill="#ffb26b" />
      <path d="M150 330 L282 118 h76 L490 330 Z" fill="#6e4258" />
      <path d="M282 118 h76 l14 34 h-104 Z" fill="#8a5568" />
      <path d="M306 152 q14 60 -6 108 q-6 30 12 58 l22 0 q-18 -70 2 -166 Z" fill="#ff7b33" />
      <path d="M338 152 q26 44 16 96 l18 6 q6 -58 -12 -102 Z" fill="#ffa53d" />
      <ellipse cx="320" cy="122" rx="42" ry="10" fill="#ffd23d" />
      {[70, 130, 500, 566].map((x, i) => (
        <path key={x} d={`M${x} 330 l22 -64 l24 64 Z`} fill={i % 2 ? "#5b3649" : "#663d52"} />
      ))}
      <rect y="322" width="640" height="78" fill="#3d2433" />
      <ellipse cx="320" cy="358" rx="278" ry="30" fill="#553145" />
      {Array.from({ length: 18 }, (_, i) => (
        <circle key={i} cx={(i * 97) % 640} cy={60 + ((i * 61) % 230)} r={i % 3 === 0 ? 3.4 : 2.2} fill="#ffa53d" opacity="0.85" />
      ))}
    </>
  );
}

function BeachScene() {
  return (
    <>
      <rect width="640" height="400" fill="#aee6ff" />
      <circle cx="86" cy="64" r="36" fill="#ffe97a" />
      <rect y="196" width="640" height="96" fill="#37b6e8" />
      {[222, 252, 280].map((y, r) => (
        <path
          key={y}
          d={`M0 ${y} q40 -12 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="5"
          opacity={0.75 - r * 0.18}
          strokeLinecap="round"
        />
      ))}
      {/* palms */}
      {[52, 588].map((x) => (
        <g key={x}>
          <path d={`M${x} 330 q6 -80 ${x < 320 ? 26 : -26} -128`} fill="none" stroke="#9a6a3d" strokeWidth="13" strokeLinecap="round" />
          {[-52, -26, 0, 26, 52].map((a) => (
            <path
              key={a}
              d={`M${x + (x < 320 ? 26 : -26)} 202 q${a} -34 ${a * 1.7} -12`}
              fill="none"
              stroke="#35a852"
              strokeWidth="9"
              strokeLinecap="round"
            />
          ))}
        </g>
      ))}
      <path d="M0 292 Q320 262 640 292 V400 H0 Z" fill="#ffe3a3" />
      <ellipse cx="320" cy="358" rx="278" ry="30" fill="#ffd98a" />
    </>
  );
}

const SCENES: Record<ArenaId, () => React.ReactNode> = {
  dojo: DojoScene,
  bamboo: BambooScene,
  sunset: SunsetScene,
  snow: SnowScene,
  volcano: VolcanoScene,
  beach: BeachScene,
};

export function ArenaBackground({ arena }: { arena: ArenaId }) {
  const Scene = SCENES[arena] ?? DojoScene;
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 640 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <Scene />
    </svg>
  );
}

/** Mini preview used by the arena picker on the home screen. */
export function ArenaThumb({ arena }: { arena: ArenaId }) {
  const Scene = SCENES[arena] ?? DojoScene;
  return (
    <svg className="h-full w-full" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <Scene />
    </svg>
  );
}
