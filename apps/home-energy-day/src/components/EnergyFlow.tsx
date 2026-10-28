import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, ReactNode } from 'react';
import { Maximize2, Moon, Pause, Play, RotateCcw, Sun, X } from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { BATT_EFF, DT, NAVY, PERIOD_META, STEPS, Step, Tariff, fmtTime, hourLabel, periodAt } from '../lib/sim';
import { RateDial } from './RateClock';
import { ART_BATT_BEAM, ART_BATT_NODE, ART_DEFS, ART_LOWER, ART_UPPER } from '../lib/flowArt';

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
type Route = [P, P][];

/**
 * The picture is the supplied artwork (lib/flowArt.ts). Everything drawn on top of it uses its 1200 × 900 design units:
 * solar at the top, home use on the left, grid on the right and (when there is one) the battery at the bottom, all joined to the house.
 */
const DESIGN = 'matrix(.396667 0 0 .396667 68 68)';
const SHADOW = '#2a1c42';
const CARD = '#fff3dc';
const FONT_DISPLAY = 'var(--font-display)';
const FONT_MONO = 'var(--font-mono)';
// A flow leaves one node along its beam, slips under the house, and comes out along another beam.
const ROUTES: Record<LinkKey, Route> = {
  solarHome: [[[600, 90], [600, 360]], [[510, 450], [120, 450]]],
  solarBatt: [[[600, 90], [600, 360]], [[600, 540], [600, 810]]],
  solarGrid: [[[600, 90], [600, 360]], [[690, 450], [1080, 450]]],
  gridHome: [[[1080, 450], [690, 450]], [[510, 450], [120, 450]]],
  gridBatt: [[[1080, 450], [690, 450]], [[600, 540], [600, 810]]],
  battHome: [[[600, 810], [600, 540]], [[510, 450], [120, 450]]],
};
const routeLen = (r: Route) => r.reduce((a, [p, q]) => a + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);
/** Where a token is when it has done fraction `u` of its trip (the part hidden under the house is skipped over). */
const along = (r: Route, u: number): P => {
  let d = u * routeLen(r);
  for (const [p, q] of r) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= L) return [p[0] + ((q[0] - p[0]) * d) / L, p[1] + ((q[1] - p[1]) * d) / L];
    d -= L;
  }
  return r[r.length - 1][1];
};

const SECONDS_FOR_A_DAY = 90; // "24 hours in 90 seconds"
const BASE_RATE = 24 / SECONDS_FOR_A_DAY; // hours of the day per real second
const TOKEN_SECONDS = 2.4; // how long one kWh token takes to cross a link
type Token = { id: number; link: LinkKey; age: number };

const kwTxt = (v: number) => `${v.toFixed(1)} kW`;

type Orientation = { lock?: (o: string) => Promise<void>; unlock?: () => void };
const orient = (): Orientation | undefined => (typeof screen !== 'undefined' ? (screen.orientation as unknown as Orientation | undefined) : undefined);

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
/** One of the cream label cards from the artwork, with its coloured tab. */
function Card({ x, y, w, h, tab }: { x: number; y: number; w: number; h: number; tab?: { color: string; h?: number } }) {
  return (
    <g>
      <rect x={x} y={y + 6} width={w} height={h} rx={14} fill={SHADOW} stroke={SHADOW} strokeWidth={4} opacity={0.35} />
      <rect x={x} y={y} width={w} height={h} rx={14} fill={CARD} stroke={NAVY} strokeWidth={4} />
      {tab && <rect x={x + 8} y={y + 8} width={10} height={tab.h ?? h - 16} rx={5} fill={tab.color} stroke={NAVY} strokeWidth={2} />}
    </g>
  );
}

const sceneText = { fill: NAVY } as const;
const bigText = { ...sceneText, fontFamily: FONT_DISPLAY, fontWeight: 700 } as const;
const smallText = { ...sceneText, fontFamily: FONT_MONO, fontWeight: 700 } as const;

