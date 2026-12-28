import type { ReactElement } from "react";
import type { GroupId } from "@/content/academy/courses";

/**
 * One small drawing per course, shown on the course cards opposite the Arabic word. They are drawn in one style so they sit together:
 * a gold line, a soft white tint inside the shapes, cream for the small details and a little solid gold. They take their colour from
 * the text colour (the card sets it to gold) and carry no words, so they read the same on every group's colour and in any language.
 * Decorative: the card beside it carries the real name, so the drawing is hidden from assistive technology.
 * A course added from the dashboard has no drawing of its own, so it gets one for its group.
 */

const LINE = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const SOFT = { ...LINE, fill: "#fff", fillOpacity: 0.13 } as const;
const CREAM = { fill: "none", stroke: "#fff", strokeOpacity: 0.82, strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const GOLD = { fill: "currentColor", stroke: "none" } as const;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** An open book seen from the front; `top` is where the spine starts. */
function OpenBook({ top = 38, lines = true }: { top?: number; lines?: boolean }) {
  const t = top;
  return (
    <g>
      <path d={`M60 ${t} Q42 ${t - 7} 20 ${t - 2} V${t + 38} Q42 ${t + 33} 60 ${t + 40} Z`} {...SOFT} />
      <path d={`M60 ${t} Q78 ${t - 7} 100 ${t - 2} V${t + 38} Q78 ${t + 33} 60 ${t + 40} Z`} {...SOFT} />
      {lines && [9, 16, 23, 30].map((d) => (
        <g key={d}>
          <path d={`M27 ${t + d} Q41 ${t + d - 3} 54 ${t + d + 1}`} {...CREAM} strokeOpacity={0.55} />
          <path d={`M66 ${t + d + 1} Q79 ${t + d - 3} 93 ${t + d}`} {...CREAM} strokeOpacity={0.55} />
        </g>
      ))}
    </g>
  );
}

/** The first three letters of the Qaida as blocks: alif, ba and ta. Arabic is read from the right, so alif sits on the right and the row runs to the left. */
function QaidaArt() {
  const bowl = (cx: number) => `M${cx - 12} 66 H${cx + 4} Q${cx + 11} 66 ${cx + 11} 57`;
  const alif = (cx: number) => `M${cx} 48 V74`;
  const glyph = { fill: "none", stroke: "#fff", strokeOpacity: 0.95, strokeWidth: 3.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const block = (cx: number, rot: number, lift: number, shape: string, dots: [number, number][]) => (
    <g key={cx} transform={`translate(0 ${lift}) rotate(${rot} ${cx} 61)`}>
      <rect x={cx - 15} y={42} width={30} height={38} rx={7} {...SOFT} />
      <path d={shape} {...glyph} />
      {dots.map(([dx, dy]) => <circle key={`${dx}${dy}`} cx={cx + dx} cy={dy} r={2.4} {...GOLD} />)}
    </g>
  );
  return (
    <g>
      {block(26, -6, 4, bowl(26), [[-1, 52], [6, 52]])}
      {block(60, 0, -4, bowl(60), [[-1, 74]])}
      {block(94, 6, 4, alif(94), [])}
    </g>
  );
}

/** The Quran open, with a ribbon marking the place. */
function NazraArt() {
  return (
    <g>
      <OpenBook top={42} />
      <path d="M56.5 80 V97 L60 93.2 L63.5 97 V80" {...GOLD} />
    </g>
  );
}

/** A recitation as a sound wave, with a stretch mark above it and a line of text whose middle word is picked out. */
function TajweedArt() {
  const heights = [12, 24, 38, 22, 50, 28, 42, 18, 10];
  return (
    <g>
      {heights.map((h, i) => (
        <rect key={i} x={13.5 + i * 11} y={54 - h / 2} width={5} height={h} rx={2.5} fill={i % 2 === 0 ? "currentColor" : "#fff"} fillOpacity={i % 2 === 0 ? 1 : 0.8} />
      ))}
      <path d="M46 16 q3.5 -6 7 0 t7 0 t7 0 t7 0" {...LINE} />
      <rect x="14" y="86" width="26" height="9" rx="4.5" fill="#fff" fillOpacity="0.32" />
      <rect x="44" y="86" width="38" height="9" rx="4.5" {...GOLD} />
      <rect x="86" y="86" width="20" height="9" rx="4.5" fill="#fff" fillOpacity="0.32" />
      <rect x="14" y="100" width="44" height="6" rx="3" fill="#fff" fillOpacity="0.2" />
      <rect x="62" y="100" width="44" height="6" rx="3" fill="#fff" fillOpacity="0.2" />
    </g>
  );
}

/** Thirty dots for the thirty parts of the Quran, the first twenty filled, around a closed book with a ribbon. */
function HifzArt() {
  return (
    <g>
      {Array.from({ length: 30 }, (_, i) => {
        const a = ((-90 + i * 12) * Math.PI) / 180;
        return <circle key={i} cx={r2(60 + 46 * Math.cos(a))} cy={r2(60 + 46 * Math.sin(a))} r={2.7} fill={i < 20 ? "currentColor" : "#fff"} fillOpacity={i < 20 ? 1 : 0.3} />;
      })}
      <rect x="45" y="39" width="30" height="40" rx="4.5" {...SOFT} />
      <path d="M51 39 V79" {...CREAM} strokeOpacity={0.55} />
      <circle cx="63.5" cy="53" r="5" {...CREAM} />
      <path d="M67 79 V90 L70.5 86.5 L74 90 V79" {...GOLD} />
    </g>
  );
}

/**
 * One hand, palm up, drawn as a single outline: the wrist is at the origin and the fingers point up, the thumb on the right.
 * The four fingers are slim, of different lengths (little finger shortest, middle finger longest) and parted by a small notch; the thumb leans away from the palm.
 */
const HAND = (() => {
  const tops = [-38, -46, -50, -46];
  const w = 5.4;
  const gap = 1.2;
  const r = w / 2;
  let x = -12.6;
  let d = "M-10 0 C-13 -8 -13.2 -18 -12.6 -29 ";
  tops.forEach((t, i) => {
    if (i > 0) d += `L${r2(x)} -31 `;
    d += `L${r2(x)} ${r2(t + r)} A${r} ${r} 0 0 1 ${r2(x + w)} ${r2(t + r)} L${r2(x + w)} -31 `;
    x += w + gap;
  });
  d += "L12.6 -27 C14.5 -30 17.5 -36 19.6 -41.8 A3 3 0 0 1 25.4 -40.2 C26.5 -33 21 -20 14.5 -9 C13.2 -5 11.8 -2 10 0 Z";
  return d;
})();

/** Two open hands held up together, as when making a supplication, with a few small lights rising above them. */
function DuaArt() {
  return (
    <g>
      <circle cx="60" cy="19" r="2.8" {...GOLD} />
      <circle cx="47" cy="27" r="1.9" fill="#fff" fillOpacity="0.8" />
      <circle cx="73" cy="27" r="1.9" fill="#fff" fillOpacity="0.8" />
      <path d="M40 40 Q60 12 80 40" {...CREAM} strokeOpacity={0.3} strokeDasharray="1 5" />
      <g transform="translate(47 107) rotate(-10) scale(-1.3 1.3)">
        <path d={HAND} {...SOFT} strokeWidth={1.7} />
      </g>
      <g transform="translate(73 107) rotate(10) scale(1.3 1.3)">
        <path d={HAND} {...SOFT} strokeWidth={1.7} />
      </g>
    </g>
  );
}

/** A page of sayings with a wax seal, and a quill laid across it. */
function HadithArt() {
  return (
    <g>
      <path d="M26 18 H70 L86 34 V100 H26 Z" {...SOFT} />
      <path d="M70 18 V34 H86" {...LINE} />
      <path d="M34 46 H62" {...CREAM} strokeWidth={2.6} strokeOpacity={0.95} />
      <path d="M34 56 H70 M34 64 H78 M34 72 H58" {...CREAM} strokeOpacity={0.55} />
      <circle cx="40" cy="88" r="6.5" {...GOLD} />
      <circle cx="40" cy="88" r="3.2" fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth="1.4" />
      <path d="M104 40 C109 54 98 74 76 86 C75 70 86 52 104 40 Z" {...SOFT} />
      <path d="M104 40 L70 98" {...LINE} strokeWidth={2} />
    </g>
  );
}

/** An open book under a magnifying glass. */
function TafsirArt() {
  return (
    <g>
      <OpenBook top={52} />
      <circle cx="80" cy="40" r="18" fill="#fff" fillOpacity="0.17" stroke="currentColor" strokeWidth="3.2" />
      <path d="M72 34 Q75 29 81 28" {...CREAM} strokeOpacity={0.9} />
      <path d="M93 53 L106 68" {...LINE} strokeWidth={5.5} />
    </g>
  );
}

/** An Arabic word turning into its meaning: a block with alif and lam, an arrow, and a block of ordinary lines. */
function ArabicQuranArt() {
  const glyph = { fill: "none", stroke: "#fff", strokeOpacity: 0.95, strokeWidth: 3.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <g>
      <rect x="10" y="40" width="40" height="50" rx="8" {...SOFT} />
      <path d="M37 52 V78" {...glyph} />
      <path d="M27 50 V74 Q27 80 21 80" {...glyph} />
      <path d="M18 86 H42" {...LINE} strokeWidth={2} strokeOpacity={0.9} />
      <path d="M54 65 H68 M63 59.5 L68.5 65 L63 70.5" {...LINE} />
      <rect x="70" y="40" width="40" height="50" rx="8" {...SOFT} />
      <path d="M78 56 H102 M78 66 H102 M78 76 H92" {...CREAM} strokeWidth={2.4} />
      <circle cx="96" cy="76" r="2.4" {...GOLD} />
    </g>
  );
}

/** A reed pen with the line it has just written. */
function ArabicLanguageArt() {
  return (
    <g>
      <path d="M32 84 C38 98 52 104 64 96 S92 88 106 98" {...CREAM} strokeWidth={2.8} strokeOpacity={0.95} />
      <circle cx="106" cy="98" r="2.6" {...GOLD} />
      <path d="M32 84 L48.9 75.5 L100.2 24.2 L91.8 15.8 L40.5 67.1 Z" {...SOFT} />
      <path d="M32 84 L44.7 71.3" {...CREAM} />
      <path d="M85 22 L94 31" {...LINE} strokeWidth={2} />
    </g>
  );
}

/** A date palm over the dunes: the Prophet's city and the road he travelled. */
function SeerahArt() {
  const frond = (d: string, key: string) => <path key={key} d={d} {...LINE} strokeWidth={2.6} />;
  const mirror = (d: string) => d.replace(/(-?\d+(\.\d+)?) (-?\d+(\.\d+)?)/g, (_m, x, _a, y) => `${r2(120 - Number(x))} ${y}`);
  const fronds = ["M60 54 C48 40 32 42 24 56", "M60 54 C50 34 34 28 22 36", "M60 54 C60 40 56 28 48 20"];
  return (
    <g>
      <path d="M58 103 C56 88 62 74 60 56" {...LINE} strokeWidth={3.4} />
      {fronds.map((d, i) => frond(d, `l${i}`))}
      {fronds.map((d, i) => frond(mirror(d), `r${i}`))}
      <circle cx="54" cy="60" r="2.5" {...GOLD} />
      <circle cx="66" cy="60" r="2.5" {...GOLD} />
      <path d="M14 104 Q37 94 60 103 T106 101" {...CREAM} strokeWidth={2.2} />
    </g>
  );
}

/** A prayer rug, and the five prayers as five points on the sun's path above it. */
function SalahArt() {
  const pts = [180, 135, 90, 45, 0].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [r2(60 + 40 * Math.cos(a)), r2(60 - 40 * Math.sin(a))] as const;
  });
  return (
    <g>
      <path d="M20 60 A40 40 0 0 1 100 60" {...CREAM} strokeOpacity={0.4} strokeDasharray="1 5" />
      {pts.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={4.4} {...GOLD} />)}
      <path d="M42 63 v5 M48 63 v5 M54 63 v5 M60 63 v5 M66 63 v5 M72 63 v5 M78 63 v5" {...CREAM} strokeOpacity={0.55} />
      <path d="M38 68 H82 L94 104 H26 Z" {...SOFT} />
      <path d="M43 74 H77 L86 98 H34 Z" {...CREAM} strokeOpacity={0.5} />
      <path d="M60 78 L68 87 L60 96 L52 87 Z" {...LINE} strokeWidth={2} />
      <path d="M30 104 v4 M38 104 v4 M46 104 v4 M54 104 v4 M62 104 v4 M70 104 v4 M78 104 v4 M86 104 v4 M90 104 v4" {...CREAM} strokeOpacity={0.55} />
    </g>
  );
}

