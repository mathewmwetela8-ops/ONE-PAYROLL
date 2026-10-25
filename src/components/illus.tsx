// Cartoon illustrations in the OnePayroll ad style: flat shapes, forest outlines,
// brand green, sun yellow and a white leaf.
import type { ReactNode } from "react";

const C = { g: "#2FCB74", d: "#0E3B2E", y: "#FFC72C", w: "#FFFFFF", ink: "#0B2A20", skin: "#8A5230", skin2: "#6E3F22", mint: "#DDF6E8" };

type PersonProps = {
  x: number;
  y: number;
  s: number;
  outfit: string;
  skin?: string;
  hat?: boolean;
  wrap?: string;
  earring?: boolean;
  vest?: boolean;
  className?: string;
};

/** A person drawn on a 0,0 baseline (feet at the bottom edge), about 620 units tall before scaling. */
export function Person({ x, y, s, outfit, skin = C.skin, hat, wrap, earring, vest, className }: PersonProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={className}>
        <path
          d="M-185,10 L-185,-190 Q-182,-300 -75,-305 L75,-305 Q182,-300 185,-190 L185,10 Z"
          fill={outfit}
          stroke={C.d}
          strokeWidth="8"
        />
        {vest && (
          <>
            <path d="M-150,0 L-150,-230 Q-140,-285 -70,-292 L-40,-200 L-40,0 Z" fill="#FF8A1F" stroke={C.d} strokeWidth="8" />
            <path d="M150,0 L150,-230 Q140,-285 70,-292 L40,-200 L40,0 Z" fill="#FF8A1F" stroke={C.d} strokeWidth="8" />
            <rect x="-150" y="-120" width="110" height="22" fill="#E6EEF0" />
            <rect x="40" y="-120" width="110" height="22" fill="#E6EEF0" />
          </>
        )}
        <path d="M-40,-305 Q0,-255 40,-305" fill={skin} stroke={C.d} strokeWidth="8" />
        <rect x="-34" y="-350" width="68" height="60" fill={skin} />
        <ellipse cx="-108" cy="-420" rx="20" ry="28" fill={skin} stroke={C.d} strokeWidth="8" />
        <ellipse cx="108" cy="-420" rx="20" ry="28" fill={skin} stroke={C.d} strokeWidth="8" />
        <ellipse cx="0" cy="-425" rx="108" ry="122" fill={skin} stroke={C.d} strokeWidth="8" />
        {earring && (
          <>
            <circle cx="-110" cy="-385" r="10" fill={C.y} stroke={C.d} strokeWidth="4" />
            <circle cx="110" cy="-385" r="10" fill={C.y} stroke={C.d} strokeWidth="4" />
          </>
        )}
        {wrap && (
          <>
            <path d="M-118,-445 Q-128,-600 0,-608 Q132,-602 120,-445 Q60,-520 -118,-445 Z" fill={wrap} stroke={C.d} strokeWidth="8" />
            <ellipse cx="55" cy="-600" rx="62" ry="42" fill={wrap} stroke={C.d} strokeWidth="8" transform="rotate(-18 55 -600)" />
            <circle cx="-40" cy="-540" r="10" fill={C.w} opacity=".7" />
            <circle cx="30" cy="-560" r="10" fill={C.w} opacity=".7" />
            <circle cx="75" cy="-500" r="10" fill={C.w} opacity=".7" />
          </>
        )}
        {hat && (
          <>
            <path d="M-112,-470 Q-110,-600 0,-604 Q110,-600 112,-470 Z" fill={C.y} stroke={C.d} strokeWidth="8" />
            <rect x="-150" y="-484" width="300" height="26" rx="13" fill={C.y} stroke={C.d} strokeWidth="8" />
          </>
        )}
        <circle cx="-62" cy="-385" r="16" fill="#C9583F" opacity=".35" />
        <circle cx="62" cy="-385" r="16" fill="#C9583F" opacity=".35" />
        <g className="ill-blink" style={{ transformOrigin: "0px -430px" }}>
          <ellipse cx="-40" cy="-430" rx="12" ry="15" fill={C.ink} />
          <ellipse cx="40" cy="-430" rx="12" ry="15" fill={C.ink} />
          <circle cx="-36" cy="-435" r="4" fill="#fff" />
          <circle cx="44" cy="-435" r="4" fill="#fff" />
        </g>
        <path d="M-62,-468 Q-40,-482 -18,-470 M18,-470 Q40,-482 62,-468" stroke={C.ink} strokeWidth="8" fill="none" strokeLinecap="round" />
        <path d="M-8,-410 Q0,-392 10,-405" stroke={C.skin2} strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M-46,-368 Q0,-318 46,-368 Z" fill={C.ink} stroke={C.ink} strokeWidth="6" strokeLinejoin="round" />
        <path d="M-36,-364 Q0,-356 36,-364 L30,-356 Q0,-350 -30,-356 Z" fill="#fff" />
      </g>
    </g>
  );
}