/** SVG text that squeezes itself to fit `maxW`, in case the font that loads turns out wider than expected. */
function FitText({ x, y, size, maxW, style, children }: { x: number; y: number; size: number; maxW: number; style: CSSProperties; children: ReactNode }) {
  const ref = useRef<SVGTextElement>(null);
  const label = Array.isArray(children) ? children.join('') : String(children ?? '');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.removeAttribute('textLength');
      const w = el.getComputedTextLength?.() ?? 0;
      if (w > maxW) { el.setAttribute('textLength', String(maxW)); el.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    };
    fit();
    document.fonts?.ready.then(fit);
  }, [label, size, maxW]);
  return <text ref={ref} x={x} y={y} fontSize={size} style={style}>{children}</text>;
}

/** One kWh in a pile. `fill` below 1 draws a partly filled (or empty) slot, used for the battery. */
type Dot = { color: string; fill?: number };
const DOT_R = 9;
const DOT_PITCH = 24;
const dotRows = (n: number, cols: number, maxRows: number) => Math.min(maxRows, Math.ceil(n / cols));
/** Height of a label card whose figures take `head`, with room underneath for its pile of dots. */
const cardHeight = (head: number, n: number, cols: number, maxRows: number) => head + (n > 0 ? dotRows(n, cols, maxRows) * DOT_PITCH + 10 : 0);

