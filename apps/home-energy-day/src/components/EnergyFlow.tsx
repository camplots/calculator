import { useEffect, useMemo, useRef, useState } from 'react';
import { Battery, Moon, Pause, Play, RotateCcw, Sun, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { BATT_EFF, DT, NAVY, PERIOD_META, STEPS, Step, Tariff, fmtTime, hourLabel, periodAt } from '../lib/sim';
import { RateDial } from './RateClock';

/* ------------------------------------------------------------------ palette & flows */
const SUN = '#ffc93c';
const GRID = '#b7a4f4';
const BATT = '#6fe0b0';

type LinkKey = 'solarHome' | 'solarBatt' | 'solarGrid' | 'gridHome' | 'gridBatt' | 'battHome';
const LINKS: { key: LinkKey; label: string; color: string; kw: (s: Step) => number }[] = [
  { key: 'solarHome', label: 'Solar → home', color: SUN, kw: (s) => s.sunHome },
  { key: 'solarBatt', label: 'Solar → battery', color: SUN, kw: (s) => s.chargeSun },
  { key: 'solarGrid', label: 'Solar → grid (exported)', color: SUN, kw: (s) => s.exportKw },
  { key: 'gridHome', label: 'Grid → home', color: GRID, kw: (s) => s.gridHome },
  { key: 'gridBatt', label: 'Grid → battery', color: GRID, kw: (s) => s.chargeGrid },
  { key: 'battHome', label: 'Battery → home', color: BATT, kw: (s) => s.battSun + s.battOld + s.battGrid },
];

type P = [number, number];
type Curve = [P, P, P, P];
const line = (a: P, b: P): Curve => [a, [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3], [a[0] + ((b[0] - a[0]) * 2) / 3, a[1] + ((b[1] - a[1]) * 2) / 3], b];

type Geo = { W: number; H: number; solar: P; grid: P; home: P; batt: P; r: number; label: number; value: number; token: number; curves: Record<LinkKey, Curve> };
/** Wide layout for desktops, a narrower and taller one for phones so the text stays readable. */
function geoOf(compact: boolean, hasBattery: boolean): Geo {
  const solar: P = compact ? [74, 80] : [110, 80];
  const grid: P = compact ? [326, 80] : [530, 80];
  const home: P = compact ? [200, 205] : [320, 190];
  const batt: P = compact ? [200, 385] : [320, 340];
  const bulge = compact ? 50 : 80;
  const curves: Record<LinkKey, Curve> = {
    solarHome: line(solar, home),
    gridHome: line(grid, home),
    battHome: line(batt, home),
    solarGrid: [solar, [solar[0] + (grid[0] - solar[0]) * 0.28, solar[1] - 66], [solar[0] + (grid[0] - solar[0]) * 0.72, solar[1] - 66], grid],
    solarBatt: [solar, [solar[0] - bulge, solar[1] + 95], [solar[0] - 20, batt[1]], batt],
    gridBatt: [grid, [grid[0] + bulge, grid[1] + 95], [grid[0] + 20, batt[1]], batt],
  };
  return { W: compact ? 400 : 640, H: compact ? (hasBattery ? 470 : 292) : hasBattery ? 420 : 285, solar, grid, home, batt, r: compact ? 31 : 37, label: compact ? 12.5 : 11, value: compact ? 22 : 19, token: compact ? 11 : 10, curves };
}
const bez = ([a, b, c, d]: Curve, t: number): P => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};
const pathOf = ([a, b, c, d]: Curve) => `M ${a[0]} ${a[1]} C ${b[0]} ${b[1]}, ${c[0]} ${c[1]}, ${d[0]} ${d[1]}`;

const SECONDS_FOR_A_DAY = 90; // "24 hours in 90 seconds"
const BASE_RATE = 24 / SECONDS_FOR_A_DAY; // hours of the day per real second
const TOKEN_SECONDS = 1.7; // how long one kWh token takes to cross a link
type Token = { id: number; link: LinkKey; age: number };

