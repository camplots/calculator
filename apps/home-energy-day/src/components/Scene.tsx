import { Step, kw } from '../lib/sim';

export type Part = 'solar' | 'home' | 'battery' | 'grid';

type Props = { step: Step; cap: number; existingPv: number; newPv: number; selected: Part; onSelect: (p: Part) => void };

function skyColors(h: number): [string, string, number] {
  if (h < 5 || h >= 19.5) return ['#0f1638', '#2a2f5c', 1];
  if (h < 6.5) return ['#4b4f8f', '#f6b38a', 0.4];
  if (h < 17) return ['#4fa3e3', '#bfe6f7', 0];
  if (h < 19.5) return ['#4b3f86', '#f39a6b', 0.45];
  return ['#0f1638', '#2a2f5c', 1];
}

function Flow({ d, power, color }: { d: string; power: number; color: string }) {
  const on = power > 0.05;
  return (
    <g pointerEvents="none">
      <path d={d} stroke="white" strokeOpacity={on ? 0.5 : 0.12} strokeWidth={8} fill="none" strokeLinecap="round" />
      {on && <path d={d} className="flow-line" stroke={color} strokeWidth={Math.min(7, 2.5 + power)} fill="none" strokeLinecap="round" />}
    </g>
  );
}

function Pill({ x, y, label, value }: { x: number; y: number; label: string; value: string }) {
  return (
    <g pointerEvents="none" textAnchor="middle">
      <rect x={x - 46} y={y - 15} width={92} height={32} rx={16} fill="white" stroke="#1d2140" strokeWidth={1} opacity={0.96} />
      <text x={x} y={y - 2} fontSize={9} fill="#6b6f86">{label}</text>
      <text x={x} y={y + 11} fontSize={12} fontWeight={700} fill="#1d2140">{value}</text>
    </g>
  );
}

const BASE = 'https://images.fillout.com/orgid-895914/flowpublicid-hqmfh7ywn6/widgetid-default/gJ9uEWeZez5R1DnhYAXwsQ/pasted-image-1792224336531-z9dt6a0h.jpeg';

type IProps = {
  step: Step; cap: number; selected: Part; onSelect: (p: Part) => void;
  night: number; pct: number; battIn: number; battOut: number; gridNet: number; h: number;
};

export function ImageScene({ step, selected, onSelect, night, pct, battIn, battOut, gridNet, h }: IProps) {
  const ring: Record<Part, [number, number, number, number]> = {
    solar: [200, 282, 160, 72], home: [384, 362, 130, 118], battery: [196, 446, 194, 84], grid: [452, 560, 70, 116],
  };
  const [rx, ry, rw, rh] = ring[selected];
  const warm = (h >= 5 && h < 7) || (h >= 17 && h < 19.5) ? 0.22 : 0;
  const units = [207, 269, 331];
  return (
    <svg viewBox="0 0 523 776" className="w-full h-auto rounded-2xl overflow-hidden select-none border-[3px] border-[#13204b] shadow-[5px_5px_0_#6fe0b0]" role="group" aria-label="Brisbane house with solar, battery and grid">
      <image pointerEvents="none" href={BASE} x={0} y={0} width={523} height={776} preserveAspectRatio="xMidYMid slice" />
      {warm > 0 && <rect width="523" height="776" fill="#ff7a3a" opacity={warm} style={{ mixBlendMode: 'multiply' }} pointerEvents="none" />}
      {night > 0 && <rect width="523" height="776" fill="#0b1230" opacity={night * 0.55} pointerEvents="none" style={{ transition: 'opacity .6s' }} />}
      {night > 0.5 && <rect x={398} y={384} width={100} height={84} fill="#ffd37a" opacity={0.55} pointerEvents="none" />}

      {/* battery charge level across the three units */}
      {units.map((x, i) => {
        const f = Math.max(0, Math.min(1, pct * 3 - i));
        return (
          <g key={x} pointerEvents="none">
            <rect x={x} y={458} width={46} height={60} rx={4} fill="#1d2140" opacity={0.15} />
            <rect x={x} y={458 + 60 * (1 - f)} width={46} height={60 * f} rx={4} fill={pct > 0.2 ? '#2fbf71' : '#f0703a'} opacity={0.6} style={{ transition: 'all .4s' }} />
          </g>
        );
      })}

      {/* grid meter */}
      <path pointerEvents="none" d="M492 580 V676" stroke="#6b4a3a" strokeWidth={6} strokeLinecap="round" />
      <circle pointerEvents="none" cx={492} cy={600} r={11} fill={gridNet > 0.05 ? '#2fbf71' : gridNet < -0.05 ? '#f0703a' : '#c9ccd6'} stroke="#1d2140" strokeWidth={2} />

      <Flow d="M330 340 C370 350 400 365 430 385" power={step.sunHome} color="#f5a524" />
      <Flow d="M280 348 V452" power={step.chargeSun} color="#ffcf3a" />
      <Flow d="M345 300 C470 300 495 480 492 588" power={step.exportKw} color="#f5a524" />
      <Flow d="M382 488 C400 480 410 472 420 466" power={battOut} color="#2fbf71" />
      <Flow d="M486 590 C480 540 476 500 470 470" power={step.gridHome} color="#3a6ff0" />
      <Flow d="M482 610 C430 620 380 580 360 522" power={step.chargeGrid} color="#3a6ff0" />

      <Pill x={278} y={262} label="Solar" value={kw(step.solarMade)} />
      <Pill x={449} y={344} label="Home" value={kw(step.load)} />
      <Pill x={292} y={548} label="Battery" value={`${Math.round(pct * 100)}%${battIn > 0.05 ? ' ↑' : battOut > 0.05 ? ' ↓' : ''}`} />
      <Pill x={470} y={700} label="Grid" value={gridNet > 0.05 ? `Out ${kw(gridNet)}` : gridNet < -0.05 ? `In ${kw(-gridNet)}` : 'Idle'} />

      <rect x={rx} y={ry} width={rw} height={rh} rx={12} fill="none" stroke="white" strokeWidth={5} opacity={0.85} pointerEvents="none" />
      <rect x={rx} y={ry} width={rw} height={rh} rx={12} fill="none" stroke="#1d2140" strokeWidth={2} strokeDasharray="7 5" pointerEvents="none" />
      {(['home', 'solar', 'battery', 'grid'] as Part[]).map((k) => {
        const [x, y, w, hh] = ring[k];
        return (
          <rect key={k} x={x} y={y} width={w} height={hh} fill="#ffffff" fillOpacity={0.001} pointerEvents="all" style={{ touchAction: "manipulation" }} className="cursor-pointer focus:outline-none"
            tabIndex={0} role="button" aria-label={k} onClick={() => onSelect(k)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(k)} />
        );
      })}
    </svg>
  );
}