/** The pile: one dot per kWh, filling left to right and top to bottom. Past `cols × maxRows` the last slot becomes "+N". */
function DotField({ x, y, cols, maxRows, dots }: { x: number; y: number; cols: number; maxRows: number; dots: Dot[] }) {
  const cap = cols * maxRows;
  const over = dots.length > cap;
  const shown = over ? dots.slice(0, cap - 1) : dots;
  const at = (i: number): P => [x + DOT_R + (i % cols) * DOT_PITCH, y + 5 + DOT_R + Math.floor(i / cols) * DOT_PITCH];
  return (
    <g>
      {shown.map((d, i) => {
        const [cx, cy] = at(i);
        const f = d.fill ?? 1;
        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r={DOT_R} fill={CARD} stroke={NAVY} strokeWidth={2.5} strokeOpacity={f <= 0 ? 0.3 : 1} />
            {f > 0 && <circle cx={cx} cy={cy} r={DOT_R - 1} fill={d.color} fillOpacity={Math.max(0.25, f)} />}
          </g>
        );
      })}
      {over && <text x={at(cap - 1)[0] - DOT_R} y={at(cap - 1)[1] + 7} fontSize={20} style={smallText}>{`+${dots.length - cap + 1}`}</text>}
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
  // Full screen: the page goes full screen where the browser allows it, otherwise the picture fills the window.
  // On a phone held upright the picture is turned on its side so it can use the long edge of the screen.
  const [full, setFull] = useState(false);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const openFull = () => {
    setVp({ w: window.innerWidth, h: window.innerHeight });
    setFull(true);
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' })
        .then(() => { if (Math.min(window.screen.width, window.screen.height) < 600) orient()?.lock?.('landscape')?.catch?.(() => {}); })
        .catch(() => {});
    }
  };
  const closeFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    try { orient()?.unlock?.(); } catch { /* not supported */ }
    setFull(false);
  };
  useEffect(() => {
    if (!full) return;
    const measure = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeFull(); };
    const onFs = () => { if (!document.fullscreenElement) closeFull(); };
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  const rotated = full && vp.h > vp.w && Math.min(vp.w, vp.h) < 600;
  const effW = rotated ? vp.h : vp.w, effH = rotated ? vp.w : vp.h;
  const rowLayout = full && effW / Math.max(1, effH) > 1.25;
  // With no battery there is no bottom arm, so crop the empty strip under the house rather than leave a blank band
  // (the corner leaves move up with the new bottom edge, and the sky gradient is stretched to the shorter picture).
  const VB_H = hasBattery ? 356.8 : 329;
  const artDefs = useMemo(() => ART_DEFS.replace('y2="424.8"', `y2="${68 + VB_H}"`), [VB_H]);
  const artLower = useMemo(() => hasBattery ? ART_LOWER
    : ART_LOWER.replace('<use href="#ef-leaf"/>', '<use href="#ef-leaf" transform="translate(0 -62)"/>').replace('translate(1200 0) scale(-1 1)', 'translate(1200 -62) scale(-1 1)'), [hasBattery]);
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
      // never let the frame delta go negative: a browser can hand rAF a timestamp slightly earlier than performance.now(),
      // which would push the playhead below 0 and leave `steps[i]` undefined
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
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
  const i = Math.min(STEPS - 1, Math.max(0, Math.floor(t / DT)));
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

  // what the picture's label cards show
  const visibleLinks = LINKS.filter((l) => hasBattery || (l.key !== 'solarBatt' && l.key !== 'gridBatt' && l.key !== 'battHome'));
  const battOut = s.battSun + s.battOld + s.battGrid;
  const battIn = s.chargeSun + s.chargeGrid;
  const battVal = battIn > 0.05 ? battIn : battOut;
  const battWord = battIn > 0.05 ? 'CHARGING' : battOut > 0.05 ? 'POWERING' : 'IDLE';
  const pct = cap > 0 ? Math.round((soc / cap) * 100) : null;
  const gridKw = exporting ? s.exportKw : s.gridHome + s.chargeGrid;
  const legend = [{ label: 'Solar', color: SUN }, { label: 'Grid', color: GRID }, ...(hasBattery ? [{ label: 'Battery', color: BATT }] : [])];
  // The piles of 1 kWh dots at each arm. A dot leaves its node the moment its token sets off and joins the far pile when the token arrives.
  const spawned = (k: LinkKey) => Math.floor(now[k] + 1e-6);
  const landed = (k: LinkKey) => Math.max(0, spawned(k) - tokens.filter((x) => x.link === k).length);
  const many = (n: number, color: string): Dot[] => Array.from({ length: n }, () => ({ color }));
  const solarMade = now.solarHome + now.solarBatt + now.solarGrid;
  const solarDots = many(spawned('solarHome') + spawned('solarBatt') + spawned('solarGrid'), SUN);
  const homeUsed = now.solarHome + now.battHome + now.gridHome;
  const homeDots = [...many(landed('solarHome'), SUN), ...many(landed('battHome'), BATT), ...many(landed('gridHome'), GRID)];
  const gridBought = now.gridHome + now.gridBatt;
  const gridSold = now.solarGrid;
  const gridDots = [...many(spawned('gridHome') + spawned('gridBatt'), GRID), ...many(landed('solarGrid'), SUN)];
  const slots = hasBattery && cap > 0 ? Math.ceil(cap) : 0;
  const battDots: Dot[] = Array.from({ length: slots }, (_, i) => ({ color: BATT, fill: Math.max(0, Math.min(1, soc - i)) }));

  const toggle = () => {
    if (playing) { setPlaying(false); return; }
    if (sim.current.t >= 24) seek(0);
    setPlaying(true);
  };

  const stageEl = (
      <div
        className={cn('nb-card bg-[#d6ecff] p-3 sm:p-5', full && '!rounded-none !border-0 !shadow-none fixed z-[100] overflow-hidden grid gap-2 !p-3 grid-rows-[auto_minmax(0,1fr)_auto]', full && !rotated && 'inset-0', rowLayout ? 'grid-cols-[minmax(0,1fr)_230px]' : full && 'grid-cols-1')}
        style={rotated ? { top: 0, left: vp.w, width: vp.h, height: vp.w, transform: 'rotate(90deg)', transformOrigin: 'top left' } : undefined}
        role={full ? 'dialog' : undefined} aria-modal={full || undefined} aria-label={full ? 'Energy flow, full screen' : undefined}>
        <div className={cn('flex items-start justify-between gap-3', rowLayout && 'col-start-2 row-start-1')}>
          <div className="min-w-0">
            <span className={cn('nb-pill bg-[#ffc93c]', rowLayout && 'hidden')}>24 hours in 90 seconds</span>
            <div className="flex items-center gap-3 mt-2">
              <span className="grid place-items-center w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full border-[3px] border-[#13204b] bg-white">{day ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}</span>
              <p className={cn('font-display text-4xl sm:text-6xl leading-none tnum text-[#13204b] whitespace-nowrap', full && '!text-4xl')}>{fmtTime(clock)}</p>
            </div>
            <p className="mt-2.5 inline-flex items-center gap-2 text-xs sm:text-sm font-bold rounded-full border-[3px] border-[#13204b] bg-white px-3 py-1">
              <i className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#13204b]" style={{ background: PERIOD_META[period].color }} />
              {PERIOD_META[period].label} · {s.price.toFixed(0)}c/kWh
            </p>
          </div>
          <div className={cn('w-[96px] sm:w-[150px] shrink-0 -mr-1', rowLayout && 'hidden')}><RateDial hours={tariff.hours} flat={tariff.mode === 'flat'} hand={clock} label={false} /></div>
        </div>

        <div className={cn(full ? 'min-h-0 min-w-0 flex items-center justify-center [container-type:size]' : 'contents', rowLayout && 'col-start-1 row-start-1 row-span-3')}>
        <div className={cn('relative rounded-2xl overflow-hidden border-[3px] border-[#13204b] bg-[#6a3fb0]', !full && 'max-w-[680px] mx-auto mt-2')}
          style={full ? { width: `min(100cqw, calc((100cqh - 6px) * ${(476 / VB_H).toFixed(4)} + 6px))` } : undefined}>
          <svg viewBox={`68 68 476 ${VB_H}`} className="block w-full h-auto" role="img" aria-label="Animated flow of energy between solar, the home, the grid and the battery">
            <defs dangerouslySetInnerHTML={{ __html: artDefs }} />
            <g dangerouslySetInnerHTML={{ __html: artLower }} />
            {hasBattery && <g dangerouslySetInnerHTML={{ __html: ART_BATT_BEAM }} />}

            <g transform={DESIGN}>
              {visibleLinks.filter((l) => l.kw(s) > 0.05).map((l) => (
                <g key={l.key} stroke={l.color} strokeOpacity={0.7} strokeWidth={14} strokeLinecap="round">
                  {ROUTES[l.key].map(([p, q], j) => <line key={j} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />)}
                </g>
              ))}
              {tokens.filter((k) => k.age >= 0).map((k) => {
                const [x, y] = along(ROUTES[k.link], k.age / TOKEN_SECONDS);
                const color = LINKS.find((l) => l.key === k.link)!.color;
                return (
                  <g key={k.id}>
                    <circle cx={x} cy={y + 5} r={19} fill={SHADOW} opacity={0.35} />
                    <circle cx={x} cy={y} r={18} fill={color} stroke={NAVY} strokeWidth={4} />
                  </g>
                );
              })}
            </g>

            <g dangerouslySetInnerHTML={{ __html: ART_UPPER }} />
            {hasBattery && <g dangerouslySetInnerHTML={{ __html: ART_BATT_NODE }} />}

            <g transform={DESIGN}>
              {/* title and rate */}
              <Card x={41} y={31} w={379} h={95} />
              <FitText x={65} y={81} size={44} maxW={330} style={bigText}>HOME ENERGY DAY</FitText>
              <FitText x={65} y={111} size={22} maxW={330} style={smallText}>EACH DOT IS 1 kWh</FitText>
              <Card x={999} y={31} w={159} h={56} />
              <circle cx={1026} cy={59} r={13} fill={PERIOD_META[period].color} stroke={NAVY} strokeWidth={3} />
              <FitText x={1048} y={72} size={32} maxW={98} style={bigText}>{`${s.price.toFixed(0)}c/kWh`}</FitText>

              {/* solar: a dot for every kWh made so far */}
              <Card x={690} y={63} w={232} h={cardHeight(84, solarDots.length, 8, 6)} tab={{ color: '#3ba55d', h: 68 }} />
              <FitText x={722} y={105} size={hasSolar ? 40 : 30} maxW={184} style={bigText}>{hasSolar ? `${solarMade.toFixed(1)} kWh` : 'No solar'}</FitText>
              {hasSolar && <FitText x={722} y={133} size={22} maxW={184} style={smallText}>{`NOW ${kwTxt(s.pv)}`}</FitText>}
              <DotField x={722} y={63 + 84} cols={8} maxRows={6} dots={solarDots} />

              {/* home: a dot for every kWh used so far, coloured by where it came from */}
              <Card x={41} y={541} w={212} h={cardHeight(84, homeDots.length, 7, 6)} tab={{ color: '#f4a21c', h: 68 }} />
              <FitText x={73} y={583} size={40} maxW={166} style={bigText}>{`${homeUsed.toFixed(1)} kWh`}</FitText>
              <FitText x={73} y={611} size={22} maxW={166} style={smallText}>{`NOW ${kwTxt(s.load)}`}</FitText>
              <DotField x={73} y={541 + 84} cols={7} maxRows={6} dots={homeDots} />

              {/* grid: dots bought from it, then dots sold to it */}
              <Card x={940} y={541} w={240} h={cardHeight(104, gridDots.length, 8, 6)} tab={{ color: '#8b53d6', h: 88 }} />
              <FitText x={972} y={575} size={22} maxW={194} style={smallText}>{`BOUGHT ${gridBought.toFixed(1)} kWh`}</FitText>
              <FitText x={972} y={603} size={22} maxW={194} style={smallText}>{`SOLD ${gridSold.toFixed(1)} kWh`}</FitText>
              <FitText x={972} y={631} size={20} maxW={194} style={smallText}>{exporting ? `NOW SELLING ${kwTxt(s.exportKw)}` : importing ? `NOW BUYING ${kwTxt(gridKw)}` : 'NOW IDLE'}</FitText>
              <DotField x={972} y={541 + 104} cols={8} maxRows={6} dots={gridDots} />

              {/* what the dot colours mean */}
              <Card x={263} y={545} w={189} h={110} />
              {legend.map((r, i) => {
                const y = 600 + (i - (legend.length - 1) / 2) * 30;
                return (
                  <g key={r.label}>
                    <circle cx={292} cy={y} r={10} fill={r.color} stroke={NAVY} strokeWidth={3} />
                    <FitText x={314} y={y + 8} size={24} maxW={126} style={smallText}>{r.label}</FitText>
                  </g>
                );
              })}

              {/* battery: a slot for every kWh it can hold, filled to what it holds now */}
              {hasBattery && (() => {
                const top = 852 - cardHeight(84, battDots.length, 8, 3);
                return (
                  <>
                    <Card x={690} y={top} w={232} h={852 - top} tab={{ color: '#e5494d', h: 68 }} />
                    <FitText x={722} y={top + 42} size={40} maxW={184} style={bigText}>{pct !== null ? `${pct}%` : `${soc.toFixed(1)} kWh`}</FitText>
                    <FitText x={722} y={top + 70} size={22} maxW={184} style={smallText}>{battWord === 'IDLE' ? 'IDLE' : `${battWord} ${kwTxt(battVal)}`}</FitText>
                    <DotField x={722} y={top + 84} cols={8} maxRows={3} dots={battDots} />
                  </>
                );
              })()}
            </g>
          </svg>
          <button type="button" onClick={full ? closeFull : openFull} aria-label={full ? 'Close full screen' : 'Full screen'}
            className={cn('absolute bottom-2 grid place-items-center w-9 h-9 rounded-full border-[3px] border-[#13204b] bg-white/90 hover:bg-[#ffc93c]',
              // with no battery the picture is cropped short, so the corner would sit on the grid card: use the free space under the house
              hasBattery ? 'right-2' : 'left-1/2 -translate-x-1/2')}>
            {full ? <X className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
        </div>
        <div className={cn('sm:hidden mt-2 grid grid-cols-2 gap-2', full && 'hidden')}>
          {[
            { color: '#3ba55d', label: 'Solar', now: hasSolar ? `now ${kwTxt(s.pv)}` : '', value: hasSolar ? `${solarMade.toFixed(1)} kWh` : 'None yet', wide: false },
            { color: '#f4a21c', label: 'Home', now: `now ${kwTxt(s.load)}`, value: `${homeUsed.toFixed(1)} kWh`, wide: false },
            { color: '#8b53d6', label: 'Grid', now: exporting ? `selling ${kwTxt(s.exportKw)}` : importing ? `buying ${kwTxt(gridKw)}` : 'idle', value: `${gridBought.toFixed(1)} bought · ${gridSold.toFixed(1)} sold`, wide: true },
            ...(hasBattery ? [{ color: '#e5494d', label: pct !== null ? `Battery ${pct}%` : 'Battery', now: '', value: battWord === 'IDLE' ? 'Idle' : `${battWord === 'CHARGING' ? 'Charging' : 'Powering'} ${kwTxt(battVal)}`, wide: true }] : []),
          ].map((c) => (
            <p key={c.label} className={cn('flex items-center gap-2 rounded-full border-[3px] border-[#13204b] bg-white px-3 py-1 text-sm font-bold leading-tight', c.wide && 'col-span-2')}>
              <i className="inline-block w-3 h-3 shrink-0 rounded-full border-2 border-[#13204b]" style={{ background: c.color }} />
              <span className="truncate">{c.label}{c.now && <span className="ml-1.5 text-xs font-semibold text-[#13204b]/60">{c.now}</span>}</span>
              <span className="ml-auto tnum whitespace-nowrap">{c.value}</span>
            </p>
          ))}
        </div>

        <div className={cn('flex flex-wrap items-center gap-2 sm:gap-3 mt-3', full && '!mt-0', rowLayout && 'col-start-2 row-start-3')}>
          <button type="button" onClick={toggle} className="nb-btn h-10 px-4 bg-[#ffc93c]">{playing ? <><Pause className="w-4 h-4" />Pause</> : <><Play className="w-4 h-4" />{frame.t >= 24 ? 'Replay' : 'Play'}</>}</button>
          <button type="button" onClick={() => { seek(0); setPlaying(true); }} className="nb-btn h-10 px-4 bg-white"><RotateCcw className="w-4 h-4" />Restart</button>
          <div className="flex rounded-full border-[3px] border-[#13204b] overflow-hidden bg-white" role="group" aria-label="Speed">
            {[1, 2, 4].map((v) => <button key={v} type="button" onClick={() => setSpeed(v)} aria-pressed={speed === v} className={cn('px-3 h-[34px] text-xs font-extrabold tnum', speed === v ? 'bg-[#13204b] text-white' : 'hover:bg-[#ffc93c]/40')}>{v}×</button>)}
          </div>
          <button type="button" onClick={full ? closeFull : openFull} className="nb-btn h-10 px-3 bg-white">{full ? <><X className="w-4 h-4" />Close</> : <><Maximize2 className="w-4 h-4" /><span className="hidden min-[400px]:inline">Full screen</span></>}</button>
          <input type="range" min={0} max={24} step={0.05} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label="Time of day" className="flow-scrub flex-1 min-w-[160px]" />
        </div>
      </div>

  );

  return (
    <div className="space-y-4">
      {full ? createPortal(stageEl, document.body) : stageEl}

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