const kwTxt = (v: number) => `${v.toFixed(1)} kW`;

/* ------------------------------------------------------------------ narration */
function narrate(s: Step, hasSolar: boolean): { head: string; body: string } {
  const bat = s.battSun + s.battOld + s.battGrid;
  if (s.pv < 0.05) {
    if (bat > 0.05) return { head: 'The battery takes over', body: `There’s no sun, so the battery covers ${kwTxt(bat)} of the home’s ${kwTxt(s.load)}${s.gridHome > 0.05 ? ` and the grid supplies the other ${kwTxt(s.gridHome)}` : ''}.` };
    return {
      head: hasSolar ? 'After dark' : 'All from the grid',
      body: `${hasSolar ? 'The sun has gone, so all ' : 'All '}${kwTxt(s.load)} the home is using comes from the grid${s.chargeGrid > 0.05 ? `, plus ${kwTxt(s.chargeGrid)} charging the battery` : ''}.`,
    };
  }
  if (s.exportKw > 0.05) {
    return {
      head: 'Sending sunshine to the grid',
      body: `Solar is making ${kwTxt(s.pv)} — more than the home needs. ${kwTxt(s.sunHome)} runs the house${s.chargeSun > 0.05 ? `, ${kwTxt(s.chargeSun)} charges the battery` : ''} and ${kwTxt(s.exportKw)} is exported${s.curtailed > 0.05 ? ` (${kwTxt(s.curtailed)} more is spilled over the export limit)` : ''}.`,
    };
  }
  if (s.gridHome > 0.05) return { head: 'Solar plus the grid', body: `Solar covers ${kwTxt(s.sunHome)} of the home’s ${kwTxt(s.load)}; the grid tops up the other ${kwTxt(s.gridHome)}.` };
  return { head: 'Solar covers the whole home', body: `The panels are making ${kwTxt(s.pv)} and the home is using ${kwTxt(s.load)}, so nothing is being bought from the grid.` };
}

/* ------------------------------------------------------------------ small parts */
function Node({ g, at, color, label, value, icon: Icon, faded, side = 'top' }: { g: Geo; at: P; color: string; label: string; value: string; icon: LucideIcon; faded?: boolean; side?: 'top' | 'right' }) {
  const [x, y] = at;
  const r = g.r, ic = r * 0.8;
  return (
    <g opacity={faded ? 0.38 : 1}>
      <circle cx={x + 4} cy={y + 5} r={r} fill={NAVY} opacity={0.2} />
      <circle cx={x} cy={y} r={r} fill={color} stroke={NAVY} strokeWidth={3.5} />
      <Icon x={x - ic / 2} y={y - ic / 2} width={ic} height={ic} stroke={NAVY} strokeWidth={2.2} fill="none" />
      {side === 'top' ? (
        <g textAnchor="middle">
          <text x={x} y={y - r - g.value - 10} fontSize={g.label} fontWeight={700} fill={NAVY} style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.08em' }}>{label}</text>
          <text x={x} y={y - r - 8} fontSize={g.value} fill={NAVY} style={{ fontFamily: 'var(--font-display)' }}>{value}</text>
        </g>
      ) : (
        <g textAnchor="start">
          <text x={x + r + 14} y={y - 4} fontSize={g.label} fontWeight={700} fill={NAVY} style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.08em' }}>{label}</text>
          <text x={x + r + 14} y={y + g.value} fontSize={g.value} fill={NAVY} style={{ fontFamily: 'var(--font-display)' }}>{value}</text>
        </g>
      )}
    </g>
  );
}

