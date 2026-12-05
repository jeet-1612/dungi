/**
 * Original illustrated artwork for the homepage hero (no stock photos): each
 * garment sits inside a gold Mughal arch with mandala and paisley accents.
 * Shown on the brand slides until real banner photos are uploaded in the CMS.
 */

export type HeroArtKind = "saree" | "kurti" | "suit" | "accessories";

export interface HeroTheme {
  /** CSS background for the slide. */
  background: string;
  /** Main garment colour, its shade, and the accent used for embroidery. */
  fabric: string;
  fabricShade: string;
  accent: string;
}

export const HERO_THEMES: Record<HeroArtKind, HeroTheme> = {
  saree: {
    background: "linear-gradient(115deg,#3f061e 0%,#650d32 40%,#8e1e50 75%,#a8356a 100%)",
    fabric: "#d6336c",
    fabricShade: "#a01848",
    accent: "#f3c969",
  },
  kurti: {
    background: "linear-gradient(115deg,#082f30 0%,#0f4a4a 40%,#17635f 75%,#2a7a6f 100%)",
    fabric: "#f0a92e",
    fabricShade: "#c47f12",
    accent: "#7a0f3a",
  },
  suit: {
    background: "linear-gradient(115deg,#1f1238 0%,#3b1d5c 40%,#5b2a78 75%,#7a3d8c 100%)",
    fabric: "#f6c6cf",
    fabricShade: "#e295a6",
    accent: "#e8b64c",
  },
  accessories: {
    background: "linear-gradient(115deg,#3a0f0a 0%,#5e1a12 40%,#8a3420 75%,#a8512b 100%)",
    fabric: "#c0392b",
    fabricShade: "#8e2418",
    accent: "#f3c969",
  },
};

const GOLD = "#e9c46a";
const GOLD_DARK = "#b8892f";

export function HeroArt({ kind }: { kind: HeroArtKind }) {
  const theme = HERO_THEMES[kind];
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${kind}-arch`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={`${kind}-fabric`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={theme.fabric} />
          <stop offset="1" stopColor={theme.fabricShade} />
        </linearGradient>
        <linearGradient id={`${kind}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7dc8f" />
          <stop offset="1" stopColor={GOLD_DARK} />
        </linearGradient>
        <clipPath id={`${kind}-clip`}>
          <path d={ARCH_INNER} />
        </clipPath>
      </defs>

      {/* Halo and mandala behind the arch */}
      <circle cx="200" cy="205" r="190" fill="#fff" opacity="0.05" />
      <Mandala cx={200} cy={150} r={150} color={GOLD} opacity={0.18} />

      {/* Jharokha arch */}
      <path d={ARCH_OUTER} fill="none" stroke={`url(#${kind}-gold)`} strokeWidth="5" />
      <path d={ARCH_INNER} fill={`url(#${kind}-arch)`} stroke={GOLD} strokeOpacity="0.55" strokeWidth="1.5" />
      <g clipPath={`url(#${kind}-clip)`}>
        <Paisleys color={GOLD} />
      </g>
      <ArchFinial />

      {/* Garment */}
      <g className="hero-art-float">{GARMENTS[kind](kind, theme)}</g>

      {/* Base ledge */}
      <rect x="52" y="372" width="296" height="10" rx="3" fill={`url(#${kind}-gold)`} />
      <rect x="40" y="382" width="320" height="8" rx="3" fill={GOLD_DARK} opacity="0.8" />
    </svg>
  );
}

const ARCH_OUTER = "M56 372 V176 C56 112 110 66 200 26 C290 66 344 112 344 176 V372";
const ARCH_INNER = "M72 372 V180 C72 124 120 84 200 46 C280 84 328 124 328 180 V372 Z";

function ArchFinial() {
  return (
    <g fill={GOLD}>
      <circle cx="200" cy="22" r="6" />
      <path d="M200 4 L205 16 L195 16 Z" />
      <circle cx="56" cy="180" r="4" />
      <circle cx="344" cy="180" r="4" />
    </g>
  );
}

