import { useMemo, useState } from 'react';
import { TrendingUp, AlertTriangle, Zap, ChevronDown, TrendingDown, HelpCircle } from 'lucide-react';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { calcBaselineCost, fmt$, LEGACY_FIT_THRESHOLD, TRANSITION_FIT } from '@/lib/energyCalc';
import { TariffData, ConsumptionData } from './CalculatorTypes';

interface Props { tariff: TariffData; consumption: ConsumptionData; name: string; onNext?: () => void; }

function cumulativeCost(years: number, daily: number, rPct: number) {
  const r = rPct / 100;
  if (r === 0) return daily * 365 * years;
  return daily * 365 * ((Math.pow(1 + r, years) - 1) / r);
}

function annualCostInYear(year: number, daily: number, rPct: number) {
  return daily * 365 * Math.pow(1 + rPct / 100, year - 1);
}

function fmtAxis(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${Math.round(v)}`;
}

const CHART_YEARS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25];

// Stacked bands: 3% base, then 1% increments up to 7%
const SEG_KEYS = ['seg3', 'seg43', 'seg54', 'seg65', 'seg76'] as const;
const SEG_COLORS = ['#f97316', '#3b82f6', '#eab308', '#22c55e', '#ec4899'];
const SEG_LABELS = ['3% (floor)', '+ 4%', '+ 5%', '+ 6%', '+ 7% (ceiling)'];

const RATE_OPTIONS = [
  { rate: 3,  label: '3%',  sub: 'Conservative' },
  { rate: 5,  label: '5%',  sub: 'Moderate growth' },
  { rate: 7,  label: '7%',  sub: 'Australian historical avg' },
  { rate: 10, label: '10%', sub: 'High — recent conditions' },
  { rate: 12, label: '12%', sub: 'Very high — supply pressure' },
];

function StatCard({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <div className="p-4 rounded-xl space-y-1"
      style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
      <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--text-2)' }}>{label}</p>
      <p className="text-2xl font-bold font-mono" style={{ color: color || 'white' }}>{value}</p>
      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>{sub}</p>
    </div>
  );
}

function ChartTooltip({ active, payload, label, userRate }: any) {
  if (!active || !payload?.length) return null;
  const cumAt3 = payload.find((p: any) => p.dataKey === 'seg3')?.value || 0;
  const total7 = SEG_KEYS.reduce((s, k) => s + (payload.find((p: any) => p.dataKey === k)?.value || 0), 0);
  const userVal = payload.find((p: any) => p.dataKey === 'userLine')?.value;
  const yr = label?.replace('Y', '');
  return (
    <div style={{ background: '#0d0d20', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 12, padding: '12px 16px', minWidth: 190 }}>
      <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, marginBottom: 8 }}>Year {yr} cumulative spend</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <Row color="#f97316" label="At 3% inflation" value={fmt$(cumAt3, 0)} />
        <Row color="#ec4899" label="At 7% inflation" value={fmt$(total7, 0)} />
        {userVal !== undefined && (
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 6, marginTop: 2 }}>
            <Row color="#00f0ff" label={`Your rate (${userRate}%)`} value={fmt$(userVal, 0)} bold />
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ color, label, value, bold }: { color: string; label: string; value: string; bold?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20 }}>
      <span style={{ fontSize: 11, color, fontWeight: bold ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'monospace', color: bold ? color : 'white' }}>{value}</span>
    </div>
  );
}

export default function Step5Results({ tariff, consumption, name }: Props) {
  // onNext is handled by the parent CalculatorPage via the image CTA
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [userRate, setUserRate] = useState<number | null>(null);
  const [showCustom, setShowCustom] = useState(false);
  const isLegacy = tariff.feedInTariff > LEGACY_FIT_THRESHOLD;

  const baseline = useMemo(() =>
    calcBaselineCost(
      consumption.dailyGridImport,
      consumption.peakPercent,
      consumption.shoulderPercent,
      tariff,
      consumption.hasSolar ? consumption.dailySolarExport : 0,
    ),
    [tariff, consumption]);

  const quarterlyCost = baseline * 91.25;
  const annualCost = baseline * 365;

  const breakdownRows = tariff.type === 'tou' ? [
    { label: `Peak — ${(consumption.dailyGridImport * consumption.peakPercent / 100).toFixed(1)} kWh @ $${tariff.peakRate.toFixed(4)}/kWh`, cost: consumption.dailyGridImport * consumption.peakPercent / 100 * tariff.peakRate, color: '#ef4444' },
    { label: `Shoulder — ${(consumption.dailyGridImport * consumption.shoulderPercent / 100).toFixed(1)} kWh @ $${tariff.shoulderRate.toFixed(4)}/kWh`, cost: consumption.dailyGridImport * consumption.shoulderPercent / 100 * tariff.shoulderRate, color: '#eab308' },
    { label: `Off-Peak — ${(consumption.dailyGridImport * (100 - consumption.peakPercent - consumption.shoulderPercent) / 100).toFixed(1)} kWh @ $${tariff.offPeakRate.toFixed(4)}/kWh`, cost: consumption.dailyGridImport * (100 - consumption.peakPercent - consumption.shoulderPercent) / 100 * tariff.offPeakRate, color: '#3b82f6' },
    { label: '⚡ Daily supply charge', cost: tariff.dailySupplyCharge, color: '#888' },
  ] : [
    { label: `Usage — ${consumption.dailyGridImport.toFixed(1)} kWh @ $${tariff.flatRate.toFixed(4)}/kWh`, cost: consumption.dailyGridImport * tariff.flatRate, color: '#60a5fa' },
    { label: '⚡ Daily supply charge', cost: tariff.dailySupplyCharge, color: '#888' },
  ];

  const chartData = useMemo(() => CHART_YEARS.map(yr => {
    const c = (r: number) => cumulativeCost(yr, baseline, r);
    const c3 = c(3), c4 = c(4), c5 = c(5), c6 = c(6), c7 = c(7);
    return {
      year: `Y${yr}`,
      seg3: c3,
      seg43: c4 - c3,
      seg54: c5 - c4,
      seg65: c6 - c5,
      seg76: c7 - c6,
      userLine: userRate !== null ? c(userRate) : undefined,
    };
  }), [baseline, userRate]);

  const milestones = [5, 10, 25].map(yrs => ({
    years: yrs,
    cum: userRate !== null ? cumulativeCost(yrs, baseline, userRate) : null,
    annual: userRate !== null ? annualCostInYear(yrs, baseline, userRate) : null,
    color: yrs === 5 ? '#f97316' : yrs === 10 ? '#ef4444' : '#dc2626',
    bg: yrs === 5 ? 'rgba(249,115,22,0.06)' : yrs === 10 ? 'rgba(239,68,68,0.06)' : 'rgba(220,38,38,0.08)',
    border: yrs === 5 ? 'rgba(249,115,22,0.2)' : yrs === 10 ? 'rgba(239,68,68,0.2)' : 'rgba(220,38,38,0.3)',
  }));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(226,255,49,0.1)', border: '1px solid rgba(226,255,49,0.2)' }}>
          <TrendingUp size={18} style={{ color: 'var(--c-yellow)' }} />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">
            {name ? `${name.split(' ')[0]}'s Current Costs` : 'Current Energy Costs'}
          </h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
            What you're spending now — and what inaction will cost
          </p>
        </div>
      </div>

      {/* Legacy FIT warning */}
      {isLegacy && (
        <div className="flex items-start gap-3 p-4 rounded-xl"
          style={{ background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.25)' }}>
          <AlertTriangle size={16} style={{ color: '#eab308', flexShrink: 0, marginTop: 2 }} />
          <div>
            <p className="text-sm font-semibold text-white">Legacy feed-in tariff detected</p>
            <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
              Your FIT of ${tariff.feedInTariff.toFixed(2)}/kWh exceeds ${LEGACY_FIT_THRESHOLD.toFixed(2)}.
              Any system change results in loss of this rate — scenarios on the next page use the transition FIT of ${TRANSITION_FIT.toFixed(2)}/kWh.
            </p>
          </div>
        </div>
      )}

      {/* Current cost summary */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--c-yellow)' }}>
            $ What You Pay Now
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard label="Per Day" value={fmt$(baseline, 2)} sub="incl. supply charge" color="var(--c-yellow)" />
          <StatCard label="Per Quarter" value={fmt$(quarterlyCost, 0)} sub="91.25 days (typical billing)" color="var(--c-cyan)" />
          <StatCard label="Per Year" value={fmt$(annualCost, 0)} sub="365 days" color="#f97316" />
        </div>
      </div>

      {/* Cost breakdown (collapsible) */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <button
          className="w-full flex items-center justify-between px-5 py-3.5 text-left"
          onClick={() => setShowBreakdown(v => !v)}>
          <div className="flex items-center gap-2">
            <Zap size={13} style={{ color: 'var(--text-2)' }} />
            <span className="text-sm font-semibold text-white">Daily Cost Breakdown</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-mono font-bold" style={{ color: 'var(--c-yellow)' }}>{fmt$(baseline, 2)}/day</span>
            <ChevronDown size={14} style={{ color: 'var(--text-2)', transform: showBreakdown ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
          </div>
        </button>
        {showBreakdown && (
          <div className="border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
            {breakdownRows.map((row, i) => (
              <div key={i} className="flex items-center justify-between px-5 py-3 border-b last:border-0"
                style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: row.color }} />
                  <span className="text-sm" style={{ color: 'rgba(255,255,255,0.75)' }}>{row.label}</span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-mono font-semibold text-white">{fmt$(row.cost, 2)}</span>
                  <span className="text-xs font-mono ml-2" style={{ color: 'rgba(255,255,255,0.3)' }}>{fmt$(row.cost * 91.25, 0)}/qtr</span>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between px-5 py-3.5" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <span className="text-sm font-semibold text-white">Total daily net cost</span>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono" style={{ color: 'rgba(255,255,255,0.4)' }}>{fmt$(quarterlyCost, 0)}/qtr</span>
                <span className="text-sm font-mono font-bold" style={{ color: 'var(--c-yellow)' }}>{fmt$(baseline, 2)}/day</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Cost of Inaction ── */}
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <TrendingDown size={15} style={{ color: '#ef4444' }} />
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: '#ef4444' }}>
            Cost of Inaction
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
        </div>

        <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
          With no solar or battery, your electricity spend grows every year as prices rise.
          The chart shows the <span className="font-semibold text-white">cumulative spend range</span> across
          3–7% annual inflation scenarios (coloured bands). Answer the question below to overlay your personal projection.
        </p>

        {/* ── QUESTION ── */}
        <div className="rounded-2xl p-5 space-y-4"
          style={{
            background: 'rgba(0,240,255,0.03)',
            border: `2px solid ${userRate !== null ? 'rgba(0,240,255,0.2)' : 'rgba(0,240,255,0.45)'}`,
            boxShadow: userRate === null ? '0 0 28px rgba(0,240,255,0.06)' : 'none',
          }}>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
              style={{ background: 'rgba(0,240,255,0.12)', border: '1px solid rgba(0,240,255,0.3)' }}>
              <HelpCircle size={15} style={{ color: 'var(--c-cyan)' }} />
            </div>
            <div className="flex-1">
              <p className="text-base font-bold text-white leading-snug">
                At what annual rate do you expect electricity prices to rise?
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
                Australian electricity prices rose 7–10% p.a. over the past decade. Your answer draws a personalised
                projection line on the chart below.
              </p>
            </div>
            {userRate !== null && !showCustom && (
              <span className="flex-shrink-0 text-xs px-2.5 py-1 rounded-full font-bold"
                style={{ background: 'rgba(0,240,255,0.15)', color: 'var(--c-cyan)', whiteSpace: 'nowrap' }}>
                ✓ {userRate}% selected
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {RATE_OPTIONS.map(opt => {
              const active = userRate === opt.rate && !showCustom;
              return (
                <button key={opt.rate}
                  onClick={() => { setUserRate(opt.rate); setShowCustom(false); }}
                  className="p-3 rounded-xl text-left transition-all"
                  style={{
                    background: active ? 'rgba(0,240,255,0.1)' : 'rgba(255,255,255,0.04)',
                    border: `2px solid ${active ? 'rgba(0,240,255,0.45)' : 'rgba(255,255,255,0.07)'}`,
                  }}>
                  <p className="text-base font-black" style={{ color: active ? 'var(--c-cyan)' : 'white' }}>
                    {opt.label}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: active ? 'rgba(0,240,255,0.7)' : 'rgba(255,255,255,0.4)' }}>
                    {opt.sub}
                  </p>
                </button>
              );
            })}
            <button
              onClick={() => setShowCustom(s => !s)}
              className="p-3 rounded-xl text-left transition-all col-span-2 sm:col-span-1"
              style={{
                background: showCustom ? 'rgba(226,255,49,0.08)' : 'rgba(255,255,255,0.04)',
                border: `2px solid ${showCustom ? 'rgba(226,255,49,0.35)' : 'rgba(255,255,255,0.07)'}`,
              }}>
              <p className="text-base font-black" style={{ color: showCustom ? 'var(--c-yellow)' : 'white' }}>
                Custom
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>Enter your own %</p>
            </button>
          </div>

          {showCustom && (
            <div className="flex items-center rounded-xl overflow-hidden"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(226,255,49,0.35)' }}>
              <input
                type="number" min={0} max={25} step={0.5} placeholder="e.g. 8.5"
                onFocus={e => e.target.select()}
                onChange={e => { const v = parseFloat(e.target.value); if (v > 0 && v <= 25) setUserRate(v); }}
                className="flex-1 px-4 py-3 text-base text-white bg-transparent outline-none font-mono font-bold"
              />
              <span className="px-4 py-3 text-sm font-semibold border-l"
                style={{ color: 'var(--c-yellow)', borderColor: 'rgba(255,255,255,0.1)' }}>% per year</span>
            </div>
          )}

          {userRate === null && (
            <p className="text-xs font-semibold text-center" style={{ color: 'rgba(0,240,255,0.5)' }}>
              ↑ Select a rate to activate your personalised projection line
            </p>
          )}
        </div>

        {/* Chart */}
        <div className="rounded-xl overflow-hidden"
          style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="px-5 pt-4 pb-1 flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-white">Cumulative Electricity Spend — No Action</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                Stacked bands = 3–7% inflation range · Years 1–25
              </p>
            </div>
            {userRate === null && (
              <p className="text-xs flex-shrink-0 mt-1" style={{ color: 'rgba(0,240,255,0.55)' }}>
                ← Answer question to see your line
              </p>
            )}
          </div>

          <ResponsiveContainer width="100%" height={290}>
            <ComposedChart data={chartData} margin={{ top: 16, right: 16, bottom: 4, left: 0 }}
              barCategoryGap="18%">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="year"
                tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 9.5 }}
                tickLine={false} axisLine={false} />
              <YAxis tickFormatter={fmtAxis}
                tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 9.5 }}
                tickLine={false} axisLine={false} width={52} />
              <Tooltip
                content={(props) => <ChartTooltip {...props} userRate={userRate} />}
                cursor={{ fill: 'rgba(255,255,255,0.03)' }} />

              <Bar dataKey="seg3"  stackId="a" fill={SEG_COLORS[0]} opacity={0.85} />
              <Bar dataKey="seg43" stackId="a" fill={SEG_COLORS[1]} opacity={0.85} />
              <Bar dataKey="seg54" stackId="a" fill={SEG_COLORS[2]} opacity={0.85} />
              <Bar dataKey="seg65" stackId="a" fill={SEG_COLORS[3]} opacity={0.85} />
              <Bar dataKey="seg76" stackId="a" fill={SEG_COLORS[4]} opacity={0.85} radius={[3, 3, 0, 0]} />

              {userRate !== null && (
                <Line type="monotone" dataKey="userLine"
                  stroke="#00f0ff" strokeWidth={3}
                  dot={false}
                  strokeDasharray={userRate <= 7 ? '5 3' : undefined}
                  name={`Your rate (${userRate}%)`} />
              )}
            </ComposedChart>
          </ResponsiveContainer>

          {/* Legend */}
          <div className="px-3 sm:px-5 pb-4 flex flex-wrap gap-x-3 sm:gap-x-4 gap-y-2 border-t mt-1"
            style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
            <p className="w-full text-xs pt-3 font-semibold" style={{ color: 'var(--text-2)' }}>Inflation bands:</p>
            {SEG_KEYS.map((k, i) => (
              <div key={k} className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block flex-shrink-0" style={{ background: SEG_COLORS[i] }} />
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>{SEG_LABELS[i]}</span>
              </div>
            ))}
            {userRate !== null && (
              <div className="flex items-center gap-1.5">
                <div className="flex-shrink-0" style={{ width: 22, height: 3, background: '#00f0ff', borderRadius: 2 }} />
                <span className="text-xs font-bold" style={{ color: '#00f0ff' }}>
                  Your rate — {userRate}% p.a.
                  {userRate > 7 ? ' (above range — no action is costly)' : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Milestone cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          {milestones.map(m => (
            <div key={m.years} className="rounded-xl p-4 space-y-3"
              style={{ background: m.bg, border: `1px solid ${m.border}` }}>
              <p className="text-sm font-bold text-white">{m.years} Year Exposure</p>
              {m.cum !== null ? (
                <>
                  <div>
                    <p className="text-xs uppercase tracking-widest font-semibold mb-1"
                      style={{ color: 'rgba(255,255,255,0.4)' }}>Cumulative spend</p>
                    <p className="text-2xl font-mono font-bold" style={{ color: m.color }}>
                      {fmt$(m.cum, 0)}
                    </p>
                  </div>
                  <div className="pt-2 border-t" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                    <p className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
                      Annual bill in year {m.years}
                    </p>
                    <p className="text-base font-mono font-semibold text-white">{fmt$(m.annual!, 0)}/yr</p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      Quarterly: <span className="font-mono text-white">{fmt$(m.annual! / 4, 0)}</span>
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center py-6">
                  <p className="text-xs text-center" style={{ color: 'rgba(255,255,255,0.28)' }}>
                    Select your expected<br />inflation rate above
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="text-xs leading-relaxed px-1" style={{ color: 'rgba(255,255,255,0.3)' }}>
          <span className="font-semibold" style={{ color: 'rgba(255,255,255,0.45)' }}>Note: </span>
          Assumes constant daily consumption and a fixed annual escalation rate. Actual costs vary with usage,
          policy, and market conditions. Grid electricity cost only — no solar or battery credits applied.
        </p>
      </div>
    </div>
  );
}
