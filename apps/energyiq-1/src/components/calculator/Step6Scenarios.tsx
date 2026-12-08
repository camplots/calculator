import { useMemo, useState } from 'react';
import {
  Zap, Battery, Info, ChevronDown, RefreshCw, Home,
} from 'lucide-react';
import SolutionExtras from './SolutionExtras';
import {
  calcBaselineCost, calcScenario, fmt$, ScenarioResult,
  generateCombinations, SOLAR_PEAK_HOURS, LEGACY_FIT_THRESHOLD,
  CAPITAL_IMPROVEMENT_FACTOR, TRANSITION_FIT, SMARTSHIFT_CAP,
  SUNGROW_SIZES, SIGENERGY_SIZES, GRID_BIDIR_RATE,
} from '@/lib/energyCalc';
import { TariffData, ConsumptionData } from './CalculatorTypes';

const HOUSE_IMAGE =
  'https://images.fillout.com/orgid-875502/flowpublicid-dkgbvv8e9n/widgetid-default/q7KuwJmxH6GyrU6VHtBKJB/pasted-image-1778960411018-oo5qsqgf.png';

interface Props {
  tariff: TariffData;
  consumption: ConsumptionData;
  name: string;
  solutionPage: number; // 1 = current plan, 2 = smartshift plan, 3 = full breakdown
}

type SortKey = 'payback' | 'savings' | 'selfSuff';

const SECTION_META = {
  solar:    { label: 'Solar Only',                    icon: '☀️', color: '#eab308', border: 'rgba(234,179,8,0.25)',   bg: 'rgba(234,179,8,0.05)' },
  sungrow:  { label: 'Solar + Sungrow Battery',       icon: '🔋', color: '#22c55e', border: 'rgba(34,197,94,0.25)',   bg: 'rgba(34,197,94,0.05)' },
  sigenergy:{ label: 'Solar + Sigenergy Battery',     icon: '⚡', color: '#00f0ff', border: 'rgba(0,240,255,0.25)',   bg: 'rgba(0,240,255,0.05)' },
  retrofit: { label: 'Battery Retrofit (Existing Solar)', icon: '🏠', color: '#f97316', border: 'rgba(249,115,22,0.25)', bg: 'rgba(249,115,22,0.05)' },
};

// ── Helpers ──────────────────────────────────────────────────

function paybackColor(yrs: number | null) {
  if (!yrs) return '#ef4444';
  if (yrs <= 6) return '#22c55e';
  if (yrs <= 10) return '#eab308';
  return '#f97316';
}

interface TopPick { result: ScenarioResult; category: string; icon: string; highlight: string; }

function getTopFour(bySection: Record<string, ScenarioResult[]>): TopPick[] {
  const all = [
    ...(bySection.solar ?? []),
    ...(bySection.sungrow ?? []),
    ...(bySection.sigenergy ?? []),
    ...(bySection.retrofit ?? []),
  ].filter(r => r.year1Savings > 0);

  const used = new Set<string>();
  function pickBest(sorted: ScenarioResult[]): ScenarioResult | null {
    const pick = sorted.find(r => !used.has(r.name));
    if (pick) used.add(pick.name);
    return pick ?? null;
  }

  const fastestPayback = pickBest([...all].sort((a, b) => (a.paybackYears ?? 999) - (b.paybackYears ?? 999)));
  const best10yr      = pickBest([...all].sort((a, b) => b.netReturn10yr - a.netReturn10yr));
  const bestSavings   = pickBest([...all].sort((a, b) => b.year1Savings - a.year1Savings));
  const mostSelfSuff  = pickBest([...all].sort((a, b) => b.selfSufficiencyPct - a.selfSufficiencyPct));

  const picks: TopPick[] = [];
  if (fastestPayback) picks.push({ result: fastestPayback, category: 'Fastest Break-Even',   icon: '⚡', highlight: fastestPayback.paybackYears ? `${fastestPayback.paybackYears} yr payback` : 'N/A' });
  if (best10yr)       picks.push({ result: best10yr,       category: 'Best 10-Year Return',   icon: '📈', highlight: (best10yr.netReturn10yr >= 0 ? '+' : '') + fmt$(best10yr.netReturn10yr, 0) });
  if (bestSavings)    picks.push({ result: bestSavings,    category: 'Best Year 1 Savings',   icon: '💰', highlight: '+' + fmt$(Math.round(bestSavings.year1Savings), 0) });
  if (mostSelfSuff)   picks.push({ result: mostSelfSuff,   category: 'Most Self-Sufficient',  icon: '🏠', highlight: Math.round(mostSelfSuff.selfSufficiencyPct) + '%' });
  return picks;
}

