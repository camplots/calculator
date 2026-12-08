import { Clock, Info, ToggleLeft, Timer } from 'lucide-react';
import { TariffData } from './CalculatorTypes';
import { formatHour } from '@/lib/energyCalc';
import TouClockFace from './TouClockFace';

interface Props { data: TariffData; onChange: (d: TariffData) => void; }

function RateInput({ label, prefix, value, onChange, hint }: {
  label: string; prefix: string; value: number;
  onChange: (v: number) => void; hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-white">{label}</label>
      <div className="flex items-center rounded-xl overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}>
        <span className="px-3 py-3 text-sm font-mono border-r"
          style={{ color: 'var(--text-2)', borderColor: 'rgba(255,255,255,0.08)' }}>{prefix}</span>
        <input
          type="number" step="0.01" min="0"
          value={value}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          onFocus={e => e.target.select()}
          className="flex-1 px-3 py-3 text-sm text-white bg-transparent outline-none font-mono"
        />
      </div>
      {hint && <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>{hint}</p>}
    </div>
  );
}

function HourSelect({ label, value, onChange }: {
  label: string; value: number; onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-white">{label}</label>
      <select
        value={value}
        onChange={e => onChange(parseInt(e.target.value))}
        className="w-full px-4 py-3 rounded-xl text-sm text-white outline-none appearance-none"
        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}
      >
        {Array.from({ length: 24 }, (_, h) => (
          <option key={h} value={h} style={{ background: '#0a0a0f' }}>{formatHour(h)}</option>
        ))}
      </select>
    </div>
  );
}

function Toggle({ on, onToggle, accentColor = 'var(--c-cyan)' }: {
  on: boolean; onToggle: () => void; accentColor?: string;
}) {
  return (
    <button
      onClick={onToggle}
      className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0"
      style={{ background: on ? accentColor : 'rgba(255,255,255,0.15)' }}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );
}