/** A drop of water over ripples. */
function TaharahArt() {
  const drop = (x: number, y: number, s: number, key: string) => (
    <path key={key} transform={`translate(${x} ${y}) scale(${s})`} d="M0 -10 C0 -10 -7 -1 -7 4 A7 7 0 0 0 7 4 C7 -1 0 -10 0 -10 Z" {...LINE} strokeWidth={2.4 / s} fill="#fff" fillOpacity={0.15} />
  );
  return (
    <g>
      <path d="M60 14 C60 14 36 44 36 60 A24 24 0 0 0 84 60 C84 44 60 14 60 14 Z" {...SOFT} strokeWidth={2.8} />
      <path d="M48 62 A12 12 0 0 0 57 75" {...CREAM} strokeOpacity={0.9} strokeWidth={2.4} />
      {drop(20, 50, 1.1, "a")}
      {drop(101, 38, 0.9, "b")}
      <ellipse cx="60" cy="98" rx="36" ry="7" {...CREAM} strokeOpacity={0.55} />
      <ellipse cx="60" cy="98" rx="20" ry="3.6" {...CREAM} strokeOpacity={0.9} />
    </g>
  );
}

/** A heart with a light in it. */
function BeliefsArt() {
  return (
    <g>
      <path d="M60 28 V16 M44 31 L38 22 M76 31 L82 22" {...LINE} />
      <path d="M60 100 C22 76 20 46 38 38 C49 33 58 39 60 48 C62 39 71 33 82 38 C100 46 98 76 60 100 Z" {...SOFT} />
      <path d="M60 82 C51 73 53 64 60 55 C67 64 69 73 60 82 Z" {...GOLD} />
    </g>
  );
}