function Coin({ x, y, r = 11, className, delay = 0 }: { x: number; y: number; r?: number; className?: string; delay?: number }) {
  return (
    <g className={className} style={{ animationDelay: `${delay}s`, transformBox: "fill-box", transformOrigin: "center" }}>
      <circle cx={x} cy={y} r={r} fill={C.y} stroke={C.d} strokeWidth="2.5" />
      <text
        x={x}
        y={y + r * 0.38}
        textAnchor="middle"
        fontSize={r * 1.05}
        fontWeight="800"
        fill={C.d}
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        K
      </text>
    </g>
  );
}

function Tick({ x, y, r = 14, className, delay = 0 }: { x: number; y: number; r?: number; className?: string; delay?: number }) {
  return (
    <g className={className} style={{ animationDelay: `${delay}s`, transformBox: "fill-box", transformOrigin: "center" }}>
      <circle cx={x} cy={y} r={r} fill={C.g} stroke={C.d} strokeWidth="2.5" />
      <path
        d={`M${x - r * 0.45},${y + 1} L${x - r * 0.1},${y + r * 0.38} L${x + r * 0.5},${y - r * 0.35}`}
        stroke="#fff"
        strokeWidth={r * 0.26}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function Leaf({ x, y, s = 1, rot = 0, className }: { x: number; y: number; s?: number; rot?: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <g className={className}>
        <path d="M0,20 C-12,19 -20,11 -21,-1 C-8,-2 -1,6 0,20 Z" fill={C.w} stroke={C.d} strokeWidth="2.5" strokeLinejoin="round" />
      </g>
    </g>
  );
}

function Phone({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w * 0.16} fill={C.ink} />
      <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} rx={w * 0.12} fill="#fff" />
      {children}
    </g>
  );
}

function Wallet({
  x,
  y,
  label,
  bg,
  fg,
  className,
  delay = 0,
}: {
  x: number;
  y: number;
  label: string;
  bg: string;
  fg: string;
  className?: string;
  delay?: number;
}) {
  return (
    <g className={className} style={{ animationDelay: `${delay}s`, transformBox: "fill-box", transformOrigin: "center" }}>
      <rect x={x - 30} y={y - 13} width="60" height="26" rx="13" fill={bg} stroke={C.d} strokeWidth="2.5" />
      <text x={x} y={y + 4.5} textAnchor="middle" fontSize="12" fontWeight="800" fill={fg} fontFamily="Plus Jakarta Sans, sans-serif">
        {label}
      </text>
    </g>
  );
}