// ── Sub-components ────────────────────────────────────────────

function SelfSuffRing({ pct, size = 52 }: { pct: number; size?: number }) {
  const r = size * 0.38, circ = 2 * Math.PI * r;
  const dash = (Math.min(Math.max(pct, 0), 100) / 100) * circ;
  const color = pct >= 80 ? '#22c55e' : pct >= 55 ? '#00f0ff' : '#eab308';
  const sw = size * 0.1;
  const cx = size / 2;
  return (
    <div className="relative flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={cx} cy={cx} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={sw} />
        <circle cx={cx} cy={cx} r={r} fill="none" stroke={color} strokeWidth={sw}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${cx} ${cx})`} />
      </svg>
      <div className="absolute text-center">
        <p style={{ fontSize: size * 0.2, fontWeight: 700, color: 'white', lineHeight: 1 }}>{Math.round(pct)}%</p>
        <p style={{ fontSize: size * 0.12, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 1 }}>suff</p>
      </div>
    </div>
  );
}

function SolutionCard({ result, category, icon, highlight }: {
  result: ScenarioResult; category: string; icon: string; highlight: string;
}) {
  const isSolarOnly = result.batteryKwh === 0;
  const ac = isSolarOnly ? '#eab308' : '#22c55e';
  const border = isSolarOnly ? 'rgba(234,179,8,0.28)' : 'rgba(34,197,94,0.28)';
  const bg = isSolarOnly ? 'rgba(234,179,8,0.05)' : 'rgba(34,197,94,0.04)';

  const panelLabel = result.panelCount > 0
    ? `${result.panelCount}p · ${result.solarKw.toFixed(1)} kW`
    : result.isRetrofit ? 'Existing solar' : '—';
  const battLabel = result.batteryKwh > 0
    ? `${result.batteryBrand === 'sungrow' ? 'Sungrow' : 'Sigenergy'} ${result.batteryKwh} kWh`
    : null;

  return (
    <div className="rounded-xl p-3.5 flex flex-col gap-2.5" style={{ background: bg, border: `1px solid ${border}` }}>
      {/* Category badge */}
      <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg w-fit"
        style={{ background: 'rgba(226,255,49,0.09)', border: '1px solid rgba(226,255,49,0.18)' }}>
        <span style={{ fontSize: 11 }}>{icon}</span>
        <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--c-yellow)' }}>
          {category}
        </span>
      </div>

      {/* Type */}
      <div className="flex items-center gap-1.5">
        <span style={{ fontSize: 14 }}>{isSolarOnly ? '☀️' : '🔋'}</span>
        <span className="text-xs font-bold" style={{ color: ac }}>
          {isSolarOnly ? 'Solar Only' : 'Solar + Battery'}
        </span>
      </div>

      {/* Year 1 Savings */}
      <div>
        <p style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'rgba(255,255,255,0.4)', marginBottom: 3 }}>
          Year 1 Savings
        </p>
        <p className="font-black leading-none" style={{ fontSize: 22, color: result.year1Savings > 0 ? '#86efac' : '#f87171' }}>
          {result.year1Savings > 0 ? '+' : ''}{fmt$(Math.round(result.year1Savings), 0)}
        </p>
      </div>

      {/* Self-suff ring + payback */}
      <div className="flex items-center gap-3">
        <SelfSuffRing pct={result.selfSufficiencyPct} size={52} />
        <div className="space-y-1.5">
          <div>
            <p style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.4)' }}>Payback</p>
            <p className="font-mono font-bold text-sm" style={{ color: paybackColor(result.paybackYears) }}>
              {result.paybackYears ? `${result.paybackYears} yrs` : 'N/A'}
            </p>
          </div>
        </div>
      </div>

      {/* System spec — panel count only, battery details withheld */}
      <div className="pt-2 border-t" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
        <p style={{ fontSize: 10, fontFamily: 'monospace', color: 'rgba(255,255,255,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>⚡ {panelLabel}</p>
      </div>
    </div>
  );
}

// Pages 1 & 2 shared layout
function SolutionPageView({
  heading, planLabel, badge, badgeColor, picks, note,
}: {
  heading: string; planLabel: string; badge: string; badgeColor: string;
  picks: TopPick[]; note?: string;
}) {
  return (
    <div className="space-y-5">
      {/* Hero header */}
      <div className="relative rounded-2xl overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-3 p-5 pr-2">
          <div className="flex-1 min-w-0">
            <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full mb-3"
              style={{ background: `${badgeColor}22`, color: badgeColor, border: `1px solid ${badgeColor}55` }}>
              {badge}
            </span>
            <h2 className="text-lg font-bold text-white leading-snug">{heading}</h2>
            <p className="text-sm font-semibold mt-1" style={{ color: badgeColor }}>{planLabel}</p>
          </div>
          <img src={HOUSE_IMAGE} alt="Home energy system"
            style={{ width: 100, height: 100, objectFit: 'contain', flexShrink: 0 }} />
        </div>
      </div>

      {/* 2×2 grid of solution cards */}
      {picks.length > 0 ? (
        <div className="grid grid-cols-2 gap-3">
          {picks.map((pick, i) => (
            <SolutionCard key={i} result={pick.result} category={pick.category} icon={pick.icon} highlight={pick.highlight} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl p-8 text-center"
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="text-sm font-medium text-white">No positive-savings solutions found</p>
          <p className="text-xs mt-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>
            Try adjusting your consumption or tariff inputs.
          </p>
        </div>
      )}

      {note && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl"
          style={{ background: 'rgba(234,179,8,0.06)', border: '1px solid rgba(234,179,8,0.2)' }}>
          <Info size={14} style={{ color: '#eab308', flexShrink: 0, marginTop: 1 }} />
          <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>{note}</p>
        </div>
      )}
    </div>
  );
}

// ── Page 3: Full breakdown ───────────────────────────────────

function PaybackBadge({ years }: { years: number | null }) {
  const color = paybackColor(years);
  return (
    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full"
      style={{ background: `${color}20`, color }}>
      {years ? `${years}yr` : 'N/A'}
    </span>
  );
}

function ComboRow({ result, baseline, rank }: { result: ScenarioResult; baseline: number; rank?: number }) {
  const [open, setOpen] = useState(false);
  const savings = (baseline - result.dailyCost) * 365;
  const isPositive = savings > 0;
  const panelLabel = result.panelCount > 0
    ? `${result.panelCount}p · ${result.solarKw.toFixed(2)} kW`
    : result.isRetrofit ? 'Existing solar' : '—';
  const battLabel = result.batteryKwh > 0
    ? `${result.batteryBrand === 'sungrow' ? 'Sungrow' : 'Sigenergy'} ${result.batteryKwh} kWh`
    : '—';

  return (
    <>
      {/* Desktop row */}
      <div className="hidden sm:grid items-center gap-2 px-3 py-2 cursor-pointer hover:bg-white/[0.03] transition-all"
        style={{ gridTemplateColumns: '2fr 1.6fr 1.1fr 0.9fr 28px' }}
        onClick={() => setOpen(v => !v)}>
        <div className="flex items-center gap-2 min-w-0">
          {rank && (
            <span className="text-[10px] font-bold w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center"
              style={{ background: rank <= 3 ? 'rgba(226,255,49,0.2)' : 'rgba(255,255,255,0.06)', color: rank <= 3 ? 'var(--c-yellow)' : 'rgba(255,255,255,0.3)' }}>
              {rank}
            </span>
          )}
          <span className="text-xs font-mono text-white truncate">{panelLabel}</span>
        </div>
        <span className="text-xs font-mono truncate"
          style={{ color: result.batteryKwh > 0 ? (result.batteryBrand === 'sungrow' ? '#22c55e' : '#00f0ff') : 'var(--text-2)' }}>
          {battLabel}
        </span>
        <span className="text-xs font-mono text-right font-semibold"
          style={{ color: isPositive ? '#86efac' : '#f87171' }}>
          {isPositive ? '+' : ''}{fmt$(savings, 0)}/yr
        </span>
        <div className="flex justify-center"><PaybackBadge years={result.paybackYears} /></div>
        <ChevronDown size={12} style={{ color: 'rgba(255,255,255,0.3)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </div>

      {/* Mobile row */}
      <div className="sm:hidden px-3 py-2.5 cursor-pointer active:bg-white/[0.03] transition-all"
        onClick={() => setOpen(v => !v)}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {rank && (
              <span className="text-[10px] font-bold w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center"
                style={{ background: rank <= 3 ? 'rgba(226,255,49,0.2)' : 'rgba(255,255,255,0.06)', color: rank <= 3 ? 'var(--c-yellow)' : 'rgba(255,255,255,0.3)' }}>
                {rank}
              </span>
            )}
            <div className="min-w-0">
              <span className="text-xs font-mono text-white block truncate">{panelLabel}</span>
              <span className="text-[10px] font-mono block truncate"
                style={{ color: result.batteryKwh > 0 ? (result.batteryBrand === 'sungrow' ? '#22c55e' : '#00f0ff') : 'var(--text-2)' }}>
                {battLabel}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="text-right">
              <span className="text-xs font-mono font-semibold block"
                style={{ color: isPositive ? '#86efac' : '#f87171' }}>
                {isPositive ? '+' : ''}{fmt$(savings, 0)}/yr
              </span>
              <PaybackBadge years={result.paybackYears} />
            </div>
            <ChevronDown size={12} style={{ color: 'rgba(255,255,255,0.3)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          </div>
        </div>
      </div>

      {open && (
        <div className="px-3 pb-3 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
            {[
              { label: 'Year 1 savings', value: fmt$(result.year1Savings, 0), color: isPositive ? '#86efac' : '#f87171' },
              { label: '10yr return', value: (result.netReturn10yr >= 0 ? '+' : '') + fmt$(result.netReturn10yr, 0), color: result.netReturn10yr >= 0 ? '#22c55e' : '#ef4444' },
              { label: 'Self-suff.', value: `${Math.round(result.selfSufficiencyPct)}%`, color: 'var(--c-cyan)' },
              { label: 'Daily new cost', value: fmt$(result.dailyCost, 2) + '/day' },
              { label: 'Annual new cost', value: fmt$(result.annualCost, 0) + '/yr' },
              { label: 'Prop. value add', value: '+' + fmt$(result.propertyValueAdd, 0), color: 'var(--c-yellow)' },
              { label: 'Adj. payback', value: result.adjustedPaybackYears ? `${result.adjustedPaybackYears} yrs` : 'N/A', color: '#f97316' },
            ].map((m, i) => (
              <div key={i} className="p-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>{m.label}</p>
                <p className="text-xs font-mono font-semibold mt-0.5" style={{ color: m.color || 'white' }}>{m.value}</p>
              </div>
            ))}
          </div>
          {result.isLegacyFIT && (
            <p className="text-[10px] mt-2 px-1" style={{ color: '#fde68a' }}>
              ⚠️ Transition FIT (${TRANSITION_FIT.toFixed(2)}/kWh) applied — legacy rate lost on system change.
            </p>
          )}
        </div>
      )}
    </>
  );
}

function SectionTable({ results, baseline, sectionKey, sortKey }: {
  results: ScenarioResult[]; baseline: number; sectionKey: keyof typeof SECTION_META;
  sortKey: SortKey;
}) {
  const meta = SECTION_META[sectionKey];
  const sorted = useMemo(() => {
    return [...results].sort((a, b) => {
      if (sortKey === 'payback') { const pa = a.paybackYears ?? 999, pb = b.paybackYears ?? 999; return pa !== pb ? pa - pb : b.year1Savings - a.year1Savings; }
      if (sortKey === 'savings') return b.year1Savings - a.year1Savings;
      return b.selfSufficiencyPct - a.selfSufficiencyPct;
    });
  }, [results, sortKey]);

  const displayed = sorted.slice(0, 10);
  if (sorted.length === 0) return null;

  return (
    <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${meta.border}` }}>
      <div className="flex items-center justify-between px-4 py-3" style={{ background: meta.bg, borderBottom: `1px solid ${meta.border}` }}>
        <div className="flex items-center gap-2">
          <span>{meta.icon}</span>
          <span className="text-sm font-bold" style={{ color: meta.color }}>{meta.label}</span>
          <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.5)' }}>
            top 10 shown
          </span>
        </div>
        {sorted[0] && (
          <span className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
            #1:{' '}
            <span className="font-mono font-bold" style={{ color: paybackColor(sorted[0].paybackYears) }}>
              {sorted[0].paybackYears ? `${sorted[0].paybackYears} yr payback` : 'N/A'}
            </span>
          </span>
        )}
      </div>
      <div className="hidden sm:grid items-center gap-2 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest border-b"
        style={{ gridTemplateColumns: '2fr 1.6fr 1.1fr 0.9fr 28px', borderColor: 'rgba(255,255,255,0.06)', color: 'var(--text-2)', background: 'rgba(255,255,255,0.02)' }}>
        <span>Solar</span><span>Battery</span>
        <span className="text-right">Yr1 Saving</span><span className="text-center">Payback</span><span />
      </div>
      <div className="sm:hidden flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest border-b"
        style={{ borderColor: 'rgba(255,255,255,0.06)', color: 'var(--text-2)', background: 'rgba(255,255,255,0.02)' }}>
        <span>System</span>
        <span>Savings / Payback</span>
      </div>
      <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
        {displayed.map((r, i) => <ComboRow key={r.name} result={r} baseline={baseline} rank={i + 1} />)}
      </div>
    </div>
  );
}

