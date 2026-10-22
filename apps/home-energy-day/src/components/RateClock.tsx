import { useRef, useState } from 'react';
import { cn } from '@project/components/lib/utils';
import { NAVY, PERIOD_META, Period, hourLabel } from '../lib/sim';

/* ---------- geometry (clock angles run clockwise from midnight at the top) ---------- */
const C = 210; // centre of the 420 x 420 drawing
const R_OUT = 150;
const R_IN = 80;
const R_HUB = 80;
const R_LABEL = 174;
const polar = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
};
const pt = ([x, y]: [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const wedge = (h: number) => {
  const a = h * 15, b = (h + 1) * 15;
  return `M ${pt(polar(R_OUT, a))} A ${R_OUT} ${R_OUT} 0 0 1 ${pt(polar(R_OUT, b))} L ${pt(polar(R_IN, b))} A ${R_IN} ${R_IN} 0 0 0 ${pt(polar(R_IN, a))} Z`;
};
const arc = (r: number, a: number, b: number) => `M ${pt(polar(r, a))} A ${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(polar(r, b))}`;

/** Contiguous runs of hours marked `p` (a run that crosses midnight is joined up). */
function runsOf(hours: Period[], p: Period): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let h = 0; h <= 24; h++) {
    const on = h < 24 && hours[h] === p;
    if (on && start < 0) start = h;
    if (!on && start >= 0) { runs.push([start, h]); start = -1; }
  }
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === 24) {
    const last = runs.pop()!;
    runs[0] = [last[0], runs[0][1]];
  }
  return runs;
}
export const hoursText = (hours: Period[], p: Period) => runsOf(hours, p).map(([a, b]) => `${hourLabel(a)}–${hourLabel(b)}`).join(', ') || 'no hours set';

const rangeText = (h: number) => `${hourLabel(h)}–${hourLabel(h + 1)}`;

/**
 * The 24-hour rate clock: one wedge per hour of the day, coloured by the bracket it is billed in.
 * Give it `onMark` to make it paintable (tap or drag around the dial), `window` to ring a grid-charging window,
 * and `hand` (an hour, 0–24) to show a moving pointer.
 */
export function RateDial({ hours, flat, onMark, brush, window, hand, className, label = true }: {
  hours: Period[]; flat?: boolean; onMark?: (h: number) => void; brush?: Period;
  window?: { start: number; end: number }; hand?: number; className?: string; label?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const tap = useRef<{ x: number; y: number; h: number | null } | null>(null);
  const wedges = useRef<(SVGPathElement | null)[]>([]);
  const [hot, setHot] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);
  const editable = !!onMark;

  const hourAt = (e: { clientX: number; clientY: number }) => {
    const el = ref.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const sx = 420 / r.width;
    const dx = (e.clientX - (r.left + r.width / 2)) * sx;
    const dy = (e.clientY - (r.top + r.height / 2)) * sx;
    const dist = Math.hypot(dx, dy);
    if (dist < R_IN - 6 || dist > R_OUT + 14) return null;
    const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    return Math.min(23, Math.floor(deg / 15));
  };
  const probe = (e: React.PointerEvent) => {
    const h = hourAt(e);
    setHot(h);
    return h;
  };

  const hotP = hot !== null ? (flat ? 'flat' : hours[hot]) : null;
  const handDeg = hand === undefined ? null : ((hand % 24) + 24) % 24 * 15;
  const tip = handDeg === null ? null : polar(R_OUT + 2, handDeg);
  const root = handDeg === null ? null : polar(R_HUB - 2, handDeg);

  return (
    <svg ref={ref} viewBox="0 0 420 420" role={editable ? 'group' : 'img'}
      aria-label={editable ? 'Rate clock — choose a bracket, then tap or drag around the clock to mark its hours' : 'Rate clock showing which bracket each hour of the day is billed in'}
      className={cn('block w-full h-auto select-none', editable && 'touch-manipulation cursor-pointer', className)}
      // Fingers: a tap marks an hour, but a swipe that starts on the dial scrolls the page (it must never trap the scroll).
      // Mouse and pen: tap or drag around the dial to paint hours.
      onPointerDown={editable ? (e) => {
        if (e.pointerType === 'touch') { tap.current = { x: e.clientX, y: e.clientY, h: hourAt(e) }; return; }
        dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); const h = probe(e); if (h !== null) onMark!(h);
      } : undefined}
      onPointerMove={editable ? (e) => {
        if (e.pointerType === 'touch') {
          if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 8) tap.current = null;
          return;
        }
        const h = probe(e); if (dragging.current && h !== null) onMark!(h);
      } : undefined}
      onPointerUp={editable ? (e) => {
        if (e.pointerType === 'touch') { const t = tap.current; tap.current = null; if (t && t.h !== null) onMark!(t.h); return; }
        dragging.current = false;
      } : undefined}
      onPointerCancel={editable ? () => { dragging.current = false; tap.current = null; setHot(null); } : undefined}
      onPointerLeave={editable ? () => { if (!dragging.current) setHot(null); } : undefined}>
      {/* hard shadow under the dial */}
      <circle cx={C + 6} cy={C + 7} r={R_OUT + 1} fill={NAVY} opacity={0.18} />

      {Array.from({ length: 24 }, (_, h) => {
        const p: Period | 'flat' = flat ? 'flat' : hours[h];
        const isHot = hot === h;
        return (
          <path key={h} ref={(el) => { wedges.current[h] = el; }} d={wedge(h)} fill={PERIOD_META[p].color} stroke={NAVY} strokeWidth={2.5} strokeLinejoin="round"
            opacity={isHot ? 1 : 0.96} style={isHot ? { filter: 'brightness(1.12)' } : undefined}
            {...(editable ? {
              role: 'button', tabIndex: focus === h ? 0 : -1,
              'aria-label': `${rangeText(h)}: ${PERIOD_META[p].label}${brush ? `. Press Enter to mark as ${PERIOD_META[brush].label}` : ''}`,
              onFocus: () => setFocus(h),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onMark!(h); }
                else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  const n = (h + (e.key === 'ArrowRight' ? 1 : 23)) % 24;
                  setFocus(n); wedges.current[n]?.focus();
                }
              },
            } : {})} />
        );
      })}

      {/* hour spokes + the 3-hourly ticks */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = polar(R_OUT, i * 45), b = polar(R_OUT + 9, i * 45);
        return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={NAVY} strokeWidth={3} strokeLinecap="round" />;
      })}

      {/* grid-charging window ring */}
      {window && window.end > window.start && (
        <g>
          <path d={arc(R_OUT + 9, window.start * 15, window.end * 15)} fill="none" stroke={NAVY} strokeWidth={13} strokeLinecap="butt" />
          <path d={arc(R_OUT + 9, window.start * 15, window.end * 15)} fill="none" stroke="#ffc93c" strokeWidth={8} strokeLinecap="butt" />
        </g>
      )}

      {/* hour labels */}
      {label && Array.from({ length: 8 }, (_, i) => {
        const [x, y] = polar(R_LABEL + (window ? 6 : 0), i * 45);
        return <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={700} fill={NAVY} style={{ fontFamily: 'var(--font-mono)' }}>{hourLabel(i * 3)}</text>;
      })}

      {/* dark hub */}
      <circle cx={C} cy={C} r={R_HUB} fill={NAVY} />
      <circle cx={C} cy={C} r={R_HUB - 10} fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={1.5} strokeDasharray="2 5" />
      {hot !== null && hotP ? (
        <g textAnchor="middle" style={{ pointerEvents: 'none' }}>
          <text x={C} y={C - 4} fontSize={27} fontWeight={700} fill="#ffc93c" style={{ fontFamily: 'var(--font-display)' }}>{hourLabel(hot)}</text>
          <text x={C} y={C + 20} fontSize={11} fontWeight={700} fill={PERIOD_META[hotP].color} style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.12em' }}>{PERIOD_META[hotP].label.toUpperCase()}</text>
        </g>
      ) : (
        <g textAnchor="middle" style={{ pointerEvents: 'none' }}>
          <text x={C} y={C + 6} fontSize={40} fontWeight={700} fill="#ffc93c" style={{ fontFamily: 'var(--font-display)' }}>24hr</text>
          <text x={C} y={C + 26} fontSize={10.5} fontWeight={700} fill="#ffffff" style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.2em' }}>RATE CLOCK</text>
        </g>
      )}

      {/* moving hand */}
      {tip && root && (
        <g style={{ pointerEvents: 'none' }}>
          <line x1={root[0]} y1={root[1]} x2={tip[0]} y2={tip[1]} stroke={NAVY} strokeWidth={9} strokeLinecap="round" />
          <line x1={root[0]} y1={root[1]} x2={tip[0]} y2={tip[1]} stroke="#ffc93c" strokeWidth={4.5} strokeLinecap="round" />
          <circle cx={tip[0]} cy={tip[1]} r={9} fill="#ffc93c" stroke={NAVY} strokeWidth={3} />
        </g>
      )}
    </svg>
  );
}

