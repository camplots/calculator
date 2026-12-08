import { getTariffPeriod, TariffConfig } from '@/lib/energyCalc';

interface Props {
  tariff: TariffConfig;
}

const CX = 150, CY = 150;
const OUTER_R = 105, INNER_R = 58;
const LABEL_R = 124;
const DEG_PER_HOUR = 360 / 24;

const PERIOD_COLORS = {
  peak:    { fill: 'rgba(239,68,68,0.75)',   stroke: '#ef4444' },
  shoulder:{ fill: 'rgba(234,179,8,0.70)',   stroke: '#eab308' },
  offpeak: { fill: 'rgba(59,130,246,0.55)',   stroke: '#3b82f6' },
};

const LABEL_HOURS = [0, 3, 6, 9, 12, 15, 18, 21];
const LABEL_TEXT: Record<number, string> = {
  0: '12am', 3: '3am', 6: '6am', 9: '9am',
  12: '12pm', 15: '3pm', 18: '6pm', 21: '9pm',
};

function polarToCartesian(r: number, angleDeg: number) {
  const rad = (angleDeg - 90) * Math.PI / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}

function arcPath(innerR: number, outerR: number, startDeg: number, endDeg: number): string {
  const gap = 0.6;
  const s = startDeg + gap, e = endDeg - gap;
  const largeArc = e - s > 180 ? 1 : 0;
  const p1 = polarToCartesian(outerR, s);
  const p2 = polarToCartesian(outerR, e);
  const p3 = polarToCartesian(innerR, e);
  const p4 = polarToCartesian(innerR, s);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function textAnchor(angleDeg: number): string {
  if (angleDeg === 0 || angleDeg === 180) return 'middle';
  return angleDeg < 180 ? 'start' : 'end';
}

export default function TouClockFace({ tariff }: Props) {
  const periods = Array.from({ length: 24 }, (_, h) => getTariffPeriod(h, tariff));
  const peakCount = periods.filter(p => p === 'peak').length;
  const shoulderCount = periods.filter(p => p === 'shoulder').length;
  const offCount = 24 - peakCount - shoulderCount;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
        24-Hour Rate Period Clock
      </p>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* Clock SVG */}
        <svg viewBox="0 0 300 300" width="260" height="260" className="flex-shrink-0">
          {/* Outer ring background */}
          <circle cx={CX} cy={CY} r={OUTER_R + 8} fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

          {/* Coloured arc segments — one per hour */}
          {Array.from({ length: 24 }, (_, h) => {
            const period = periods[h];
            const c = PERIOD_COLORS[period];
            return (
              <path
                key={h}
                d={arcPath(INNER_R, OUTER_R, h * DEG_PER_HOUR, (h + 1) * DEG_PER_HOUR)}
                fill={c.fill}
                stroke={c.stroke}
                strokeWidth="0.5"
              />
            );
          })}

          {/* Tick marks at each hour boundary */}
          {Array.from({ length: 24 }, (_, h) => {
            const angle = h * DEG_PER_HOUR;
            const isMajor = h % 3 === 0;
            const p1 = polarToCartesian(OUTER_R + 1, angle);
            const p2 = polarToCartesian(OUTER_R + (isMajor ? 8 : 5), angle);
            return (
              <line key={h} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                stroke={isMajor ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)'}
                strokeWidth={isMajor ? 1.5 : 1} />
            );
          })}

          {/* Hour labels at every 3 hours */}
          {LABEL_HOURS.map(h => {
            const angle = h * DEG_PER_HOUR;
            const pos = polarToCartesian(LABEL_R, angle);
            const anchor = textAnchor(angle);
            // Nudge top/bottom vertically for readability
            const dy = angle === 0 ? 0 : angle === 180 ? 4 : 4;
            return (
              <text key={h}
                x={pos.x} y={pos.y + dy}
                fontSize="9.5" textAnchor={anchor}
                dominantBaseline={angle === 0 ? 'auto' : 'middle'}
                fill="rgba(255,255,255,0.55)" fontWeight="600">
                {LABEL_TEXT[h]}
              </text>
            );
          })}

          {/* Center disc */}
          <circle cx={CX} cy={CY} r={INNER_R - 2} fill="#09091a" />
          <circle cx={CX} cy={CY} r={INNER_R - 2} fill="rgba(255,255,255,0.02)" />

          {/* Center content */}
          <text x={CX} y={CY - 18} textAnchor="middle" fontSize="8.5"
            fill="rgba(255,255,255,0.3)" letterSpacing="2" fontWeight="600">
            {tariff.type === 'tou' ? 'TIME OF USE' : 'FLAT RATE'}
          </text>

          {/* Period hour counts */}
          <g>
            <circle cx={CX - 24} cy={CY + 2} r={4} fill="#ef4444" />
            <text x={CX - 16} y={CY + 6} fontSize="10" fill="rgba(255,255,255,0.65)" fontWeight="700">
              {peakCount}h
            </text>
          </g>
          <g>
            <circle cx={CX + 8} cy={CY + 2} r={4} fill="#eab308" />
            <text x={CX + 16} y={CY + 6} fontSize="10" fill="rgba(255,255,255,0.65)" fontWeight="700">
              {shoulderCount}h
            </text>
          </g>
          <g>
            <circle cx={CX - 8} cy={CY + 18} r={4} fill="#3b82f6" />
            <text x={CX} y={CY + 22} fontSize="10" fill="rgba(255,255,255,0.65)" fontWeight="700">
              {offCount}h
            </text>
          </g>

          {/* Centre dot */}
          <circle cx={CX} cy={CY} r={3} fill="rgba(255,255,255,0.2)" />
        </svg>

        {/* Legend + period detail */}
        <div className="space-y-3 text-sm">
          {[
            { label: 'Peak', count: peakCount, color: '#ef4444', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.25)' },
            { label: 'Shoulder', count: shoulderCount, color: '#eab308', bg: 'rgba(234,179,8,0.10)', border: 'rgba(234,179,8,0.25)' },
            { label: 'Off-Peak', count: offCount, color: '#3b82f6', bg: 'rgba(59,130,246,0.08)', border: 'rgba(59,130,246,0.2)' },
          ].map(item => (
            <div key={item.label}
              className="flex items-center gap-3 px-3 py-2 rounded-lg"
              style={{ background: item.bg, border: `1px solid ${item.border}` }}>
              <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: item.color }} />
              <div>
                <p className="text-xs font-semibold text-white">{item.label}</p>
                <p className="text-xs" style={{ color: 'var(--text-2)' }}>{item.count} hours/day</p>
              </div>
            </div>
          ))}
          <p className="text-xs px-1" style={{ color: 'rgba(255,255,255,0.25)' }}>
            Hover clock segments to inspect periods
          </p>
        </div>
      </div>
    </div>
  );
}