export default function Scene({ step, cap, existingPv, newPv, selected, onSelect }: Props) {
  const h = step.hour;
  const [top, bottom, night] = skyColors(h);
  const sunUp = h > 5.3 && h < 18.3;
  const p = (h - 5.3) / 13;
  const sunX = 30 + p * 300;
  const sunY = 195 - Math.sin(Math.PI * p) * 90;
  const soc = step.socOld + step.socSun + step.socGrid;
  const pct = cap > 0 ? soc / cap : 0;
  const battOut = step.battSun + step.battOld + step.battGrid;
  const battIn = step.chargeSun + step.chargeGrid;
  const total = existingPv + newPv;
  const panels = 10;
  const existingPanels = total > 0 ? Math.round((existingPv / total) * panels) : 0;
  const gridNet = step.exportKw - step.gridHome - step.chargeGrid;
  const ring: Record<Part, [number, number, number, number]> = {
    solar: [86, 176, 150, 70], home: [40, 246, 230, 170], battery: [104, 340, 106, 84], grid: [282, 230, 72, 230],
  };
  const [rx, ry, rw, rh] = ring[selected === 'battery' && cap <= 0 ? 'home' : selected];

  return (
    <svg viewBox="0 92 360 388" className="w-full h-auto rounded-2xl overflow-hidden select-none border-[3px] border-[#13204b] shadow-[5px_5px_0_#6fe0b0]" role="group" aria-label="Animated house with solar, battery and grid">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} style={{ transition: 'stop-color .6s' }} />
          <stop offset="1" stopColor={bottom} style={{ transition: 'stop-color .6s' }} />
        </linearGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fcf7a" /><stop offset="1" stopColor="#5f9e55" />
        </linearGradient>
      </defs>
      <rect width="360" height="480" fill="url(#sky)" />
      {sunUp && (
        <g>
          <circle cx={sunX} cy={sunY} r={34} fill="#ffd34d" opacity={0.25} />
          <circle cx={sunX} cy={sunY} r={18} fill="#ffcf3a" />
        </g>
      )}
      {night > 0.5 && (
        <g fill="white">
          {[[40, 40], [110, 70], [180, 30], [250, 60], [320, 35], [290, 110], [70, 120]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y + 75} r={1.3} opacity={0.8} />
          ))}
          <circle cx={300} cy={135} r={13} fill="#f3efcf" />
        </g>
      )}
      {/* distant hills */}
      <path d="M0 200 Q60 170 120 195 T240 188 T360 192 V240 H0Z" fill="#7bb26a" opacity={0.6} />
      <path d="M0 220 Q90 205 180 218 T360 214 V480 H0Z" fill="url(#ground)" />

      {/* pole */}
      <path d="M318 240 V440" stroke="#6b4a3a" strokeWidth={6} strokeLinecap="round" />
      <path d="M300 252 H336" stroke="#6b4a3a" strokeWidth={4} strokeLinecap="round" />
      <path d="M300 252 Q280 262 262 262" stroke="#1d2140" strokeWidth={1.2} fill="none" />
      <circle cx={318} cy={340} r={9} fill={gridNet > 0.05 ? '#2fbf71' : gridNet < -0.05 ? '#f0703a' : '#c9ccd6'} stroke="#1d2140" strokeWidth={1.5} />

      {/* house */}
      <rect x={50} y={256} width={210} height={170} fill="#f4ede2" />
      <rect x={50} y={420} width={210} height={10} fill="#d9cdb9" />
      <polygon points="36,258 100,196 210,196 274,258" fill="#5a5f78" />
      {Array.from({ length: panels }).map((_, i) => {
        const col = i % 5, row = Math.floor(i / 5);
        const x = 104 + col * 21 - row * 6, y = 204 + row * 24;
        const existing = i < existingPanels;
        return (
          <polygon key={i} points={`${x},${y} ${x + 19},${y} ${x + 21 + 1},${y + 21} ${x + 2},${y + 21}`}
            fill={existing ? '#41557f' : '#24407a'} stroke={existing ? '#f5a524' : '#8fb0e8'} strokeWidth={existing ? 1.6 : 0.8}
            opacity={i < Math.ceil((total / 15) * panels) ? 1 : 0.15} />
        );
      })}
      <rect x={70} y={280} width={44} height={30} rx={3} fill={night > 0.5 ? '#ffd37a' : '#2b4c6f'} />
      <rect x={196} y={280} width={44} height={30} rx={3} fill={night > 0.5 ? '#ffd37a' : '#2b4c6f'} />
      <rect x={218} y={340} width={30} height={80} rx={3} fill="#c0582f" />

      {cap > 0 && <>{/* battery */}
      <rect x={112} y={350} width={90} height={66} rx={8} fill="#e9edf0" stroke="#1d2140" strokeWidth={1.5} />
      <rect x={120} y={358} width={74} height={50} rx={4} fill="#cfd5db" />
      <rect x={120} y={358 + 50 * (1 - pct)} width={74} height={50 * pct} rx={4} fill={pct > 0.2 ? '#2fbf71' : '#f0703a'} style={{ transition: 'all .4s' }} /></>}

      {night > 0 && <rect width="360" height="480" fill="#0b1230" opacity={night * 0.35} pointerEvents="none" />}

      {/* flows */}
      <Flow d="M157 230 V262" power={step.sunHome} color="#f5a524" />
      <Flow d="M120 230 C60 240 70 330 112 370" power={step.chargeSun} color="#ffcf3a" />
      <Flow d="M215 222 C280 220 300 240 300 252" power={step.exportKw} color="#f5a524" />
      <Flow d="M157 350 V312" power={battOut} color="#2fbf71" />
      <Flow d="M300 300 C280 300 270 298 260 296" power={step.gridHome} color="#3a6ff0" />
      <Flow d="M318 380 C318 420 250 420 202 395" power={step.chargeGrid} color="#3a6ff0" />

      <Pill x={157} y={186} label="Solar" value={kw(step.solarMade)} />
      <Pill x={157} y={300} label="Home" value={kw(step.load)} />
      {cap > 0 && <Pill x={157} y={442} label="Battery" value={`${Math.round(pct * 100)}%${battIn > 0.05 ? ' ↑' : battOut > 0.05 ? ' ↓' : ''}`} />}
      <Pill x={312} y={460} label="Grid" value={gridNet > 0.05 ? `Out ${kw(gridNet)}` : gridNet < -0.05 ? `In ${kw(-gridNet)}` : 'Idle'} />

      <rect x={rx} y={ry} width={rw} height={rh} rx={12} fill="none" stroke="white" strokeWidth={4} opacity={0.8} pointerEvents="none" />
      <rect x={rx} y={ry} width={rw} height={rh} rx={12} fill="none" stroke="#1d2140" strokeWidth={1.6} strokeDasharray="6 4" pointerEvents="none" />
      {(['home', 'solar', 'battery', 'grid'] as Part[]).filter((k) => cap > 0 || k !== 'battery').map((k) => {
        const [x, y, w, hh] = ring[k];
        return (
          <rect key={k} x={x} y={y} width={w} height={hh} fill="#ffffff" fillOpacity={0.001} pointerEvents="all" style={{ touchAction: "manipulation" }} className="cursor-pointer focus:outline-none"
            tabIndex={0} role="button" aria-label={k} onClick={() => onSelect(k)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(k)} />
        );
      })}
    </svg>
  );
}