const BRUSHES = ['peak', 'shoulder', 'offpeak'] as const;

/** Time-of-use hours as a rate clock. Pick a bracket, then tap or drag around the dial to mark the hours your retailer charges it. */
export default function RateClock({ hours, onChange, window }: { hours: Period[]; onChange: (h: Period[]) => void; window?: { start: number; end: number } }) {
  const [brush, setBrush] = useState<Period>('peak');
  const cur = useRef(hours);
  cur.current = hours;
  const mark = (h: number) => {
    if (cur.current[h] === brush) return;
    cur.current = cur.current.map((x, i) => (i === h ? brush : x));
    onChange(cur.current);
  };
  return (
    <div className="grid md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-5 md:gap-8 items-center">
      <div className="order-2 md:order-1 mx-auto w-full max-w-[360px]">
        <RateDial hours={hours} brush={brush} onMark={mark} window={window} />
        {window && <p className="text-xs text-muted-foreground mt-2 text-center"><i className="inline-block w-3 h-2 rounded-sm bg-[#ffc93c] border border-[#13204b] mr-1.5 align-middle" />Grid-charging window {hourLabel(window.start)}–{hourLabel(window.end)}</p>}
      </div>
      <div className="order-1 md:order-2">
        <p className="text-xs sm:text-sm text-muted-foreground mb-3">Choose a bracket, then tap or drag around the clock to mark the hours your retailer charges it.</p>
        <div className="grid grid-cols-3 md:grid-cols-1 gap-2">
          {BRUSHES.map((p) => (
            <button key={p} type="button" onClick={() => setBrush(p)} aria-pressed={brush === p}
              className={cn('rate-card text-left p-2.5 sm:p-3 md:flex md:items-center md:gap-4', brush === p && 'is-active')}>
              <span className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold md:w-28 shrink-0"><i className="inline-block w-3.5 h-3.5 rounded-full border-2 border-[#13204b]" style={{ background: PERIOD_META[p].color }} />{PERIOD_META[p].label}</span>
              <span className="block text-[11px] sm:text-xs text-muted-foreground leading-snug mt-1 md:mt-0 md:flex-1">{hoursText(hours, p)}</span>
              <span className="block text-[11px] sm:text-sm font-bold tnum mt-0.5 md:mt-0">{hours.filter((x) => x === p).length}h</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