function Mandala({ cx, cy, r, color, opacity }: { cx: number; cy: number; r: number; color: string; opacity: number }) {
  const petals = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <g opacity={opacity} fill="none" stroke={color} strokeWidth="1.2">
      <circle cx={cx} cy={cy} r={r} />
      <circle cx={cx} cy={cy} r={r * 0.82} strokeDasharray="2 6" />
      {petals.map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle} ${cx} ${cy})`}
          d={`M${cx} ${cy - r * 0.35} C${cx + r * 0.12} ${cy - r * 0.55} ${cx + r * 0.08} ${cy - r * 0.72} ${cx} ${cy - r * 0.8} C${cx - r * 0.08} ${cy - r * 0.72} ${cx - r * 0.12} ${cy - r * 0.55} ${cx} ${cy - r * 0.35} Z`}
        />
      ))}
      <circle cx={cx} cy={cy} r={r * 0.33} />
    </g>
  );
}

/** A single paisley (buta) shape, drawn around 0,0. */
const PAISLEY = "M0 -14 C10 -14 14 -4 12 4 C10 12 2 16 -4 14 C-10 12 -12 4 -8 -2 C-6 -6 -2 -6 0 -4 C2 -2 0 2 -3 1 C-6 -10 -4 -14 0 -14 Z";

function Paisleys({ color }: { color: string }) {
  const spots: [number, number, number][] = [
    [100, 140, 20],
    [300, 140, -20],
    [92, 250, 10],
    [308, 250, -10],
    [96, 340, 30],
    [304, 340, -30],
  ];
  return (
    <g fill={color} opacity="0.22">
      {spots.map(([x, y, rotate]) => (
        <path key={`${x}-${y}`} d={PAISLEY} transform={`translate(${x} ${y}) rotate(${rotate}) scale(0.9)`} />
      ))}
    </g>
  );
}

/** Repeating small gold dots along a border band. */
function ZariDots({ x1, x2, y, step = 10, r = 1.8, color = GOLD }: { x1: number; x2: number; y: number; step?: number; r?: number; color?: string }) {
  const count = Math.floor((x2 - x1) / step);
  return (
    <g fill={color}>
      {Array.from({ length: count + 1 }, (_, i) => (
        <circle key={i} cx={x1 + i * step} cy={y} r={r} />
      ))}
    </g>
  );
}

type GarmentFn = (kind: HeroArtKind, theme: HeroTheme) => React.ReactNode;

const GARMENTS: Record<HeroArtKind, GarmentFn> = {
  /** Saree draped on a dress form: pleated skirt, pallu across the shoulder, zari borders. */
  saree: (kind, theme) => (
    <g>
      {/* stand */}
      <rect x="196" y="58" width="8" height="40" rx="3" fill={GOLD_DARK} />
      <ellipse cx="200" cy="58" rx="14" ry="5" fill={GOLD} />
      {/* blouse / bodice */}
      <path d="M146 112 Q200 92 254 112 L262 168 Q246 190 244 214 L156 214 Q154 190 138 168 Z" fill={theme.accent} />
      <path d="M170 104 Q200 128 230 104" fill="none" stroke={theme.fabricShade} strokeWidth="3" />
      {/* skirt with pleats */}
      <path d="M156 214 L244 214 L292 364 L108 364 Z" fill={`url(#${kind}-fabric)`} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <path
          key={i}
          d={`M${186 + i * 5} 232 L${150 + i * 14} 364`}
          stroke={theme.fabricShade}
          strokeWidth="2.5"
          opacity="0.75"
        />
      ))}
      {/* skirt border */}
      <path d="M114 344 L286 344 L292 364 L108 364 Z" fill={`url(#${kind}-gold)`} />
      <ZariDots x1={120} x2={282} y={354} color={theme.fabricShade} />
      {/* butis on skirt */}
      {[
        [140, 300],
        [180, 290],
        [222, 296],
        [262, 304],
        [160, 330],
        [240, 330],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3" fill={GOLD} opacity="0.9" />
      ))}
      {/* pallu across the shoulder */}
      <path d="M146 112 L176 102 L276 270 L250 286 Z" fill={theme.fabricShade} />
      <path d="M146 112 L154 109 L256 282 L250 286 Z" fill={`url(#${kind}-gold)`} />
      <path d="M168 105 L176 102 L276 270 L270 274 Z" fill={`url(#${kind}-gold)`} />
      {/* pallu tail with tassels */}
      <path d="M250 286 L276 270 L300 330 L270 338 Z" fill={`url(#${kind}-fabric)`} />
      <path d="M270 338 L300 330 L302 338 L272 346 Z" fill={`url(#${kind}-gold)`} />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={276 + i * 7} y1={344 - i * 2} x2={276 + i * 7} y2={356 - i * 2} stroke={GOLD} strokeWidth="2" />
      ))}
    </g>
  ),

  /** A-line kurti on a hanger with embroidered yoke, butis and hem border. */
  kurti: (kind, theme) => (
    <g>
      <Hanger />
      <path
        d="M168 104 L140 112 L96 176 L120 196 L150 160 L144 360 L256 360 L250 160 L280 196 L304 176 L260 112 L232 104 Q200 140 168 104 Z"
        fill={`url(#${kind}-fabric)`}
      />
      {/* sleeve borders */}
      <path d="M96 176 L120 196 L126 188 L102 168 Z" fill={theme.accent} />
      <path d="M304 176 L280 196 L274 188 L298 168 Z" fill={theme.accent} />
      {/* embroidered yoke */}
      <path d="M168 104 Q200 140 232 104 L240 108 Q200 160 160 108 Z" fill={theme.accent} />
      <path d="M200 132 L200 200" stroke={theme.accent} strokeWidth="3" />
      {[146, 162, 178].map((y) => (
        <circle key={y} cx="200" cy={y + 10} r="3" fill={GOLD} />
      ))}
      {/* butis */}
      {[
        [168, 220],
        [232, 220],
        [184, 262],
        [216, 262],
        [168, 304],
        [232, 304],
        [200, 286],
      ].map(([x, y]) => (
        <path key={`${x}-${y}`} d={PAISLEY} transform={`translate(${x} ${y}) scale(0.45)`} fill={theme.accent} opacity="0.8" />
      ))}
      {/* hem border */}
      <rect x="144" y="338" width="112" height="22" fill={theme.accent} />
      <ZariDots x1={150} x2={250} y={349} step={9} />
      <path d="M144 360 L256 360" stroke={GOLD} strokeWidth="2" />
    </g>
  ),

  /** Straight suit (kameez) with a gold-bordered dupatta draped over both shoulders. */
  suit: (kind, theme) => (
    <g>
      <Hanger />
      {/* kameez */}
      <path
        d="M170 104 L144 112 L108 196 L130 206 L154 152 L156 352 L244 352 L246 152 L270 206 L292 196 L256 112 L230 104 Q200 132 170 104 Z"
        fill={`url(#${kind}-fabric)`}
      />
      <path d="M170 104 Q200 132 230 104" fill="none" stroke={theme.accent} strokeWidth="4" />
      <path d="M156 330 L244 330 L244 352 L156 352 Z" fill={`url(#${kind}-gold)`} />
      {/* small floral jaal */}
      {[
        [180, 180],
        [220, 180],
        [200, 214],
        [180, 248],
        [220, 248],
        [200, 282],
        [180, 312],
        [220, 312],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`} fill={theme.fabricShade}>
          <circle r="2.5" fill={GOLD_DARK} />
          {[0, 90, 180, 270].map((angle) => (
            <ellipse key={angle} rx="2.2" ry="5" transform={`rotate(${angle}) translate(0 -6)`} />
          ))}
        </g>
      ))}
      {/* dupatta: falls from each shoulder */}
      <path d="M144 112 L170 104 L176 250 L150 262 Z" fill={theme.accent} opacity="0.92" />
      <path d="M230 104 L256 112 L268 300 L240 304 Z" fill={theme.accent} opacity="0.92" />
      <path d="M150 262 L176 250 L178 258 L152 270 Z" fill="#fff" opacity="0.5" />
      <path d="M240 304 L268 300 L269 308 L241 312 Z" fill="#fff" opacity="0.5" />
      <ZariDots x1={150} x2={176} y={274} step={6} r={1.6} />
      <ZariDots x1={240} x2={268} y={316} step={6} r={1.6} />
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={`l${i}`} x1={152 + i * 6} y1={270} x2={152 + i * 6} y2={284} stroke={GOLD} strokeWidth="1.8" />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={`r${i}`} x1={242 + i * 6} y1={312} x2={242 + i * 6} y2={326} stroke={GOLD} strokeWidth="1.8" />
      ))}
    </g>
  ),

  /** Potli bag, jhumka earrings and a stack of bangles. */
  accessories: (kind, theme) => (
    <g>
      {/* potli bag */}
      <path d="M160 190 Q130 210 128 268 Q130 330 200 336 Q270 330 272 268 Q270 210 240 190 Z" fill={`url(#${kind}-fabric)`} />
      <path d="M160 190 Q200 176 240 190 L248 172 Q200 156 152 172 Z" fill={theme.fabricShade} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M${158 + i * 17} 172 L${162 + i * 16} 192`} stroke={GOLD} strokeWidth="1.5" opacity="0.7" />
      ))}
      <path d="M150 196 Q200 214 250 196" fill="none" stroke={GOLD} strokeWidth="4" />
      <path d="M134 290 Q200 310 266 290" fill="none" stroke={`url(#${kind}-gold)`} strokeWidth="9" />
      <ZariDots x1={146} x2={254} y={300} step={12} r={2} color={theme.fabricShade} />
      <Mandala cx={200} cy={250} r={34} color={GOLD} opacity={0.9} />
      {/* drawstrings with tassels */}
      <path d="M176 182 Q160 140 186 116" fill="none" stroke={GOLD} strokeWidth="3" />
      <path d="M224 182 Q240 140 214 116" fill="none" stroke={GOLD} strokeWidth="3" />
      <path d="M118 290 L106 320 L118 324 Z" fill={GOLD} />
      <path d="M282 290 L294 320 L282 324 Z" fill={GOLD} />
      {/* jhumkas */}
      {[96, 304].map((x) => (
        <g key={x} transform={`translate(${x} 110)`}>
          <circle r="6" cy="0" fill={GOLD} />
          <path d="M0 6 L0 16" stroke={GOLD} strokeWidth="2" />
          <path d="M-18 44 Q-18 16 0 16 Q18 16 18 44 Z" fill={`url(#${kind}-gold)`} />
          <path d="M-18 44 L18 44" stroke={theme.fabricShade} strokeWidth="3" />
          {[-14, -7, 0, 7, 14].map((dx) => (
            <circle key={dx} cx={dx} cy="52" r="3" fill={GOLD} />
          ))}
          <circle cx="0" cy="30" r="4" fill={theme.fabric} />
        </g>
      ))}
      {/* bangles */}
      {[0, 1, 2].map((i) => (
        <ellipse key={i} cx="200" cy={352 - i * 7} rx="58" ry="12" fill="none" stroke={i === 1 ? theme.fabric : GOLD} strokeWidth="5" />
      ))}
    </g>
  ),
};

function Hanger() {
  return (
    <g fill="none" stroke={GOLD} strokeWidth="4" strokeLinecap="round">
      <path d="M200 92 L200 80 Q200 66 212 66 Q222 66 222 56 Q222 46 210 46" />
      <path d="M136 112 L200 90 L264 112" />
    </g>
  );
}
