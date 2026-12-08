import { useState, useMemo } from 'react';
import { TrendingUp, Home, Sparkles, Shield, Check, ChevronRight, Award, Zap } from 'lucide-react';
import { fmt$, ESCALATION, CAPITAL_IMPROVEMENT_FACTOR } from '@/lib/energyCalc';

interface PickResult {
  year1Savings: number;
  cumSavings10yr: number;
  batteryKwh: number;
  solarKw: number;
  name: string;
  paybackYears: number | null;
}

interface Pick {
  result: PickResult;
  category: string;
  icon: string;
}

interface Props {
  picks: Pick[];
}

type OptimiseChoice = 'yes' | 'happy' | null;
type BackupChoice = 'none' | 'essential' | 'full' | 'offgrid' | null;

function cum5yr(year1: number): number {
  return Array.from({ length: 5 }, (_, i) => year1 * Math.pow(1 + ESCALATION, i))
    .reduce((a, b) => a + b, 0);
}

// ── Savings Bar ──────────────────────────────────────────────

function SavingsBar({ label, amount, pct, color }: { label: string; amount: number; pct: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span style={{ color: 'rgba(255,255,255,0.5)' }}>{label}</span>
        <span className="font-mono font-bold" style={{ color }}>{fmt$(Math.round(amount), 0)}</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${Math.max(pct, 2)}%`, background: color }}
        />
      </div>
    </div>
  );
}

function SavingsCard({ pick, max10yr }: { pick: Pick; max10yr: number }) {
  const s5 = cum5yr(pick.result.year1Savings);
  const s10 = pick.result.cumSavings10yr;
  const isBattery = pick.result.batteryKwh > 0;
  const color5 = isBattery ? '#22c55e' : '#eab308';
  const color10 = isBattery ? '#00f0ff' : '#f97316';

  return (
    <div className="rounded-xl p-4 space-y-3"
      style={{
        background: 'rgba(255,255,255,0.03)',
        border: `1px solid ${isBattery ? 'rgba(34,197,94,0.2)' : 'rgba(234,179,8,0.2)'}`,
      }}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-base leading-none">{pick.icon}</span>
        <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'rgba(255,255,255,0.5)' }}>
          {pick.category}
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
          style={{ background: isBattery ? 'rgba(34,197,94,0.12)' : 'rgba(234,179,8,0.12)', color: isBattery ? '#86efac' : '#fde68a' }}>
          {isBattery ? 'Solar + Battery' : 'Solar Only'}
        </span>
      </div>
      <SavingsBar label="5-Year Cumulative" amount={s5} pct={max10yr > 0 ? (s5 / max10yr) * 100 : 0} color={color5} />
      <SavingsBar label="10-Year Cumulative" amount={s10} pct={max10yr > 0 ? (s10 / max10yr) * 100 : 0} color={color10} />
    </div>
  );
}

// ── Main component ────────────────────────────────────────────

export default function SolutionExtras({ picks }: Props) {
  const [optimise, setOptimise] = useState<OptimiseChoice>(null);
  const [backup, setBackup] = useState<BackupChoice>(null);

  const max10yr = useMemo(
    () => Math.max(...picks.map(p => p.result.cumSavings10yr), 1),
    [picks]
  );

  if (picks.length === 0) return null;

  const backupOptions: { key: BackupChoice; icon: string; label: string; desc: string }[] = [
    { key: 'none',      icon: '⚡', label: 'Grid savings only',        desc: 'No backup needed — maximise financial return' },
    { key: 'essential', icon: '💡', label: 'Essential backup',          desc: 'Keep lights, fridge & phones running during outages' },
    { key: 'full',      icon: '🏠', label: 'Whole-home backup',         desc: 'Full home protection — air con, appliances & more' },
    { key: 'offgrid',   icon: '🌐', label: 'Off-grid capable',          desc: 'Operate independently from the grid when needed' },
  ];

  return (
    <div className="space-y-10">

      {/* ── Section 1: Cumulative Savings ── */}
      <div className="space-y-5">
        <div className="flex items-center gap-2">
          <TrendingUp size={15} style={{ color: 'var(--c-cyan)' }} />
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--c-cyan)' }}>
            Projected Cumulative Savings
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
        </div>

        <div className="rounded-2xl p-4 space-y-1"
          style={{ background: 'rgba(0,240,255,0.03)', border: '1px solid rgba(0,240,255,0.12)' }}>
          <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
            Based on an <span className="font-semibold text-white">8% annual electricity price escalation</span> — the Australian historical average.
            Bars show how your savings compound over time as grid prices rise.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {picks.map((pick, i) => (
            <SavingsCard key={i} pick={pick} max10yr={max10yr} />
          ))}
        </div>

        {/* Summary totals */}
        <div className="grid grid-cols-2 gap-3">
          {[5, 10].map(yrs => {
            const total = picks.reduce((sum, p) => {
              return sum + (yrs === 5 ? cum5yr(p.result.year1Savings) : p.result.cumSavings10yr);
            }, 0) / picks.length;
            return (
              <div key={yrs} className="rounded-xl p-4 text-center"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <p className="text-xs uppercase tracking-widest font-semibold mb-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
                  Avg {yrs}-Year Savings
                </p>
                <p className="text-2xl font-black font-mono" style={{ color: yrs === 5 ? '#eab308' : '#00f0ff' }}>
                  {fmt$(Math.round(total), 0)}
                </p>
                <p className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.3)' }}>across your top 4 solutions</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Section 2: Capital & Property Value ── */}
      <div className="space-y-5">
        <div className="flex items-center gap-2">
          <Home size={15} style={{ color: 'var(--c-yellow)' }} />
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--c-yellow)' }}>
            Capital Value & Home Investment
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
        </div>

        <div className="rounded-2xl overflow-hidden"
          style={{ border: '1px solid rgba(226,255,49,0.2)', background: 'rgba(226,255,49,0.03)' }}>
          <div className="p-5 space-y-4">
            <div className="flex items-start gap-3">
              <Award size={20} style={{ color: 'var(--c-yellow)', flexShrink: 0, marginTop: 2 }} />
              <div>
                <p className="text-base font-bold text-white">Quality Solar = The Strongest Possible Return</p>
                <p className="text-sm mt-1.5 leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
                  Solar and battery systems are classified as <span className="text-white font-semibold">capital improvements</span> — they permanently
                  increase your property's market value. A quality system, professionally installed, doesn't just cut your power bill.
                  It pays you back <em>twice</em>: through energy savings and property uplift.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                {
                  icon: '🏡',
                  title: `${Math.round(CAPITAL_IMPROVEMENT_FACTOR * 100)}% Property Value Add`,
                  desc: `We apply an ${Math.round(CAPITAL_IMPROVEMENT_FACTOR * 100)}% capital improvement factor — only ${Math.round((1 - CAPITAL_IMPROVEMENT_FACTOR) * 100)}% is your true net outlay.`,
                  color: 'var(--c-yellow)',
                },
                {
                  icon: '🔩',
                  title: 'Quality Over Price',
                  desc: 'Cheap systems use inferior panels and inverters. Established brands command a premium at resale and last 25+ years.',
                  color: '#22c55e',
                },
                {
                  icon: '📋',
                  title: 'Professional Installation',
                  desc: 'Proper installation maximises warranty coverage, avoids roof damage, and ensures peak energy yield.',
                  color: 'var(--c-cyan)',
                },
              ].map((item, i) => (
                <div key={i} className="rounded-xl p-3.5 space-y-2"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div className="flex items-center gap-2">
                    <span style={{ fontSize: 18 }}>{item.icon}</span>
                    <p className="text-xs font-bold" style={{ color: item.color }}>{item.title}</p>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Section 3: Optimise? ── */}
      <div className="space-y-5">
        <div className="flex items-center gap-2">
          <Sparkles size={15} style={{ color: '#a78bfa' }} />
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: '#a78bfa' }}>
            Optimise Your Solution
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
        </div>

        <div className="rounded-2xl p-5 space-y-4"
          style={{
            background: 'rgba(167,139,250,0.04)',
            border: `2px solid ${optimise ? 'rgba(167,139,250,0.25)' : 'rgba(167,139,250,0.4)'}`,
          }}>
          <div>
            <p className="text-base font-bold text-white">Want to find the absolute best combination?</p>
            <p className="text-sm mt-1.5 leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>
              Our Full Comparison analyses <span className="font-semibold text-white">250+ combinations</span> simultaneously — every panel count,
              both battery brands (Sungrow &amp; Sigenergy), SmartShift plan, bi-directional charging,
              and feed-in tariff strategy — all ranked against your exact tariff.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              {
                key: 'yes' as OptimiseChoice,
                icon: <Sparkles size={16} />,
                label: 'Yes — show me everything',
                desc: 'Full Comparison on the next page',
                active: { bg: 'rgba(167,139,250,0.15)', border: 'rgba(167,139,250,0.5)', color: '#c4b5fd' },
              },
              {
                key: 'happy' as OptimiseChoice,
                icon: <Check size={16} />,
                label: "These top picks work for me",
                desc: "I'm happy with the recommendations",
                active: { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.4)', color: '#86efac' },
              },
            ].map(opt => {
              const isActive = optimise === opt.key;
              return (
                <button key={opt.key as string} onClick={() => setOptimise(opt.key)}
                  className="flex flex-col gap-2 p-4 rounded-xl text-left transition-all"
                  style={{
                    background: isActive ? opt.active.bg : 'rgba(255,255,255,0.04)',
                    border: `2px solid ${isActive ? opt.active.border : 'rgba(255,255,255,0.08)'}`,
                  }}>
                  <span style={{ color: isActive ? opt.active.color : 'rgba(255,255,255,0.5)' }}>{opt.icon}</span>
                  <div>
                    <p className="text-sm font-bold" style={{ color: isActive ? opt.active.color : 'white' }}>
                      {opt.label}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {optimise === 'yes' && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl"
              style={{ background: 'rgba(167,139,250,0.08)', border: '1px solid rgba(167,139,250,0.25)' }}>
              <ChevronRight size={16} style={{ color: '#c4b5fd', flexShrink: 0 }} />
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.65)' }}>
                <span className="font-bold" style={{ color: '#c4b5fd' }}>Full Comparison is on Page 3 — </span>
                use the <span className="font-semibold text-white">Next</span> button below to continue. Every combination is pre-calculated and ranked.
              </p>
            </div>
          )}
          {optimise === 'happy' && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl"
              style={{ background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)' }}>
              <Check size={15} style={{ color: '#86efac', flexShrink: 0 }} />
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.65)' }}>
                <span className="font-bold" style={{ color: '#86efac' }}>Great choice — </span>
                your top 4 solutions represent the best across all key criteria. Discuss these with your Bold Electrical consultant.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Section 4: Grid Resilience ── */}
      <div className="space-y-5">
        <div className="flex items-center gap-2">
          <Shield size={15} style={{ color: 'var(--c-cyan)' }} />
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--c-cyan)' }}>
            Grid Resilience
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
        </div>

        <div className="rounded-2xl p-5 space-y-4"
          style={{
            background: 'rgba(0,240,255,0.03)',
            border: `2px solid ${backup ? 'rgba(0,240,255,0.2)' : 'rgba(0,240,255,0.4)'}`,
          }}>
          <div>
            <p className="text-base font-bold text-white">What happens when the grid goes down?</p>
            <p className="text-sm mt-1.5 leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>
              Do you want your system to keep your home running during blackouts? Your answer influences
              the battery size and inverter type recommended.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {backupOptions.map(opt => {
              const isActive = backup === opt.key;
              const needsBattery = opt.key !== 'none';
              return (
                <button key={opt.key as string} onClick={() => setBackup(opt.key)}
                  className="flex items-start gap-3 p-3.5 rounded-xl text-left transition-all"
                  style={{
                    background: isActive ? 'rgba(0,240,255,0.1)' : 'rgba(255,255,255,0.03)',
                    border: `2px solid ${isActive ? 'rgba(0,240,255,0.45)' : 'rgba(255,255,255,0.08)'}`,
                  }}>
                  <span style={{ fontSize: 22, flexShrink: 0 }}>{opt.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold" style={{ color: isActive ? 'var(--c-cyan)' : 'white' }}>
                        {opt.label}
                      </p>
                      {needsBattery && (
                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full"
                          style={{ background: 'rgba(34,197,94,0.15)', color: '#86efac' }}>
                          battery req.
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5 leading-snug" style={{ color: 'rgba(255,255,255,0.45)' }}>{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {backup && backup !== 'none' && (
            <div className="rounded-xl p-3.5 flex items-start gap-2.5"
              style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }}>
              <Zap size={14} style={{ color: '#86efac', flexShrink: 0, marginTop: 1 }} />
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.65)' }}>
                {backup === 'essential' && (
                  <><span className="font-bold text-white">Essential backup</span> requires a battery with an EPS (Emergency Power Supply) inverter. A minimum 10kWh battery is recommended for overnight essential load coverage.</>
                )}
                {backup === 'full' && (
                  <><span className="font-bold text-white">Whole-home backup</span> requires a larger battery (16kWh+) with a hybrid inverter capable of full backup output. Ideal for families with high overnight consumption.</>
                )}
                {backup === 'offgrid' && (
                  <><span className="font-bold text-white">Off-grid capability</span> requires a substantial battery bank (24kWh+), an off-grid rated inverter, and careful load management. Sigenergy's modular system scales to suit. Discuss with your consultant.</>
                )}
              </p>
            </div>
          )}

          {backup === 'none' && (
            <div className="rounded-xl p-3.5 flex items-start gap-2.5"
              style={{ background: 'rgba(226,255,49,0.05)', border: '1px solid rgba(226,255,49,0.15)' }}>
              <Check size={14} style={{ color: 'var(--c-yellow)', flexShrink: 0, marginTop: 1 }} />
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
                <span className="font-bold text-white">Savings-first focus — </span>
                no backup mode means a simpler system with lower upfront cost and faster payback. Solar-only or grid-tied battery setups optimise your financial return.
              </p>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