/** A mosque with its dome and two minarets. The hall has five openings, the door and four windows, one for each pillar of Islam. */
function EssentialsArt() {
  const minaret = (cx: number) => (
    <g key={cx}>
      <path d={`M${cx} 27 V35`} {...LINE} strokeWidth={2} />
      <path d={`M${cx - 6} 46 C${cx - 6} 40 ${cx - 2} 36 ${cx} 35 C${cx + 2} 36 ${cx + 6} 40 ${cx + 6} 46 Z`} {...SOFT} />
      <path d={`M${cx - 4.5} 46 H${cx + 4.5} V101 H${cx - 4.5} Z`} {...SOFT} />
      <path d={`M${cx - 8} 56 H${cx + 8}`} {...LINE} strokeWidth={2.6} />
    </g>
  );
  const slit = (x: number) => <rect key={x} x={x} y={78} width={5} height={13} rx={2.5} {...CREAM} strokeOpacity={0.7} />;
  return (
    <g>
      {minaret(19.5)}
      {minaret(100.5)}
      <path d="M60 18 V30" {...LINE} />
      <circle cx="60" cy="15.5" r="2.4" {...GOLD} />
      <path d="M33 68 C33 44 48 31 60 30 C72 31 87 44 87 68 Z" {...SOFT} />
      <rect x="30" y="68" width="60" height="33" {...SOFT} />
      {[34, 42, 73, 81].map(slit)}
      <path d="M52 101 V86 Q52 76 60 71 Q68 76 68 86 V101" {...CREAM} strokeOpacity={0.95} strokeWidth={2.2} />
      <rect x="10" y="101" width="100" height="5.5" rx="2" {...SOFT} />
    </g>
  );
}

