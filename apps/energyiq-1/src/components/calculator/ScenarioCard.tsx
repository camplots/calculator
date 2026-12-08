import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ScenarioResult, fmt$, solarInstallCost } from '@/lib/energyCalc';

interface Props {
  scenario: ScenarioResult;
  baseline: number;
}

export default function ScenarioCard({ scenario: s, baseline }: Props) {
  const [expanded, setExpanded] = useState(false);
  const dailySavings = baseline - s.dailyCost;
  const isPositive = dailySavings > 0;

  return (
    <div className="rounded-xl overflow-hidden transition-all"
      style={{ border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.02)' }}>
      {/* Header row */}
      <div className="px-5 py-4 flex items-center gap-4">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(226,255,49,0.08)' }}>
          {s.solarKw > 0 && s.batteryKwh > 0 ? '🔋' : s.solarKw > 0 ? '☀️' : '⚡'}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white">{s.name}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
            {s.solarKw > 0 && `Solar: ${fmt$(solarInstallCost(s.solarKw), 0)}`}
            {s.solarKw > 0 && s.batteryKwh > 0 && ' + '}
            {s.batteryKwh > 0 && `Battery: ${s.batteryBrand ?? ''} ${s.batteryKwh} kWh`}
          </p>
        </div>
        <div className="text-right flex-shrink-0 mr-3">
          <p className="text-lg font-bold font-mono" style={{ color: isPositive ? '#22c55e' : '#f87171' }}>
            {isPositive ? '+' : ''}{fmt$(dailySavings, 2)}/day
          </p>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>vs current</p>
        </div>
        <button onClick={() => setExpanded(v => !v)}
          className="p-1.5 rounded-lg flex-shrink-0"
          style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--text-2)' }}>
          <ChevronDown size={14}
            style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
        </button>
      </div>

      {/* Key metrics strip */}
      <div className="grid grid-cols-4 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
        {[
          { label: 'System cost', value: fmt$(s.installCost, 0) },
          { label: 'Year 1 savings', value: fmt$(s.year1Savings, 0), color: isPositive ? '#22c55e' : '#f87171' },
          { label: 'Payback', value: s.paybackYears ? `${s.paybackYears} yrs` : 'N/A', color: '#f97316' },
          { label: 'Self-suff.', value: `${Math.round(s.selfSufficiencyPct)}%`, color: 'var(--c-cyan)' },
        ].map((m, i) => (
          <div key={i} className="px-4 py-3 text-center border-r last:border-0"
            style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
            <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>{m.label}</p>
            <p className="text-sm font-mono font-bold mt-0.5" style={{ color: m.color || 'white' }}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="border-t px-5 py-5 space-y-5" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: '10-yr savings', value: fmt$(s.cumSavings10yr, 0), color: '#22c55e' },
              { label: '10-yr net return', value: (s.netReturn10yr >= 0 ? '+' : '') + fmt$(s.netReturn10yr, 0),
                color: s.netReturn10yr >= 0 ? '#22c55e' : '#f87171' },
              { label: 'Daily new cost', value: fmt$(s.dailyCost, 2), color: 'var(--c-yellow)' },
              { label: 'Annual new cost', value: fmt$(s.annualCost, 0) },
            ].map((m, i) => (
              <div key={i} className="p-3 rounded-lg"
                style={{ background: 'rgba(255,255,255,0.03)' }}>
                <p className="text-xs" style={{ color: 'var(--text-2)' }}>{m.label}</p>
                <p className="text-sm font-mono font-semibold mt-1" style={{ color: m.color || 'white' }}>{m.value}</p>
              </div>
            ))}
          </div>

          {/* 10-year savings bar chart (simplified) */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: 'var(--text-2)' }}>
              Cumulative Savings — 10 Year Projection (8%/yr escalation)
            </p>
            <div className="flex items-end gap-1 h-20">
              {Array.from({ length: 10 }, (_, i) => {
                const yearSavings = s.year1Savings * Math.pow(1.08, i);
                const cumAtYear = Array.from({ length: i + 1 }, (_, j) =>
                  s.year1Savings * Math.pow(1.08, j)).reduce((a, b) => a + b, 0);
                const maxCum = s.cumSavings10yr;
                const heightPct = maxCum > 0 ? Math.max(4, (cumAtYear / maxCum) * 100) : 4;
                const color = cumAtYear >= s.installCost ? '#22c55e' : 'var(--c-cyan)';
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1"
                    title={`Year ${i + 1}: ${fmt$(cumAtYear, 0)} cumulative`}>
                    <div className="w-full rounded-t-sm transition-all"
                      style={{ height: `${heightPct}%`, background: color, opacity: 0.8 }} />
                    <span className="text-[9px]" style={{ color: 'var(--text-2)' }}>{i + 1}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--text-2)' }}>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" />Below break-even</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-500 inline-block" />Break-even reached</span>
            </div>
          </div>

          {s.isLegacyFIT && (
            <p className="text-xs p-3 rounded-lg" style={{ background: 'rgba(234,179,8,0.08)', color: '#fde68a' }}>
              ⚠️ Transition FIT applied — legacy rate assumed lost on system change.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
