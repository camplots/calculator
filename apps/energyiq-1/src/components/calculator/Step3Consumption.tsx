import { useState } from 'react';
import { Sun, SunMedium, FileText, Clock, AlertCircle, ChevronDown } from 'lucide-react';
import { ConsumptionData } from './CalculatorTypes';
import { TariffConfig, SOLAR_PEAK_HOURS, formatHour } from '@/lib/energyCalc';
import TouClockFace from './TouClockFace';

interface Props {
  data: ConsumptionData;
  onChange: (d: ConsumptionData) => void;
  tariff: TariffConfig;
}

function ToggleCard({ icon, title, subtitle, value, onChange }: {
  icon: React.ReactNode; title: string; subtitle: string;
  value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between p-4 rounded-xl transition-all"
      style={{
        background: value ? 'rgba(226,255,49,0.04)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${value ? 'rgba(226,255,49,0.2)' : 'rgba(255,255,255,0.08)'}`,
      }}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center"
          style={{ background: value ? 'rgba(226,255,49,0.12)' : 'rgba(255,255,255,0.06)' }}>
          {icon}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-white">{title}</p>
            {value && (
              <span className="text-xs px-2 py-0.5 rounded-full font-bold"
                style={{ background: 'rgba(34,197,94,0.2)', color: '#86efac' }}>● ON</span>
            )}
          </div>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>{subtitle}</p>
        </div>
      </div>
      <button
        onClick={() => onChange(!value)}
        className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0"
        style={{ background: value ? 'var(--c-yellow)' : 'rgba(255,255,255,0.15)' }}
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

function NumberInput({ label, value, onChange, unit, hint, highlight }: {
  label: string; value: number; onChange: (v: number) => void;
  unit: string; hint?: string; highlight?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-white flex items-center gap-2">
        {label}
        {highlight && (
          <span className="text-xs px-2 py-0.5 rounded-full font-bold"
            style={{ background: 'rgba(226,255,49,0.2)', color: 'var(--c-yellow)' }}>
            Required
          </span>
        )}
      </label>
      <div className="flex items-center rounded-xl overflow-hidden transition-all"
        style={{
          background: highlight ? 'rgba(226,255,49,0.06)' : 'rgba(255,255,255,0.04)',
          border: highlight ? '1px solid rgba(226,255,49,0.35)' : '1px solid rgba(255,255,255,0.1)',
        }}>
        <input type="number" step="0.1" min="0" value={value}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          onFocus={e => e.target.select()}
          className="flex-1 px-4 py-3 text-sm text-white bg-transparent outline-none font-mono" />
        <span className="px-4 py-3 text-sm border-l"
          style={{ color: 'var(--text-2)', borderColor: highlight ? 'rgba(226,255,49,0.2)' : 'rgba(255,255,255,0.08)' }}>{unit}</span>
      </div>
      {hint && <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>{hint}</p>}
    </div>
  );
}

// Compact kWh input for period entry
function PeriodInput({ label, color, timeLabel, value, onChange }: {
  label: string; color: string; timeLabel: string;
  value: number; onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'rgba(255,255,255,0.8)' }}>
        <span className="w-2.5 h-2.5 rounded-full inline-block flex-shrink-0" style={{ background: color }} />
        {label}
        <span className="font-normal" style={{ color: 'rgba(255,255,255,0.35)' }}>{timeLabel}</span>
      </label>
      <div className="flex items-center rounded-xl overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)' }}>
        <input
          type="number" step="0.1" min="0"
          value={value || ''}
          placeholder="0"
          onFocus={e => e.target.select()}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          className="flex-1 px-3 py-2.5 text-sm text-white bg-transparent outline-none font-mono w-0"
        />
        <span className="px-2.5 py-2.5 text-xs border-l"
          style={{ color: 'var(--text-2)', borderColor: 'rgba(255,255,255,0.08)' }}>kWh</span>
      </div>
    </div>
  );
}