export default function Step2Tariff({ data, onChange }: Props) {
  const update = (patch: Partial<TariffData>) => onChange({ ...data, ...patch });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(226,255,49,0.08)', border: '1px solid rgba(226,255,49,0.18)' }}>
          <Clock size={18} style={{ color: 'var(--c-yellow)' }} />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">Tariff & Rates</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>Electricity plan, rates & TOU hours</p>
        </div>
      </div>

      {/* Plan detection banner */}
      <div className="rounded-xl p-4 flex items-start gap-3"
        style={{ background: 'rgba(0,240,255,0.06)', border: '1px solid rgba(0,240,255,0.2)' }}>
        <Info size={16} style={{ color: 'var(--c-cyan)', flexShrink: 0, marginTop: 2 }} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white">
            {data.type === 'tou' ? 'Time-of-Use plan detected' : 'Flat-rate plan set'}
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
            {data.type === 'tou'
              ? "Your bill shows separate peak / shoulder / off-peak charges. Adjust if anything looks off."
              : "Single usage rate across all hours. Switch to TOU if you have time-varying rates."}
          </p>
          <button
            className="text-xs mt-2 uppercase tracking-widest underline underline-offset-2"
            style={{ color: 'var(--c-yellow)' }}
            onClick={() => update({ type: data.type === 'tou' ? 'flat' : 'tou' })}
          >
            {data.type === 'tou' ? 'Not right? Switch to flat-rate layout' : 'Switch to time-of-use layout'}
          </button>
        </div>
      </div>

      {/* Electricity charges */}
      <div className="space-y-4">
        <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
          Electricity Charges ($/kWh)
        </p>
        {data.type === 'tou' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <RateInput label="Peak rate" prefix="$" value={data.peakRate}
              onChange={v => update({ peakRate: v })} hint={`e.g. $${data.peakRate.toFixed(2)}/kWh`} />
            <RateInput label="Shoulder rate" prefix="$" value={data.shoulderRate}
              onChange={v => update({ shoulderRate: v })} hint={`e.g. $${data.shoulderRate.toFixed(2)}/kWh`} />
            <RateInput label="Off-Peak rate" prefix="$" value={data.offPeakRate}
              onChange={v => update({ offPeakRate: v })} hint={`e.g. $${data.offPeakRate.toFixed(2)}/kWh`} />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <RateInput label="Usage rate" prefix="$" value={data.flatRate}
              onChange={v => update({ flatRate: v })} hint="e.g. $0.30/kWh (all hours)" />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <RateInput label="Daily supply charge" prefix="$" value={data.dailySupplyCharge}
            onChange={v => update({ dailySupplyCharge: v })} hint="e.g. $1.31/day" />
          <RateInput label="Feed-in tariff (export)" prefix="$" value={data.feedInTariff}
            onChange={v => update({ feedInTariff: v })} hint="e.g. $0.07/kWh (0 if none)" />
        </div>
      </div>

      {/* TOU hours + clock */}
      {data.type === 'tou' && (
        <div className="space-y-5">
          <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
            Time-of-Use Hours
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <HourSelect label="Peak start" value={data.peakStartHour}
              onChange={v => update({ peakStartHour: v })} />
            <HourSelect label="Peak end" value={data.peakEndHour}
              onChange={v => update({ peakEndHour: v })} />
            <HourSelect label="Shoulder start" value={data.shoulderStartHour}
              onChange={v => update({ shoulderStartHour: v })} />
            <HourSelect label="Shoulder end" value={data.shoulderEndHour}
              onChange={v => update({ shoulderEndHour: v })} />
          </div>
          <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
            Off-peak fills all remaining hours automatically.
          </p>

          {/* Clock face preview */}
          <div className="rounded-xl p-5"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <TouClockFace tariff={data} />
          </div>
        </div>
      )}

      {/* CL2 / Controlled Load */}
      <div className="space-y-3">
        <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
          Controlled Load
        </p>
        <div className="flex items-start sm:items-center justify-between gap-3 p-4 rounded-xl"
          style={{
            background: data.isCappedPlan ? 'rgba(255,94,0,0.06)' : 'rgba(255,255,255,0.03)',
            border: `1px solid ${data.isCappedPlan ? 'rgba(255,94,0,0.3)' : 'rgba(255,255,255,0.08)'}`,
          }}>
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: data.isCappedPlan ? 'rgba(255,94,0,0.15)' : 'rgba(255,255,255,0.06)' }}>
              <ToggleLeft size={16} style={{ color: data.isCappedPlan ? 'var(--c-orange)' : 'var(--text-2)' }} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white flex items-center gap-2 flex-wrap">
                <span>Controlled Load (CL2)</span>
                <span className="text-xs px-2 py-0.5 rounded-full font-bold"
                  style={{
                    background: data.isCappedPlan ? 'rgba(34,197,94,0.2)' : 'rgba(255,255,255,0.1)',
                    color: data.isCappedPlan ? '#86efac' : 'var(--text-2)',
                  }}>
                  {data.isCappedPlan ? '● ON' : 'OFF'}
                </span>
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                Separate metered load — hot water heating. Look for "CL1", "CL2" or "Tariff 31/33" on the bill.
              </p>
            </div>
          </div>
          <Toggle on={data.isCappedPlan} onToggle={() => update({ isCappedPlan: !data.isCappedPlan })} accentColor="var(--c-yellow)" />
        </div>

        {data.isCappedPlan && (
          <div className="rounded-xl p-4 space-y-3"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.09)' }}>
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ background: 'rgba(255,94,0,0.1)', border: '1px solid rgba(255,94,0,0.2)' }}>
                <Timer size={16} style={{ color: 'var(--c-orange)' }} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white">Add Hot Water Timer Switch</p>
                <p className="text-xs leading-relaxed mt-1.5" style={{ color: 'var(--text-2)' }}>
                  Reschedules the hot water element to fire during peak solar hours (10am–3pm),
                  powering the household's biggest single appliance from sunlight.
                </p>
              </div>
            </div>
            <button
              onClick={() => update({ hasHWTimer: !data.hasHWTimer })}
              className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-sm font-bold transition-all"
              style={data.hasHWTimer ? {
                background: 'rgba(34,197,94,0.15)',
                border: '1px solid rgba(34,197,94,0.4)',
                color: '#86efac',
              } : {
                background: 'var(--c-yellow)',
                color: '#050505',
              }}
            >
              {data.hasHWTimer ? '✓ Added' : 'Add to system'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