function CapitalImprovementNote({ topPicks }: { topPicks: ScenarioResult[] }) {
  const valid = topPicks.filter(s => s.installCost > 0);
  if (valid.length === 0) return null;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Home size={15} style={{ color: 'var(--c-yellow)' }} />
        <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--c-yellow)' }}>Capital Improvement Adjustment</span>
        <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
      </div>
      <div className="p-4 rounded-xl" style={{ background: 'rgba(226,255,49,0.04)', border: '1px solid rgba(226,255,49,0.15)' }}>
        <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.8)' }}>
          Solar and battery are capital improvements increasing property value. Applying an{' '}
          <span className="font-semibold" style={{ color: 'var(--c-yellow)' }}>{Math.round(CAPITAL_IMPROVEMENT_FACTOR * 100)}% capital improvement factor</span>{' '}
          — only <span className="font-semibold text-white">20%</span> is effective net investment.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {valid.slice(0, 4).map(s => (
          <div key={s.name} className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-xs font-bold text-white truncate">{s.name}</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { l: 'Total cost', v: fmt$(s.installCost, 0) },
                { l: 'Property +value', v: '+' + fmt$(s.propertyValueAdd, 0), c: 'var(--c-yellow)' },
                { l: 'Net investment', v: fmt$(s.effectiveNetInvestment, 0) },
                { l: 'Adj. payback', v: s.adjustedPaybackYears ? `${s.adjustedPaybackYears} yrs` : 'N/A', c: 'var(--c-yellow)' },
              ].map((m, i) => (
                <div key={i}>
                  <p style={{ color: 'rgba(255,255,255,0.4)' }}>{m.l}</p>
                  <p className="font-mono font-semibold" style={{ color: m.c || 'white' }}>{m.v}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────

export default function Step6Scenarios({ tariff, consumption, name, solutionPage }: Props) {
  const [isBiDirectional, setIsBiDirectional] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('payback');
  const [showAssumptions, setShowAssumptions] = useState(false);

  const selfConsumed = consumption.hasSolar
    ? Math.max(0, consumption.existingSolarKw * SOLAR_PEAK_HOURS - consumption.dailySolarExport)
    : 0;
  const trueDailyConsumption = consumption.dailyGridImport + selfConsumed;

  const billTotal = consumption.billPeakKwh + consumption.billShoulderKwh + consumption.billOffPeakKwh;
  const hasBillData = billTotal > 0;
  const peakPct = hasBillData ? (consumption.billPeakKwh / billTotal) * 100 : consumption.peakPercent;
  const shoulderPct = hasBillData ? (consumption.billShoulderKwh / billTotal) * 100 : consumption.shoulderPercent;

  const baseline = useMemo(() =>
    calcBaselineCost(consumption.dailyGridImport, peakPct, shoulderPct, tariff,
      consumption.hasSolar ? consumption.dailySolarExport : 0),
    [tariff, consumption, peakPct, shoulderPct]);

  const combos = useMemo(() =>
    generateCombinations(consumption.hasSolar, consumption.existingSolarKw),
    [consumption.hasSolar, consumption.existingSolarKw]);

  // Base results (no bidir) — for pages 1 & 2 top picks
  const baseResults = useMemo(() =>
    combos.map(combo => {
      const exKw = consumption.hasSolar ? consumption.existingSolarKw : 0;
      return calcScenario(combo.label, combo.newSolarKw, combo.batteryKwh, baseline,
        trueDailyConsumption, tariff, peakPct, shoulderPct,
        { existingSolarKw: exKw, isBiDirectional: false, batteryBrand: combo.batteryBrand,
          panelCount: combo.panelCount, isRetrofit: combo.isRetrofit, isNewInstall: combo.newSolarKw > 0 });
    }),
    [combos, baseline, trueDailyConsumption, tariff, peakPct, shoulderPct, consumption]);

  const bySectionBase = useMemo(() => {
    const m: Record<string, ScenarioResult[]> = { solar: [], sungrow: [], sigenergy: [], retrofit: [] };
    combos.forEach((c, i) => { m[c.sectionKey]?.push(baseResults[i]); });
    return m;
  }, [combos, baseResults]);

  // Smartshift tariff + baseline + results — page 2
  const smartshiftTariff = useMemo(() => ({ ...tariff, isSmartshift: true }), [tariff]);
  const smartshiftBaseline = useMemo(() =>
    calcBaselineCost(consumption.dailyGridImport, peakPct, shoulderPct, smartshiftTariff,
      consumption.hasSolar ? consumption.dailySolarExport : 0),
    [smartshiftTariff, consumption, peakPct, shoulderPct]);

  const smartshiftResults = useMemo(() =>
    combos.map(combo => {
      const exKw = consumption.hasSolar ? consumption.existingSolarKw : 0;
      // Smartshift is only relevant for battery solutions — solar-only uses the regular tariff/baseline
      const hasBattery = combo.batteryKwh > 0;
      const effectiveTariff = hasBattery ? smartshiftTariff : tariff;
      const effectiveBaseline = hasBattery ? smartshiftBaseline : baseline;
      return calcScenario(combo.label, combo.newSolarKw, combo.batteryKwh, effectiveBaseline,
        trueDailyConsumption, effectiveTariff, peakPct, shoulderPct,
        { existingSolarKw: exKw, isBiDirectional: false, batteryBrand: combo.batteryBrand,
          panelCount: combo.panelCount, isRetrofit: combo.isRetrofit, isNewInstall: combo.newSolarKw > 0 });
    }),
    [combos, smartshiftBaseline, baseline, trueDailyConsumption, smartshiftTariff, tariff, peakPct, shoulderPct, consumption]);

  const bySectionSmartshift = useMemo(() => {
    const m: Record<string, ScenarioResult[]> = { solar: [], sungrow: [], sigenergy: [], retrofit: [] };
    combos.forEach((c, i) => { m[c.sectionKey]?.push(smartshiftResults[i]); });
    return m;
  }, [combos, smartshiftResults]);

  // Full results (with bidir toggle) — page 3
  const allResults = useMemo(() =>
    combos.map(combo => {
      const exKw = consumption.hasSolar ? consumption.existingSolarKw : 0;
      return calcScenario(combo.label, combo.newSolarKw, combo.batteryKwh, baseline,
        trueDailyConsumption, tariff, peakPct, shoulderPct,
        { existingSolarKw: exKw, isBiDirectional: isBiDirectional && combo.batteryKwh > 0,
          batteryBrand: combo.batteryBrand, panelCount: combo.panelCount,
          isRetrofit: combo.isRetrofit, isNewInstall: combo.newSolarKw > 0 });
    }),
    [combos, baseline, trueDailyConsumption, tariff, peakPct, shoulderPct, isBiDirectional, consumption]);

  const bySection = useMemo(() => {
    const m: Record<string, ScenarioResult[]> = { solar: [], sungrow: [], sigenergy: [], retrofit: [] };
    combos.forEach((c, i) => { m[c.sectionKey]?.push(allResults[i]); });
    return m;
  }, [combos, allResults]);

  const currentTop = useMemo(() => getTopFour(bySectionBase), [bySectionBase]);
  const smartshiftTop = useMemo(() => getTopFour(bySectionSmartshift), [bySectionSmartshift]);
  const isLegacy = tariff.feedInTariff > LEGACY_FIT_THRESHOLD;

  // ── Page 1: Current plan ──────────────────────────────────
  if (solutionPage === 1) {
    return (
      <div className="space-y-10">
        <SolutionPageView
          heading="Your Top Solar Solutions"
          planLabel="Current Electricity Plan Maintained"
          badge="Current Plan"
          badgeColor="var(--c-cyan)"
          picks={currentTop}
          note={isLegacy
            ? `Legacy FIT of ${tariff.feedInTariff.toFixed(2)}¢/kWh detected — any new panel installation transitions to ${TRANSITION_FIT.toFixed(2)}¢/kWh. Battery-only retrofits preserve your existing rate.`
            : undefined}
        />
        <SolutionExtras picks={currentTop} />
      </div>
    );
  }

  // ── Page 2: Smartshift plan ───────────────────────────────
  if (solutionPage === 2) {
    return (
      <div className="space-y-10">
        <SolutionPageView
          heading="Your Top Solar Solutions"
          planLabel="Access to SmartShift Function"
          badge="SmartShift Plan"
          badgeColor="var(--c-yellow)"
          picks={smartshiftTop}
          note={tariff.isSmartshift
            ? `You're already on the SmartShift plan — these results reflect your current tariff.`
            : `SmartShift caps electricity rates at ${(SMARTSHIFT_CAP * 100).toFixed(1)}¢/kWh. Savings are shown against your SmartShift baseline — optimal system sizes may differ from your current plan.`}
        />
        <SolutionExtras picks={smartshiftTop} />
      </div>
    );
  }

  // ── Page 3: Full breakdown ────────────────────────────────
  const topPicks = (['solar', 'retrofit', 'sungrow', 'sigenergy'] as const)
    .map(sec => [...(bySection[sec] ?? [])].filter(r => r.year1Savings > 0).sort((a, b) => (a.paybackYears ?? 999) - (b.paybackYears ?? 999))[0])
    .filter(Boolean) as ScenarioResult[];

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(0,240,255,0.08)', border: '1px solid rgba(0,240,255,0.18)' }}>
          <RefreshCw size={18} style={{ color: 'var(--c-cyan)' }} />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">Full Comparison</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
            {allResults.length} combinations modelled — all system sizes and battery options
          </p>
        </div>
      </div>

      {/* Prominent sort selector */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.35)' }}>
          Sort all results by — showing top 10 per category:
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 sm:grid sm:grid-cols-3 sm:overflow-x-visible sm:mx-0 sm:px-0">
          {([
            { k: 'payback'  as SortKey, icon: '⚡', label: 'Fastest Payback',     desc: 'Quickest break-even' },
            { k: 'savings'  as SortKey, icon: '💰', label: 'Best Year 1 Savings', desc: 'Highest first-year saving' },
            { k: 'selfSuff' as SortKey, icon: '🏠', label: 'Most Self-Sufficient', desc: 'Greatest energy independence' },
          ]).map(({ k, icon, label, desc }) => (
            <button key={k} onClick={() => setSortKey(k)}
              className="flex flex-col items-start gap-1.5 p-3 sm:p-3.5 rounded-xl text-left transition-all flex-shrink-0 min-w-[120px] sm:min-w-0"
              style={{
                background: sortKey === k ? 'rgba(226,255,49,0.1)' : 'rgba(255,255,255,0.04)',
                border: sortKey === k ? '2px solid rgba(226,255,49,0.45)' : '2px solid rgba(255,255,255,0.08)',
                boxShadow: sortKey === k ? '0 0 20px rgba(226,255,49,0.08)' : 'none',
              }}>
              <span style={{ fontSize: 20 }}>{icon}</span>
              <span className="text-xs font-bold leading-tight"
                style={{ color: sortKey === k ? 'var(--c-yellow)' : 'rgba(255,255,255,0.7)' }}>
                {label}
              </span>
              <span className="hidden sm:block" style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', lineHeight: 1.35 }}>{desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bi-directional toggle + smartshift indicator */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <button onClick={() => setIsBiDirectional(v => !v)}
          className="flex items-center gap-2 sm:gap-2.5 px-3 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all"
          style={{ background: isBiDirectional ? 'rgba(0,240,255,0.12)' : 'rgba(255,255,255,0.06)', border: `1px solid ${isBiDirectional ? 'rgba(0,240,255,0.4)' : 'rgba(255,255,255,0.12)'}`, color: isBiDirectional ? 'var(--c-cyan)' : 'rgba(255,255,255,0.6)' }}>
          <Battery size={15} /> <span className="hidden sm:inline">Bi-directional charging</span><span className="sm:hidden">Bi-dir charging</span>
          <span className="text-xs px-1.5 py-0.5 rounded-full font-bold"
            style={{ background: isBiDirectional ? 'rgba(0,240,255,0.2)' : 'rgba(255,255,255,0.1)' }}>
            {isBiDirectional ? 'ON' : 'OFF'}
          </span>
        </button>
        {tariff.isSmartshift && (
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs"
            style={{ background: 'rgba(0,240,255,0.06)', border: '1px solid rgba(0,240,255,0.2)', color: 'var(--c-cyan)' }}>
            <Zap size={12} /> Smartshift: max {(SMARTSHIFT_CAP * 100).toFixed(1)}c/kWh
          </div>
        )}
      </div>

      {isBiDirectional && (
        <div className="rounded-xl p-4 flex items-start gap-3"
          style={{ background: 'rgba(0,240,255,0.04)', border: '1px solid rgba(0,240,255,0.18)' }}>
          <Battery size={15} style={{ color: 'var(--c-cyan)', flexShrink: 0, marginTop: 2 }} />
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>
            <span className="text-white font-semibold">Bi-directional grid charging active — </span>
            Battery charges from the grid 11am–2pm at {(GRID_BIDIR_RATE * 100).toFixed(0)}c/kWh (max 30 kWh/day). Savings reflect arbitrage between cheap grid charging and avoided peak rates.
          </p>
        </div>
      )}

      {isLegacy && (
        <div className="flex items-start gap-3 p-4 rounded-xl"
          style={{ background: 'rgba(234,179,8,0.08)', border: '1px solid rgba(234,179,8,0.25)' }}>
          <Info size={15} style={{ color: '#eab308', flexShrink: 0, marginTop: 2 }} />
          <div>
            <p className="text-sm font-semibold text-white">Legacy feed-in tariff — adding panels affects your rate</p>
            <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
              Your FIT of ${tariff.feedInTariff.toFixed(2)}/kWh exceeds ${LEGACY_FIT_THRESHOLD.toFixed(2)}. New panel installations transition to ${TRANSITION_FIT.toFixed(2)}/kWh. Battery-only retrofits preserve your FIT.
            </p>
          </div>
        </div>
      )}

      {/* Section tables */}
      <div className="space-y-4">
        {(['solar', 'retrofit', 'sungrow', 'sigenergy'] as const).map(sec => (
          <SectionTable key={sec} results={bySection[sec] ?? []} baseline={baseline} sectionKey={sec} sortKey={sortKey} />
        ))}
      </div>

      <CapitalImprovementNote topPicks={topPicks} />

      {/* Assumptions */}
      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
        <button className="w-full flex items-center justify-between px-5 py-4 text-left"
          style={{ background: 'rgba(255,255,255,0.02)' }}
          onClick={() => setShowAssumptions(v => !v)}>
          <div className="flex items-center gap-2">
            <Info size={14} style={{ color: 'var(--text-2)' }} />
            <span className="text-sm font-semibold text-white">Model Assumptions</span>
          </div>
          <ChevronDown size={14} style={{ color: 'var(--text-2)', transform: showAssumptions ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
        </button>
        {showAssumptions && (
          <div className="px-5 pb-5 space-y-2 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
            {[
              'Electricity price escalation: 8% per year. Year 1 savings compounded at 8%/yr over 10 years.',
              'Solar generation: 4.2 peak sun hours/day, bell curve profile centred at 12:30pm.',
              `Solar sizing: ${Math.ceil(3.0 / 0.485)} to 27 panels at 485W each (3.4kW–13.1kW), increments of 0.485kW.`,
              `Sungrow battery sizes: ${SUNGROW_SIZES.join(', ')} kWh. Sigenergy: ${SIGENERGY_SIZES.join(', ')} kWh.`,
              'Battery usable capacity: 90% of rated. Battery charges from solar surplus first.',
              `Bi-directional charging: grid → battery at ${(GRID_BIDIR_RATE * 100).toFixed(0)}c/kWh, 11am–2pm window, max 30 kWh/day.`,
              `Smartshift plan caps all import rates at ${(SMARTSHIFT_CAP * 100).toFixed(1)}c/kWh.`,
              'Existing solar: export redirected to battery (FIT lost on captured kWh). FIT maintained on residual export.',
              `Legacy FIT (above $${LEGACY_FIT_THRESHOLD.toFixed(2)}/kWh): lost on any new panel installation. Battery-only retrofits preserve existing FIT.`,
              `Capital improvement factor: ${Math.round(CAPITAL_IMPROVEMENT_FACTOR * 100)}% of install cost treated as property value increase.`,
              'No system degradation or maintenance costs modelled. Install costs are indicative only.',
            ].map((a, i) => (
              <p key={i} className="text-xs leading-relaxed flex gap-2" style={{ color: 'rgba(255,255,255,0.5)' }}>
                <span style={{ color: 'rgba(255,255,255,0.3)', flexShrink: 0 }}>•</span>{a}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