/** A seedling coming up out of the soil. */
function NewMuslimArt() {
  return (
    <g>
      <circle cx="60" cy="52" r="30" fill="#fff" fillOpacity="0.08" />
      <path d="M60 100 V58" {...LINE} strokeWidth={3} />
      <path d="M60 76 C44 78 32 68 30 52 C46 52 58 62 60 76 Z" {...SOFT} />
      <path d="M60 62 C62 44 76 34 92 34 C92 50 80 62 60 62 Z" {...SOFT} />
      <path d="M32 101 Q60 86 88 101 Z" {...SOFT} />
      <circle cx="96" cy="20" r="2.4" {...GOLD} />
      <circle cx="26" cy="30" r="1.8" fill="#fff" fillOpacity="0.8" />
    </g>
  );
}

/** Two speech bubbles: a kind word, and a smile back. */
function MannersArt() {
  return (
    <g>
      <path d="M24 18 H52 A14 14 0 0 1 66 32 V38 A14 14 0 0 1 52 52 H36 L26 64 L26 52 H24 A14 14 0 0 1 10 38 V32 A14 14 0 0 1 24 18 Z" {...SOFT} />
      <path d="M38 40 C30 34 30 28 34 26 C36 25 38 26 38 29 C38 26 40 25 42 26 C46 28 46 34 38 40 Z" {...GOLD} />
      <path d="M68 52 H96 A14 14 0 0 1 110 66 V72 A14 14 0 0 1 96 86 H94 V98 L82 86 H68 A14 14 0 0 1 54 72 V66 A14 14 0 0 1 68 52 Z" {...SOFT} />
      <circle cx="72" cy="66" r="2.2" fill="#fff" fillOpacity="0.95" />
      <circle cx="92" cy="66" r="2.2" fill="#fff" fillOpacity="0.95" />
      <path d="M71 74 Q82 84 93 74" {...CREAM} strokeWidth={2.4} strokeOpacity={0.95} />
    </g>
  );
}