export default function Step3Consumption({ data, onChange, tariff }: Props) {
  const update = (patch: Partial<ConsumptionData>) => onChange({ ...data, ...patch });
  const [showManual, setShowManual] = useState(false);

  // TOU: determine if period kWh data is provided
  const billTotal = data.billPeakKwh + data.billShoulderKwh + data.billOffPeakKwh;
  const hasBillData = billTotal > 0;

  // Build time labels from tariff config
  const peakTimeLabel = `${formatHour(tariff.peakStartHour)}–${formatHour(tariff.peakEndHour)}`;
  const shoulderTimeLabel = `${formatHour(tariff.shoulderStartHour)}–${formatHour(tariff.shoulderEndHour)}`;

  // Derived percentages
  const derivedPeakPct = hasBillData ? (data.billPeakKwh / billTotal) * 100 : data.peakPercent;
  const derivedShoulderPct = hasBillData ? (data.billShoulderKwh / billTotal) * 100 : data.shoulderPercent;
  const derivedOffPct = hasBillData ? (data.billOffPeakKwh / billTotal) * 100 : Math.max(0, 100 - data.peakPercent - data.shoulderPercent);

  const peakPct = hasBillData ? derivedPeakPct : data.peakPercent;
  const shoulderPct = hasBillData ? derivedShoulderPct : data.shoulderPercent;
  const offPeakPct = Math.max(0, 100 - peakPct - shoulderPct);

  // When period kWh changes → auto-update total + percentages
  const updatePeriodKwh = (patch: Partial<Pick<ConsumptionData, 'billPeakKwh' | 'billShoulderKwh' | 'billOffPeakKwh'>>) => {
    const next = { ...data, ...patch };
    const total = next.billPeakKwh + next.billShoulderKwh + next.billOffPeakKwh;
    if (total > 0) {
      onChange({
        ...next,
        dailyGridImport: parseFloat(total.toFixed(1)),
        peakPercent: Math.round((next.billPeakKwh / total) * 100),
        shoulderPercent: Math.round((next.billShoulderKwh / total) * 100),
      });
    } else {
      onChange(next);
    }
  };

  const clearPeriodData = () => update({ billPeakKwh: 0, billShoulderKwh: 0, billOffPeakKwh: 0 });

  // Solar figures
  const estimatedProduction = parseFloat((data.existingSolarKw * SOLAR_PEAK_HOURS).toFixed(1));
  const selfConsumed = parseFloat(Math.max(0, estimatedProduction - data.dailySolarExport).toFixed(1));
  const trueDailyConsumption = parseFloat((data.dailyGridImport + selfConsumed).toFixed(1));

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(255,94,0,0.1)', border: '1px solid rgba(255,94,0,0.2)' }}>
          <SunMedium size={18} style={{ color: 'var(--c-orange)' }} />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">Consumption & Solar</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
            Enter actual usage by time period for the most accurate modelling
          </p>
        </div>
      </div>

      {/* ── TOU: Period kWh Entry (Primary) ── */}
      {tariff.type === 'tou' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
              Your Grid Import by Time Period
            </p>
            {hasBillData && (
              <button onClick={clearPeriodData}
                className="text-xs px-2.5 py-1 rounded-lg transition-all"
                style={{ color: 'rgba(255,255,255,0.4)', background: 'rgba(255,255,255,0.05)' }}>
                Clear
              </button>
            )}
          </div>

          {/* Primary period kWh inputs */}
          <div className="rounded-xl p-4 space-y-4"
            style={{ background: 'rgba(0,240,255,0.04)', border: '1px solid rgba(0,240,255,0.15)' }}>
            <div className="flex items-center gap-2 mb-1">
              <FileText size={14} style={{ color: 'var(--c-cyan)' }} />
              <span className="text-sm font-semibold text-white">kWh imported from grid — each rate period</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
              Enter how many kWh you imported from the grid during each period. Found on your TOU electricity bill.
              Total daily import and usage profile are calculated automatically — eliminating any need for manual profile selection.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <PeriodInput
                label="Peak" color="#ef4444"
                timeLabel={peakTimeLabel}
                value={data.billPeakKwh}
                onChange={v => updatePeriodKwh({ billPeakKwh: v })}
              />
              <PeriodInput
                label="Shoulder" color="#eab308"
                timeLabel={shoulderTimeLabel}
                value={data.billShoulderKwh}
                onChange={v => updatePeriodKwh({ billShoulderKwh: v })}
              />
              <PeriodInput
                label="Off-Peak" color="#3b82f6"
                timeLabel="all other"
                value={data.billOffPeakKwh}
                onChange={v => updatePeriodKwh({ billOffPeakKwh: v })}
              />
            </div>

            {hasBillData && (
              <div className="flex items-center justify-between pt-2 border-t"
                style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>Total daily grid import</span>
                <span className="text-base font-mono font-bold" style={{ color: 'var(--c-cyan)' }}>
                  {billTotal.toFixed(1)} kWh/day
                </span>
              </div>
            )}
          </div>

          {/* Usage distribution bars */}
          {hasBillData && (
            <div className="space-y-3">
              <div className="flex h-3 rounded-full overflow-hidden gap-0.5">
                <div style={{ width: `${peakPct}%`, background: '#ef4444' }} />
                <div style={{ width: `${shoulderPct}%`, background: '#eab308' }} />
                <div style={{ width: `${offPeakPct}%`, background: '#3b82f6' }} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--text-2)' }}>
                <span><span className="text-red-400">●</span> Peak {Math.round(peakPct)}% ({data.billPeakKwh.toFixed(1)} kWh)</span>
                <span><span className="text-yellow-400">●</span> Shoulder {Math.round(shoulderPct)}% ({data.billShoulderKwh.toFixed(1)} kWh)</span>
                <span><span style={{ color: '#3b82f6' }}>●</span> Off-peak {Math.round(offPeakPct)}% ({data.billOffPeakKwh.toFixed(1)} kWh)</span>
              </div>
            </div>
          )}

          {/* Clock */}
          <div className="rounded-xl p-4"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <TouClockFace tariff={tariff} />
          </div>

          {/* Manual override (collapsed by default if bill data present) */}
          {!hasBillData && (
            <div className="space-y-3">
              <button
                onClick={() => setShowManual(v => !v)}
                className="flex items-center gap-2 text-xs"
                style={{ color: 'rgba(255,255,255,0.4)' }}>
                <ChevronDown size={13} style={{ transform: showManual ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                No bill data? Adjust usage split manually
              </button>
              {showManual && (
                <div className="space-y-3 rounded-xl p-4"
                  style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    Drag to estimate your usage split — enter period kWh above for better accuracy.
                  </p>
                  {[
                    { label: 'Peak', color: '#ef4444', key: 'peakPercent' as const },
                    { label: 'Shoulder', color: '#eab308', key: 'shoulderPercent' as const },
                  ].map(({ label, color, key }) => (
                    <div key={key} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-medium text-white">
                          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: color }} />
                          {label}
                        </span>
                        <span className="text-sm font-mono font-semibold text-white">{data[key]}%</span>
                      </div>
                      <div className="relative h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
                        <div className="absolute left-0 top-0 h-full rounded-full" style={{ width: `${data[key]}%`, background: color }} />
                        <input type="range" min={0} max={key === 'peakPercent' ? 90 : 100 - data.peakPercent}
                          value={data[key]}
                          onChange={e => update({ [key]: parseInt(e.target.value) })}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </div>
                    </div>
                  ))}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-medium" style={{ color: 'var(--text-2)' }}>
                        <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: '#3b82f6' }} />
                        Off-Peak (auto)
                      </span>
                      <span className="text-sm font-mono font-semibold" style={{ color: 'var(--text-2)' }}>
                        {Math.max(0, 100 - data.peakPercent - data.shoulderPercent)}%
                      </span>
                    </div>
                  </div>
                  <NumberInput
                    label="Total daily grid import"
                    value={data.dailyGridImport}
                    onChange={v => update({ dailyGridImport: v })}
                    unit="kWh/day"
                    hint="Total electricity imported from the grid per day (from your bill)."
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Flat rate: total + daytime % ── */}
      {tariff.type === 'flat' && (
        <div className="space-y-5">
          <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
            Usage Data
          </p>
          <NumberInput
            label="Daily grid import"
            value={data.dailyGridImport}
            onChange={v => update({ dailyGridImport: v })}
            unit="kWh/day"
            hint="Total daily electricity import from your bill."
          />
          <div className="rounded-xl p-4 space-y-4"
            style={{ background: 'rgba(255,193,7,0.04)', border: '1px solid rgba(255,193,7,0.18)' }}>
            <div className="flex items-center gap-2">
              <Clock size={14} style={{ color: 'var(--c-yellow)' }} />
              <span className="text-sm font-semibold text-white">Daytime usage (8am–4pm)</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Flat rate — all usage costs the same. However, solar generates between 8am–4pm.
              The more of your usage that falls in this window, the stronger the solar case.
            </p>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white">Estimated daytime usage</span>
                <span className="text-xl font-mono font-bold" style={{ color: 'var(--c-yellow)' }}>
                  {data.dayTimePercent}%
                </span>
              </div>
              <div className="relative h-3 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
                <div className="absolute left-0 top-0 h-full rounded-full transition-all"
                  style={{ width: `${data.dayTimePercent}%`, background: 'var(--c-yellow)' }} />
                <input type="range" min={5} max={95} step={5} value={data.dayTimePercent}
                  onChange={e => update({ dayTimePercent: parseInt(e.target.value) })}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Mostly away', pct: 20, hint: 'Work outside home all day' },
                  { label: 'Typical home', pct: 40, hint: 'Mix of day/evening use' },
                  { label: 'Home all day', pct: 65, hint: 'WFH, retirees, young kids' },
                ].map(({ label, pct, hint }) => (
                  <button key={pct}
                    onClick={() => update({ dayTimePercent: pct })}
                    className="p-2 rounded-lg text-left transition-all"
                    style={{
                      background: data.dayTimePercent === pct ? 'rgba(255,193,7,0.12)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${data.dayTimePercent === pct ? 'rgba(255,193,7,0.3)' : 'rgba(255,255,255,0.07)'}`,
                    }}>
                    <p className="text-xs font-semibold" style={{ color: data.dayTimePercent === pct ? 'var(--c-yellow)' : 'rgba(255,255,255,0.7)' }}>
                      {label}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>{hint}</p>
                    <p className="text-xs font-mono font-bold mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>~{pct}%</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notes */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-white">Notes</label>
        <textarea
          placeholder="Any additional notes about this customer or their energy situation..."
          value={data.notes}
          onChange={e => update({ notes: e.target.value })}
          rows={3}
          className="w-full px-4 py-3 rounded-xl text-sm text-white placeholder:text-muted-foreground outline-none resize-none"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}
        />
      </div>

      {/* Existing Solar */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
          <span className="text-xs font-semibold tracking-widest uppercase px-3" style={{ color: 'var(--text-2)' }}>
            Existing Solar
          </span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
        </div>

        <ToggleCard
          icon={<Sun size={16} style={{ color: 'var(--c-yellow)' }} />}
          title="Existing Solar System"
          subtitle="Do you already have rooftop solar? Confirm system details below."
          value={data.hasSolar}
          onChange={v => update({ hasSolar: v })}
        />

        {data.hasSolar && (
          <div className="rounded-xl overflow-hidden"
            style={{ border: '1px solid rgba(226,255,49,0.25)', background: 'rgba(226,255,49,0.03)' }}>

            <div className="px-4 pt-4 pb-3 flex items-start gap-3"
              style={{ background: 'rgba(226,255,49,0.07)', borderBottom: '1px solid rgba(226,255,49,0.2)' }}>
              <AlertCircle size={16} style={{ color: 'var(--c-yellow)', flexShrink: 0, marginTop: 1 }} />
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--c-yellow)' }}>
                  Enter your system size below
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.5)' }}>
                  The installed kW is printed on your inverter or original install paperwork.
                  This is the most important figure for accurate modelling.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4">
              <NumberInput
                label="System size"
                value={data.existingSolarKw}
                onChange={v => update({ existingSolarKw: v })}
                unit="kW"
                hint="e.g. 6.6 kW"
                highlight
              />
              <NumberInput
                label="Daily solar export (from bill)"
                value={data.dailySolarExport}
                onChange={v => update({ dailySolarExport: v })}
                unit="kWh/day"
                hint="Export amount shown on your electricity bill."
              />
            </div>

            <div className="mx-4 mb-4 rounded-xl p-4"
              style={{ background: 'rgba(226,255,49,0.05)', border: '1px solid rgba(226,255,49,0.18)' }}>
              <p className="text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-1.5"
                style={{ color: 'var(--c-yellow)' }}>
                <span>☀</span> Calculated Solar Figures
              </p>
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>Estimated daily production:</span>
                  <span className="font-mono font-bold text-white text-sm sm:text-base">
                    {estimatedProduction} kWh
                    <span className="text-xs font-normal ml-2" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      ({data.existingSolarKw} kW × {SOLAR_PEAK_HOURS}h)
                    </span>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>Self-consumed solar:</span>
                  <span className="font-mono font-bold text-white text-sm sm:text-base">
                    {selfConsumed} kWh/day
                    <span className="text-xs font-normal ml-2" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      (production – export)
                    </span>
                  </span>
                </div>
                <div className="h-px my-1" style={{ background: 'rgba(226,255,49,0.2)' }} />
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span className="text-sm font-semibold text-white">True daily consumption:</span>
                  <span className="font-mono font-bold text-base sm:text-lg" style={{ color: 'var(--c-yellow)' }}>
                    {trueDailyConsumption} kWh/day
                    <span className="text-xs font-normal ml-2" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      (import + self-consumed)
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