/** Home: the owner pays everyone from their phone. */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 340 220"
      className={className}
      role="img"
      aria-label="A business owner paying workers to mobile money wallets from her phone"
    >
      <circle cx="120" cy="125" r="92" fill="#fff" opacity=".22" />
      <circle cx="120" cy="125" r="64" fill="#fff" opacity=".18" />
      <Leaf x={36} y={48} s={1.1} rot={-20} className="ill-sway" />
      <Leaf x={300} y={190} s={0.9} rot={30} className="ill-sway ill-d2" />
      <Person x={112} y={222} s={0.3} outfit={C.d} wrap={C.y} earring />
      <Phone x={160} y={148} w={44} h={78}>
        <rect x="-18" y="-33" width="36" height="12" rx="4" fill={C.g} />
        <text x="0" y="-24" textAnchor="middle" fontSize="7" fontWeight="800" fill={C.d} fontFamily="Plus Jakarta Sans, sans-serif">
          PAY ALL
        </text>
        <rect x="-16" y="-14" width="32" height="5" rx="2.5" fill={C.mint} />
        <rect x="-16" y="-5" width="24" height="5" rx="2.5" fill={C.mint} />
        <rect x="-16" y="4" width="28" height="5" rx="2.5" fill={C.mint} />
        <Tick x={0} y={24} r={9} className="ill-pop" />
      </Phone>
      <path d="M188,120 C220,80 250,70 282,62" stroke={C.d} strokeWidth="2" strokeDasharray="4 6" fill="none" opacity=".45" />
      <Coin x={205} y={104} r={9} className="ill-fly" delay={0} />
      <Coin x={232} y={86} r={8} className="ill-fly" delay={0.6} />
      <Coin x={258} y={72} r={7} className="ill-fly" delay={1.2} />
      <Wallet x={292} y={44} label="Airtel" bg="#E4002B" fg="#fff" className="ill-bob" />
      <Wallet x={300} y={80} label="MTN" bg={C.y} fg={C.d} className="ill-bob" delay={0.4} />
      <Wallet x={290} y={116} label="Zamtel" bg="#00A651" fg="#fff" className="ill-bob" delay={0.8} />
      <Wallet x={298} y={152} label="Bank" bg={C.w} fg={C.d} className="ill-bob" delay={1.2} />
    </svg>
  );
}

/** Register: a casual worker with a crate, and a ticked clipboard. */
export function RegisterIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 150" className={className} role="img" aria-label="A casual worker carrying a crate next to a ticked register">
      <circle cx="80" cy="90" r="60" fill={C.mint} />
      <Person x={78} y={152} s={0.2} outfit={C.g} hat vest skin="#6E3F22" />
      <g className="ill-bob">
        <rect x="56" y="104" width="46" height="30" rx="3" fill="#C98A4B" stroke={C.d} strokeWidth="2.5" />
        <path d="M56,114 H102 M56,124 H102" stroke={C.d} strokeWidth="2" />
        <circle cx="66" cy="102" r="6" fill="#E4572E" stroke={C.d} strokeWidth="2" />
        <circle cx="79" cy="101" r="6" fill="#E4572E" stroke={C.d} strokeWidth="2" />
        <circle cx="92" cy="102" r="6" fill={C.g} stroke={C.d} strokeWidth="2" />
      </g>
      <g transform="translate(140 40)">
        <rect x="0" y="0" width="48" height="64" rx="6" fill="#fff" stroke={C.d} strokeWidth="2.5" />
        <rect x="14" y="-5" width="20" height="9" rx="3" fill={C.y} stroke={C.d} strokeWidth="2" />
        {[16, 30, 44].map((y, i) => (
          <g key={y}>
            <Tick x={12} y={y} r={5} className={i === 2 ? "ill-pop" : undefined} />
            <rect x="21" y={y - 2.5} width="20" height="5" rx="2.5" fill={C.mint} />
          </g>
        ))}
      </g>
      <Leaf x={182} y={128} s={0.8} rot={20} className="ill-sway" />
    </svg>
  );
}

/** Workers: three cartoon team members. */
export function TeamIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 130" className={className} role="img" aria-label="Three workers standing together">
      <ellipse cx="100" cy="122" rx="90" ry="10" fill={C.mint} />
      <Person x={52} y={128} s={0.17} outfit={C.y} skin="#6E3F22" hat />
      <Person x={148} y={128} s={0.17} outfit={C.d} skin="#9A6038" wrap={C.g} earring />
      <Person x={100} y={128} s={0.2} outfit={C.g} />
      <Leaf x={20} y={30} s={0.8} rot={-25} className="ill-sway" />
    </svg>
  );
}