/** A tulip growing out of an open book. */
function WomenArt() {
  return (
    <g>
      <path d="M60 58 V36" {...LINE} strokeWidth={2.8} />
      <path d="M60 50 C50 50 44 44 44 36 C52 36 58 42 60 50 Z" {...SOFT} />
      <path d="M60 44 C68 44 74 38 74 30 C66 30 61 36 60 44 Z" {...SOFT} />
      <path d="M60 36 C47 34 45 20 49 12 C53 18 57 20 60 26 C63 20 67 18 71 12 C75 20 73 34 60 36 Z" {...SOFT} fill="currentColor" fillOpacity={0.28} />
      <OpenBook top={60} lines={false} />
      <path d="M27 69 Q41 66 54 70 M27 77 Q41 74 54 78 M66 70 Q79 66 93 69 M66 78 Q79 74 93 77" {...CREAM} strokeOpacity={0.55} />
    </g>
  );
}

/** The Kaaba as a dark cube with its gold band, and a path of people walking round it. */
function UmrahArt() {
  const dark = (o: number) => ({ fill: "#000", fillOpacity: o, stroke: "currentColor", strokeWidth: 2.2, strokeLinejoin: "round" } as const);
  return (
    <g>
      <path d="M22 46 L58 34 L98 44 L62 56 Z" {...dark(0.32)} />
      <path d="M22 46 L62 56 V102 L22 92 Z" {...dark(0.55)} />
      <path d="M62 56 L98 44 V90 L62 102 Z" {...dark(0.42)} />
      <path d="M22 56 L62 66 V74 L22 64 Z" {...GOLD} fillOpacity={0.9} />
      <path d="M62 66 L98 54 V62 L62 74 Z" {...GOLD} fillOpacity={0.75} />
      <path d="M8 96 A52 15 0 0 0 112 96" {...CREAM} strokeOpacity={0.55} strokeDasharray="1 5" />
      {[[22, 107], [60, 111], [98, 107]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={2.5} fill="#fff" fillOpacity="0.9" />)}
    </g>
  );
}

const ART: Record<string, () => ReactElement> = {
  "noorani-qaida": QaidaArt,
  "quran-reading": NazraArt,
  tajweed: TajweedArt,
  "quran-hifz": HifzArt,
  "daily-duas": DuaArt,
  "forty-hadith": HadithArt,
  tafsir: TafsirArt,
  "arabic-for-the-quran": ArabicQuranArt,
  "arabic-language": ArabicLanguageArt,
  seerah: SeerahArt,
  salah: SalahArt,
  taharah: TaharahArt,
  "islamic-beliefs": BeliefsArt,
  "essentials-of-islam": EssentialsArt,
  "islam-for-new-muslims": NewMuslimArt,
  "everyday-manners": MannersArt,
  "islamic-studies-for-women": WomenArt,
  "umrah-rulings": UmrahArt,
};

/** What a course without a drawing of its own gets: one that suits its group. */
const FALLBACK: Record<GroupId, () => ReactElement> = {
  reading: NazraArt,
  memorizing: HifzArt,
  understanding: TafsirArt,
  faith: BeliefsArt,
};

/** The drawing for a course. Give it the text colour you want the line in; size it with `className`. */
export function CourseArt({ slug, group, className }: { slug: string; group: GroupId; className?: string }) {
  const Art = ART[slug] ?? FALLBACK[group] ?? NazraArt;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 120 120" className={className}>
      <circle cx="60" cy="60" r="54" fill="#fff" fillOpacity="0.07" />
      <ellipse cx="60" cy="110" rx="30" ry="3.2" fill="#000" fillOpacity="0.2" />
      <Art />
    </svg>
  );
}

/** The slugs that have a drawing of their own, for the test that checks every course has one. */
export const COURSE_ART_SLUGS = Object.keys(ART);