function Dots({ n, color }: { n: number; color: string }) {
  return (
    <span className="flex flex-wrap gap-1">
      {Array.from({ length: Math.min(80, Math.floor(n)) }, (_, i) => <i key={i} className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#13204b]" style={{ background: color }} />)}
    </span>
  );
}

/** The day as stacked kW curves with a moving playhead. Ticks are only drawn every six hours so the labels never collide. */
function KwChart({ steps, tariff, t, hasBattery, onSeek, compact, startHour }: { steps: Step[]; tariff: Tariff; t: number; hasBattery: boolean; onSeek: (h: number) => void; compact: boolean; startHour: number }) {
  const W = compact ? 400 : 640, H = compact ? 240 : 220, L = compact ? 54 : 52, Rm = compact ? 16 : 18, T = 18, B = 36;
  const fs = compact ? 13 : 11;
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  const peak = Math.max(1, ...steps.map((s) => Math.max(s.load, s.pv, s.gridHome + s.chargeGrid)));
  const step = peak <= 4 ? 1 : peak <= 8 ? 2 : peak <= 16 ? 4 : 5;
  const top = Math.ceil(peak / step) * step;
  const X = (h: number) => L + (h / 24) * (W - L - Rm);
  const Y = (v: number) => T + (1 - v / top) * (H - T - B);
  const pts = (f: (s: Step) => number): P[] => [[0, f(steps[0])], ...steps.map((s, i): P => [(i + 0.5) * DT, f(s)]), [24, f(steps[STEPS - 1])]];
  const lineD = (p: P[]) => p.map(([h, v], i) => `${i ? 'L' : 'M'} ${X(h).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
  const areaD = (p: P[]) => `${lineD(p)} L ${X(24).toFixed(1)} ${Y(0).toFixed(1)} L ${X(0).toFixed(1)} ${Y(0).toFixed(1)} Z`;
  const pv = pts((s) => s.pv), load = pts((s) => s.load), grid = pts((s) => s.gridHome + s.chargeGrid), batt = pts((s) => s.battSun + s.battOld + s.battGrid);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const seek = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    onSeek(Math.min(24, Math.max(0, ((x - L) / (W - L - Rm)) * 24)));
  };
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto touch-pan-y cursor-ew-resize select-none" role="img" aria-label="Solar production, home use and grid purchases through the day"
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(e); }}
      onPointerMove={(e) => { if (drag.current) seek(e); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}>
      {tariff.mode === 'tou' && Array.from({ length: 24 }, (_, h) => <rect key={h} x={X(h)} y={T} width={X(h + 1) - X(h)} height={H - T - B} fill={PERIOD_META[tariff.hours[(h + Math.floor(startHour)) % 24]].color} opacity={0.2} />)}
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - Rm} y1={Y(v)} y2={Y(v)} stroke={NAVY} strokeOpacity={v === 0 ? 0.9 : 0.15} strokeWidth={v === 0 ? 2.5 : 1.5} strokeDasharray={v === 0 ? undefined : '3 5'} />
          <text x={L - 8} y={Y(v)} textAnchor="end" dominantBaseline="central" fontSize={fs} fontWeight={700} fill={NAVY} style={{ fontFamily: 'var(--font-mono)' }}>{v === top ? `${v} kW` : v}</text>
        </g>
      ))}
      {pv.some(([, v]) => v > 0) && <path d={areaD(pv)} fill={SUN} fillOpacity={0.85} stroke={NAVY} strokeWidth={2.5} strokeLinejoin="round" />}
      {grid.some(([, v]) => v > 0) && <path d={areaD(grid)} fill={GRID} fillOpacity={0.8} stroke={NAVY} strokeWidth={2.5} strokeLinejoin="round" />}
      {hasBattery && batt.some(([, v]) => v > 0) && <path d={areaD(batt)} fill={BATT} fillOpacity={0.85} stroke={NAVY} strokeWidth={2.5} strokeLinejoin="round" />}
      <path d={lineD(load)} fill="none" stroke={NAVY} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={X(h)} x2={X(h)} y1={H - B} y2={H - B + 6} stroke={NAVY} strokeWidth={2.5} />
          <text x={X(h)} y={H - 10} textAnchor="middle" fontSize={fs} fontWeight={700} fill={NAVY} style={{ fontFamily: 'var(--font-mono)' }}>{hourLabel((h + Math.floor(startHour)) % 24)}</text>
        </g>
      ))}
      <g style={{ pointerEvents: 'none' }}>
        <line x1={X(t)} x2={X(t)} y1={T - 4} y2={H - B} stroke={NAVY} strokeWidth={3} />
        <circle cx={X(t)} cy={T - 4} r={6} fill={SUN} stroke={NAVY} strokeWidth={3} />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ the view */
/**
 * "24 hours in 90 seconds": the home as a hub with solar, grid (and battery) around it, one token for every kWh that moves,
 * a rate clock hand, the kW curves, and a running tally. Driven entirely by the modelled day (`steps`).
 */
export default function EnergyFlow({ steps, tariff, hasSolar, hasBattery = false, cap = 0, initialHour = 0, autoPlay = true, startHour = 0, jumpTo, onStep }: {
  steps: Step[]; tariff: Tariff; hasSolar: boolean; hasBattery?: boolean; cap?: number; initialHour?: number; autoPlay?: boolean;
  /** Clock hour the first step starts at (the explorer's day runs 7am → 7am, so `steps` are passed rotated and this is 7). */
  startHour?: number;
  /** Ask the view to jump to `h` hours into the day and pause; a new `k` makes a new request. */
  jumpTo?: { h: number; k: number };
  /** Called whenever the playhead moves into a different half-hour step. */
  onStep?: (i: number) => void;
}) {
  // cumulative kWh along each flow at every half-hour boundary, so a token is born exactly when another whole kWh has moved
  const cum = useMemo(() => {
    const out = {} as Record<LinkKey, number[]>;
    LINKS.forEach((l) => {
      const a = [0];
      steps.forEach((s) => a.push(a[a.length - 1] + l.kw(s) * DT));
      out[l.key] = a;
    });
    return out;
  }, [steps]);
  const cumAt = (k: LinkKey, t: number) => {
    const i = Math.min(STEPS - 1, Math.max(0, Math.floor(t / DT)));
    const l = LINKS.find((x) => x.key === k)!;
    return cum[k][i] + l.kw(steps[i]) * (t - i * DT);
  };
  const allCum = (t: number) => Object.fromEntries(LINKS.map((l) => [l.key, cumAt(l.key, t)])) as Record<LinkKey, number>;

  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [playing, setPlaying] = useState(autoPlay && !reduced);
  const [speed, setSpeed] = useState(1);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const on = () => setCompact(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const g = geoOf(compact, hasBattery);
  const sim = useRef({ t: initialHour, tokens: [] as Token[], prev: {} as Record<LinkKey, number>, id: 0 });
  const [frame, setFrame] = useState<{ t: number; tokens: Token[] }>({ t: initialHour, tokens: [] });

  const seek = (h: number) => {
    const s = sim.current;
    s.t = h; s.tokens = []; s.prev = allCum(h);
    setFrame({ t: h, tokens: [] });
  };
  // (re)start cleanly whenever the modelled day changes
  useEffect(() => { seek(sim.current.t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [cum]);
  useEffect(() => { if (jumpTo) { setPlaying(false); seek(jumpTo.h); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [jumpTo?.k]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = sim.current;
      s.t = Math.min(24, s.t + dt * BASE_RATE * speed);
      s.tokens = s.tokens.map((k) => ({ ...k, age: k.age + dt })).filter((k) => k.age < TOKEN_SECONDS);
      LINKS.forEach((l) => {
        const c = cumAt(l.key, s.t);
        const born = Math.floor(c) - Math.floor(s.prev[l.key] ?? 0);
        for (let j = 0; j < Math.min(born, 4); j++) s.tokens.push({ id: s.id++, link: l.key, age: -j * 0.2 });
        s.prev[l.key] = c;
      });
      if (s.tokens.length > 90) s.tokens = s.tokens.slice(-90);
      if (s.t >= 24) { s.tokens = []; setFrame({ t: 24, tokens: [] }); setPlaying(false); return; }
      setFrame({ t: s.t, tokens: s.tokens.slice() });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, cum]);

  const { t, tokens } = frame;
  const i = Math.min(STEPS - 1, Math.floor(t / DT));
  const s = steps[i];
  const clock = (t + startHour) % 24;
  const lastStep = useRef(-1);
  useEffect(() => { if (i !== lastStep.current) { lastStep.current = i; onStep?.(i); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [i]);
  const now = allCum(t);
  const total = allCum(24);
  const period = tariff.mode === 'flat' ? 'flat' : periodAt(tariff, s.hour);
  const story = narrate(s, hasSolar);
  const day = clock >= 6 && clock < 18;
  const soc = s.socOld + s.socSun + s.socGrid;
  const home = { solar: now.solarHome, batt: now.battHome, grid: now.gridHome };
  const homeTotal = Math.max(0.0001, home.solar + home.batt + home.grid);
  const shares: { key: string; label: string; v: number; color: string }[] = [
    { key: 'solar', label: 'Solar', v: home.solar, color: SUN },
    ...(hasBattery ? [{ key: 'batt', label: 'Battery', v: home.batt, color: BATT }] : []),
    { key: 'grid', label: 'Grid', v: home.grid, color: GRID },
  ];
  const exporting = s.exportKw > 0.05, importing = s.gridHome + s.chargeGrid > 0.05;
  // the battery gives back BATT_EFF of what goes in; the rest is lost as heat — shown so every kWh the calculator counts has a home
  const lossOf = (c: Record<LinkKey, number>) => (c.solarBatt + c.gridBatt) * (1 - BATT_EFF);
  const rows: { key: string; label: string; color: string; now: number; total: number }[] = [
    ...LINKS.filter((l) => total[l.key] >= 0.5).map((l) => ({ key: l.key as string, label: l.label, color: l.color, now: now[l.key], total: total[l.key] })),
    ...(hasBattery && lossOf(total) >= 0.5 ? [{ key: 'loss', label: 'Efficiency loss', color: '#cbd5e1', now: lossOf(now), total: lossOf(total) }] : []),
  ];

  const toggle = () => {
    if (playing) { setPlaying(false); return; }
    if (sim.current.t >= 24) seek(0);
    setPlaying(true);
  };

  return (
    <div className="space-y-4">
      {/* the stage */}
      <div className="nb-card bg-[#d6ecff] p-3 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="nb-pill bg-[#ffc93c]">24 hours in 90 seconds</span>
            <div className="flex items-center gap-3 mt-2">
              <span className="grid place-items-center w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full border-[3px] border-[#13204b] bg-white">{day ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}</span>
              <p className="font-display text-4xl sm:text-6xl leading-none tnum text-[#13204b] whitespace-nowrap">{fmtTime(clock)}</p>
            </div>
            <p className="mt-2.5 inline-flex items-center gap-2 text-xs sm:text-sm font-bold rounded-full border-[3px] border-[#13204b] bg-white px-3 py-1">
              <i className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#13204b]" style={{ background: PERIOD_META[period].color }} />
              {PERIOD_META[period].label} · {s.price.toFixed(0)}c/kWh
            </p>
          </div>
          <div className="w-[96px] sm:w-[150px] shrink-0 -mr-1"><RateDial hours={tariff.hours} flat={tariff.mode === 'flat'} hand={clock} label={false} /></div>
        </div>

        <svg viewBox={`0 0 ${g.W} ${g.H}`} className="block w-full max-w-[780px] mx-auto h-auto mt-1" role="img" aria-label="Animated flow of energy between solar, the home, the grid and the battery">
          {LINKS.filter((l) => hasBattery || (l.key !== 'solarBatt' && l.key !== 'gridBatt' && l.key !== 'battHome')).map((l) => {
            const live = l.kw(s) > 0.05;
            return (
              <g key={l.key}>
                <path d={pathOf(g.curves[l.key])} fill="none" stroke={NAVY} strokeOpacity={0.22} strokeWidth={3} strokeDasharray="1 9" strokeLinecap="round" />
                {live && <path d={pathOf(g.curves[l.key])} fill="none" stroke={l.color} strokeOpacity={0.55} strokeWidth={9} strokeLinecap="round" />}
              </g>
            );
          })}

          {tokens.filter((k) => k.age >= 0).map((k) => {
            const [x, y] = bez(g.curves[k.link], k.age / TOKEN_SECONDS);
            const color = LINKS.find((l) => l.key === k.link)!.color;
            return (
              <g key={k.id}>
                <circle cx={x + 1.5} cy={y + 2} r={g.token} fill={NAVY} opacity={0.25} />
                <circle cx={x} cy={y} r={g.token} fill={color} stroke={NAVY} strokeWidth={2.5} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={800} fill={NAVY} style={{ fontFamily: 'var(--font-mono)' }}>1</text>
              </g>
            );
          })}

          <Node g={g} at={g.solar} color={SUN} label={hasSolar ? 'SOLAR' : 'NO SOLAR YET'} value={hasSolar ? kwTxt(s.pv) : '—'} icon={Sun} faded={!hasSolar} />
          <Node g={g} at={g.grid} color={GRID} label={`GRID${exporting ? ' · EXPORTING' : importing ? ' · IMPORTING' : ''}`} value={kwTxt(exporting ? s.exportKw : s.gridHome + s.chargeGrid)} icon={Zap} />
          {hasBattery && <Node g={g} at={g.batt} color={BATT} label="BATTERY" value={cap > 0 ? `${Math.round((soc / cap) * 100)}%` : kwTxt(s.battSun + s.battOld + s.battGrid)} icon={Battery} side="right" />}

          {/* the home */}
          <g>
            <rect x={g.home[0] - 53} y={g.home[1] - 34} width={116} height={92} rx={8} fill={NAVY} opacity={0.2} />
            <rect x={g.home[0] - 58} y={g.home[1] - 40} width={116} height={92} rx={8} fill="#fff" stroke={NAVY} strokeWidth={4} />
            <polygon points={`${g.home[0] - 70},${g.home[1] - 36} ${g.home[0]},${g.home[1] - 92} ${g.home[0] + 70},${g.home[1] - 36}`} fill="#ff8fb1" stroke={NAVY} strokeWidth={4} strokeLinejoin="round" />
            <g textAnchor="middle">
              <text x={g.home[0]} y={g.home[1] - 12} fontSize={compact ? 12.5 : 11} fontWeight={700} fill={NAVY} style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.12em' }}>HOME</text>
              <text x={g.home[0]} y={g.home[1] + 26} fontSize={30} fill={NAVY} style={{ fontFamily: 'var(--font-display)' }}>{kwTxt(s.load)}</text>
            </g>
          </g>
        </svg>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-3">
          <button type="button" onClick={toggle} className="nb-btn h-10 px-4 bg-[#ffc93c]">{playing ? <><Pause className="w-4 h-4" />Pause</> : <><Play className="w-4 h-4" />{frame.t >= 24 ? 'Replay' : 'Play'}</>}</button>
          <button type="button" onClick={() => { seek(0); setPlaying(true); }} className="nb-btn h-10 px-4 bg-white"><RotateCcw className="w-4 h-4" />Restart</button>
          <div className="flex rounded-full border-[3px] border-[#13204b] overflow-hidden bg-white" role="group" aria-label="Speed">
            {[1, 2, 4].map((v) => <button key={v} type="button" onClick={() => setSpeed(v)} aria-pressed={speed === v} className={cn('px-3 h-[34px] text-xs font-extrabold tnum', speed === v ? 'bg-[#13204b] text-white' : 'hover:bg-[#ffc93c]/40')}>{v}×</button>)}
          </div>
          <input type="range" min={0} max={24} step={0.05} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label="Time of day" className="flow-scrub flex-1 min-w-[160px]" />
        </div>
      </div>

      {/* narration + where the power came from */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="nb-card bg-[#ddd2ff] p-4 sm:p-5">
          <span className="nb-pill bg-white">Right now · {fmtTime(clock)}</span>
          <h4 className="font-display text-2xl sm:text-3xl leading-tight mt-3 text-[#13204b]">{story.head}</h4>
          <p className="text-sm sm:text-base mt-1.5 text-[#13204b]/85">{story.body}</p>
        </div>
        <div className="nb-card bg-[#c9f3dc] p-4 sm:p-5">
          <span className="nb-pill bg-white">Where the home’s power came from</span>
          <div className="flex h-9 rounded-full border-[3px] border-[#13204b] overflow-hidden mt-3 bg-white">
            {shares.map((x) => {
              const pct = (x.v / homeTotal) * 100;
              return <div key={x.key} className="grid place-items-center text-xs font-extrabold tnum" style={{ width: `${pct}%`, background: x.color }}>{pct >= 12 ? `${Math.round(pct)}%` : ''}</div>;
            })}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-sm">
            {shares.map((x) => <span key={x.key} className="inline-flex items-center gap-1.5"><i className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#13204b]" style={{ background: x.color }} /><b>{x.label}</b><span className="tnum">{x.v.toFixed(1)} kWh</span></span>)}
          </div>
          <p className="text-xs text-[#13204b]/70 mt-2">Of the {(home.solar + home.batt + home.grid).toFixed(1)} kWh the home has used so far today.</p>
        </div>
      </div>

      {/* the chart */}
      <div className="nb-card bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h4 className="font-display text-2xl leading-none text-[#13204b]">Power through the day</h4>
          <p className="text-xs text-muted-foreground">Tap or drag the chart to jump to a time.</p>
        </div>
        <KwChart steps={steps} tariff={tariff} t={t} hasBattery={hasBattery} onSeek={seek} compact={compact} startHour={startHour} />
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5"><i className="inline-block w-5 h-1.5 rounded bg-[#13204b]" />Home use</span>
          {hasSolar && <span className="inline-flex items-center gap-1.5"><i className="inline-block w-3.5 h-3.5 rounded-sm border-2 border-[#13204b]" style={{ background: SUN }} />Solar made</span>}
          <span className="inline-flex items-center gap-1.5"><i className="inline-block w-3.5 h-3.5 rounded-sm border-2 border-[#13204b]" style={{ background: GRID }} />Bought from grid</span>
          {hasBattery && <span className="inline-flex items-center gap-1.5"><i className="inline-block w-3.5 h-3.5 rounded-sm border-2 border-[#13204b]" style={{ background: BATT }} />Battery</span>}
          {tariff.mode === 'tou' && (['peak', 'shoulder', 'offpeak'] as const).map((p) => <span key={p} className="inline-flex items-center gap-1.5 text-muted-foreground"><i className="inline-block w-3.5 h-3.5 rounded-sm" style={{ background: PERIOD_META[p].color, opacity: 0.45 }} />{PERIOD_META[p].label}</span>)}
        </div>
      </div>

      {/* the tally */}
      <div className="nb-card bg-[#fff0a8] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-2xl leading-none text-[#13204b]">Today’s energy tally</h4>
          <span className="nb-pill bg-white">1 dot = 1 kWh</span>
        </div>
        <div className="mt-3 space-y-3">
          {rows.map((l) => (
            <div key={l.key} className="grid sm:grid-cols-[190px_1fr] gap-x-3 gap-y-1 items-start">
              <p className="text-sm font-bold flex items-baseline justify-between sm:block"><span>{l.label}</span><span className="sm:block text-xs font-semibold tnum text-[#13204b]/70">{l.now.toFixed(1)} of {l.total.toFixed(1)} kWh</span></p>
              <div className="min-h-[18px]"><Dots n={l.now} color={l.color} /></div>
            </div>
          ))}
          {rows.length === 0 && <p className="text-sm">No energy moved today.</p>}
          {rows.some((r) => r.key === 'loss') && <p className="text-xs text-[#13204b]/70">Efficiency loss: the battery gives back about {Math.round(BATT_EFF * 100)}% of the energy put into it — the rest is lost as heat.</p>}
        </div>
      </div>
    </div>
  );
}