/** Pay runs: a phone sending pay to each kind of wallet. */
export function PayIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} role="img" aria-label="A phone sending pay to mobile money and bank">
      <circle cx="62" cy="76" r="54" fill={C.mint} />
      <Phone x={62} y={74} w={56} h={98}>
        <text x="0" y="-26" textAnchor="middle" fontSize="8" fontWeight="700" fill="#3D5F55" fontFamily="Plus Jakarta Sans, sans-serif">
          Take-home
        </text>
        <text x="0" y="-12" textAnchor="middle" fontSize="12" fontWeight="800" fill={C.d} fontFamily="Plus Jakarta Sans, sans-serif">
          K18,747
        </text>
        <rect x="-20" y="2" width="40" height="14" rx="7" fill={C.g} stroke={C.d} strokeWidth="1.5" />
        <text x="0" y="12" textAnchor="middle" fontSize="7.5" fontWeight="800" fill={C.d} fontFamily="Plus Jakarta Sans, sans-serif">
          Approve
        </text>
        <Tick x={0} y={32} r={8} className="ill-pop" />
      </Phone>
      <Coin x={110} y={50} r={8} className="ill-fly" />
      <Coin x={118} y={78} r={7} className="ill-fly" delay={0.7} />
      <Wallet x={162} y={30} label="Airtel" bg="#E4002B" fg="#fff" className="ill-bob" />
      <Wallet x={166} y={62} label="MTN" bg={C.y} fg={C.d} className="ill-bob" delay={0.4} />
      <Wallet x={162} y={94} label="Zamtel" bg="#00A651" fg="#fff" className="ill-bob" delay={0.8} />
      <Wallet x={166} y={126} label="Bank" bg={C.w} fg={C.d} className="ill-bob" delay={1.2} />
    </svg>
  );
}

/** Reports: a printed report with a chart, an envelope and chat bubbles flying out to workers. */
export function ReportsIllustration({ className }: { className?: string }) {
  const font = "Plus Jakarta Sans, sans-serif";
  return (
    <svg viewBox="0 0 220 140" className={className} role="img" aria-label="A report going out by email, WhatsApp and SMS">
      <circle cx="70" cy="76" r="58" fill={C.mint} />
      <g className="ill-bob">
        <g transform="rotate(-4 70 74)">
          <rect x="30" y="18" width="80" height="104" rx="8" fill="#fff" stroke={C.d} strokeWidth="2.5" />
          <rect x="30" y="18" width="80" height="20" rx="8" fill={C.d} />
          <rect x="30" y="30" width="80" height="8" fill={C.d} />
          <rect x="30" y="38" width="80" height="3" fill={C.y} />
          <text x="40" y="32" fontSize="8" fontWeight="800" fill={C.g} fontFamily={font}>
            REPORT
          </text>
          <rect x="42" y="78" width="10" height="26" rx="2" fill={C.g} stroke={C.d} strokeWidth="1.8" />
          <rect x="58" y="64" width="10" height="40" rx="2" fill={C.y} stroke={C.d} strokeWidth="1.8" />
          <rect x="74" y="86" width="10" height="18" rx="2" fill={C.g} stroke={C.d} strokeWidth="1.8" />
          <rect x="90" y="56" width="10" height="48" rx="2" fill={C.g} stroke={C.d} strokeWidth="1.8" />
          <path d="M40,50 H96 M40,57 H78" stroke="#CFEADB" strokeWidth="3" strokeLinecap="round" />
          <path d="M40,110 H100" stroke={C.d} strokeWidth="2" />
        </g>
      </g>
      <path d="M116,70 C140,50 160,44 186,40" stroke={C.d} strokeWidth="2" strokeDasharray="4 6" fill="none" opacity=".45" />
      <g className="ill-bob" style={{ animationDelay: "0.3s" }}>
        <rect x="160" y="14" width="46" height="30" rx="5" fill="#fff" stroke={C.d} strokeWidth="2.5" />
        <path d="M160,17 L183,33 L206,17" fill="none" stroke={C.d} strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <g className="ill-bob" style={{ animationDelay: "0.8s" }}>
        <path
          d="M150,64 h48 a8,8 0 0 1 8,8 v14 a8,8 0 0 1 -8,8 h-30 l-10,9 v-9 h-8 a8,8 0 0 1 -8,-8 v-14 a8,8 0 0 1 8,-8 z"
          fill="#25D366"
          stroke={C.d}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <text x="174" y="83" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily={font}>
          Payslip
        </text>
      </g>
      <g className="ill-bob" style={{ animationDelay: "1.3s" }}>
        <path
          d="M150,108 h40 a7,7 0 0 1 7,7 v10 a7,7 0 0 1 -7,7 h-26 l-9,8 v-8 h-5 a7,7 0 0 1 -7,-7 v-10 a7,7 0 0 1 7,-7 z"
          fill={C.y}
          stroke={C.d}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <text x="170" y="124" textAnchor="middle" fontSize="8.5" fontWeight="800" fill={C.d} fontFamily={font}>
          SMS
        </text>
      </g>
      <Tick x={112} y={112} r={10} className="ill-pop" />
    </svg>
  );
}

/** Returns: the 10th on the calendar, and three ticked returns. */
export function ReturnsIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} role="img" aria-label="A calendar showing the 10th and three completed returns">
      <circle cx="70" cy="76" r="56" fill={C.mint} />
      <g className="ill-bob">
        <g transform="translate(30 30)">
          <rect x="0" y="0" width="76" height="80" rx="10" fill="#fff" stroke={C.d} strokeWidth="2.5" />
          <path d="M0,10 Q0,0 10,0 H66 Q76,0 76,10 V24 H0 Z" fill={C.g} stroke={C.d} strokeWidth="2.5" />
          <rect x="16" y="-7" width="7" height="16" rx="3" fill={C.d} />
          <rect x="53" y="-7" width="7" height="16" rx="3" fill={C.d} />
          <text x="38" y="66" textAnchor="middle" fontSize="38" fontWeight="800" fill={C.d} fontFamily="Plus Jakarta Sans, sans-serif">
            10
          </text>
        </g>
      </g>
      {[
        ["ZRA", 28],
        ["NAPSA", 64],
        ["NHIMA", 100],
      ].map(([label, y], i) => (
        <g key={label} transform={`translate(120 ${y})`}>
          <rect x="0" y="-13" width="70" height="28" rx="8" fill="#fff" stroke={C.d} strokeWidth="2.5" />
          <text x="10" y="5" fontSize="10" fontWeight="800" fill={C.d} fontFamily="Plus Jakarta Sans, sans-serif">
            {label}
          </text>
          <Tick x={56} y={1} r={8} className="ill-pop" delay={i * 0.4} />
        </g>
      ))}
      <Leaf x={14} y={128} s={0.8} rot={-20} className="ill-sway" />
    </svg>
  );
}

/** Shown after a payroll is approved. */
export function CelebrateIllustration({ className }: { className?: string }) {
  const bits = [
    [20, 30, C.y, 0],
    [180, 24, C.g, 0.3],
    [40, 110, C.g, 0.6],
    [170, 100, C.y, 0.9],
    [100, 12, "#E4002B", 0.4],
    [140, 60, C.d, 1.1],
  ] as const;
  return (
    <svg viewBox="0 0 200 130" className={className} role="img" aria-label="Payroll approved">
      {bits.map(([x, y, c, d], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width="8"
          height="12"
          rx="2"
          fill={c}
          className="ill-confetti"
          style={{ animationDelay: `${d}s`, transformBox: "fill-box", transformOrigin: "center" }}
        />
      ))}
      <circle cx="100" cy="66" r="44" fill={C.mint} />
      <Tick x={100} y={66} r={30} className="ill-pop" />
      <Coin x={52} y={78} r={12} className="ill-bob" />
      <Coin x={150} y={52} r={10} className="ill-bob" delay={0.5} />
    </svg>
  );
}

/** The OnePayroll P mark from the logo, for headers and badges. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <g transform="translate(5 -2)">
        <path
          d="M62,180 V60 H112 A42,42 0 0 1 112,144 H76"
          fill="none"
          stroke={C.d}
          strokeWidth="30"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="112" cy="102" r="14" fill={C.y} />
        <path d="M66,50 C42,52 26,36 24,12 C50,10 64,26 66,50 Z" fill="#fff" stroke={C.d} strokeWidth="5" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
