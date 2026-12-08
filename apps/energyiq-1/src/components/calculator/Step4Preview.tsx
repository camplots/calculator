import { useState, useEffect, useMemo, useRef } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { simulateDay, formatHour, getTariffPeriod } from '@/lib/energyCalc';
import { TariffData, ConsumptionData } from './CalculatorTypes';
import EnergyScene from './EnergyScene';

interface Props { tariff: TariffData; consumption: ConsumptionData; }

const HOUR_DESCRIPTIONS: Record<number, string> = {
  0: "Only fridge, standby loads and the modem are running. Off-peak rates active.",
  1: "Deep overnight. Minimal draw. Home in standby mode.",
  2: "Only fridge, standby loads and the modem are running. Off-peak rates active.",
  3: "Pre-dawn stillness. Off-peak rates still active.",
  4: "Early morning. Household begins to stir.",
  5: "Hot water system may cycle on off-peak. Alarm clocks triggering.",
  6: "Morning underway — kettle, shower, getting ready for the day.",
  7: "Shoulder period begins. Breakfast loads active.",
  8: "High morning usage. Multiple appliances drawing power simultaneously.",
  9: "Post-morning peak. Activity settling into daytime pattern.",
  10: "Midday approach. Solar generation building strongly.",
  11: "Solar output near peak. Surplus starting to charge battery or export to grid.",
  12: "Solar at maximum output. Battery charging from surplus.",
  13: "Peak solar generation. Maximum self-consumption achieved.",
  14: "Solar output tapering from peak. Battery continues charging.",
  15: "Afternoon. Solar still contributing. Battery near full charge.",
  16: "Peak tariff period begins. Battery begins discharging to offset expensive rates.",
  17: "Evening peak — cooking, TV, heating/cooling all running. Battery providing peak cover.",
  18: "Household activity at its highest. Battery discharge offsetting grid.",
  19: "Post-dinner loads. Battery providing ongoing peak support.",
  20: "Peak rates until 9pm. Evening entertainment loads active.",
  21: "Peak period ends. Off-peak rates resume. Wind-down begins.",
  22: "Evening settling. TV, lighting winding down.",
  23: "Late night. Minimal loads active. Fridge, modem, standby devices.",
};

const PERIOD_LABELS: Record<number, string> = {
  0: 'DEEP NIGHT', 1: 'DEEP NIGHT', 2: 'DEEP NIGHT', 3: 'DEEP NIGHT',
  4: 'EARLY MORNING', 5: 'EARLY MORNING',
  6: 'MORNING', 7: 'MORNING', 8: 'MORNING',
  9: 'DAYTIME', 10: 'DAYTIME', 11: 'DAYTIME',
  12: 'SOLAR PEAK', 13: 'SOLAR PEAK', 14: 'SOLAR PEAK',
  15: 'AFTERNOON', 16: 'AFTERNOON',
  17: 'EVENING PEAK', 18: 'EVENING PEAK', 19: 'EVENING PEAK', 20: 'EVENING PEAK',
  21: 'NIGHT', 22: 'NIGHT', 23: 'NIGHT',
};

const SPEEDS = [1, 3, 8];
const CYCLE_SECONDS = 33;

export default function Step4Preview({ tariff, consumption }: Props) {
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(3);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const hourly = useMemo(() =>
    simulateDay(
      consumption.dailyGridImport,
      consumption.hasSolar ? consumption.existingSolarKw : 0,
      consumption.hasBattery ? consumption.existingBatteryKwh : 0,
      tariff,
      consumption.peakPercent,
      consumption.shoulderPercent,
      false
    ), [consumption, tariff]);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (!playing) return;
    const ms = (CYCLE_SECONDS * 1000) / (24 * speed);
    intervalRef.current = setInterval(() => setHour(h => (h + 1) % 24), ms);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [playing, speed]);

  const h = hourly[hour];
  const period = getTariffPeriod(hour, tariff);
  const dailyConsumption = hourly.reduce((s, r) => s + r.consumption, 0);
  const dailyImport = hourly.reduce((s, r) => s + r.gridImport, 0);
  const selfSuff = dailyConsumption > 0
    ? Math.max(0, Math.min(100, (1 - dailyImport / dailyConsumption) * 100))
    : 0;
  const cycleSeconds = Math.round(CYCLE_SECONDS / speed);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(0,240,255,0.08)', border: '1px solid rgba(0,240,255,0.18)' }}>
          <span style={{ fontSize: 18 }}>⚡</span>
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">Energy Preview</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>Live 24-hour animated energy simulation</p>
        </div>
      </div>

      {/* Live banner */}
      <div className="flex items-start gap-3 p-3 rounded-xl text-sm"
        style={{ background: 'rgba(0,240,255,0.06)', border: '1px solid rgba(0,240,255,0.15)' }}>
        <span className="w-2 h-2 rounded-full bg-green-400 mt-1 flex-shrink-0 pulse-dot" />
        <p style={{ color: 'var(--text-2)' }}>
          <span className="font-semibold text-white">Live simulation</span> based on the data entered —
          replaying 24 hours in ~{cycleSeconds}s. Watch energy flow between solar, battery, home and the grid.
        </p>
      </div>

      {/* Controls */}
      <div className="space-y-3 sm:space-y-0">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <button onClick={() => setPlaying(p => !p)}
            className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={{ background: 'rgba(255,255,255,0.08)', color: 'white' }}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button onClick={() => { setHour(0); setPlaying(true); }}
            className="p-2 rounded-lg transition-all"
            style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--text-2)' }}>
            <RotateCcw size={14} />
          </button>
          {SPEEDS.map(s => (
            <button key={s} onClick={() => setSpeed(s)}
              className="px-2.5 sm:px-3 py-2 rounded-lg text-sm font-mono font-semibold transition-all"
              style={{
                background: speed === s ? 'rgba(0,240,255,0.15)' : 'rgba(255,255,255,0.06)',
                color: speed === s ? 'var(--c-cyan)' : 'var(--text-2)',
                border: `1px solid ${speed === s ? 'rgba(0,240,255,0.3)' : 'transparent'}`,
              }}>{s}×</button>
          ))}
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <span className="text-xs sm:text-sm font-mono" style={{ color: 'var(--c-cyan)' }}>
              ~{cycleSeconds}s
            </span>
            <span className="text-lg sm:text-xl font-display font-bold" style={{ color: 'var(--c-yellow)' }}>
              {formatHour(hour)}
            </span>
          </div>
        </div>
      </div>

      {/* Scene */}
      <EnergyScene hourData={h} hour={hour} tariff={tariff} consumption={consumption} />

      {/* Status cards */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {[
          { label: 'SOLAR', value: h.solarGen > 0 ? `${h.solarGen.toFixed(2)} kW` : 'No solar', color: '#eab308', active: h.solarGen > 0 },
          { label: 'CONSUMPTION', value: `${h.consumption.toFixed(2)} kW`, color: '#f97316', active: true },
          { label: 'BATTERY', value: h.batterySoC > 0 ? `${h.batterySoC.toFixed(1)} kWh` : 'Not installed', color: '#22c55e', active: h.batterySoC > 0 },
          { label: 'GRID', value: h.gridImport > 0.01 ? `Importing ${h.gridImport.toFixed(2)} kW` : h.solarToGrid > 0.01 ? `Exporting ${h.solarToGrid.toFixed(2)} kW` : 'Balanced', color: '#f87171', active: true },
        ].map(c => (
          <div key={c.label} className="p-3 rounded-xl space-y-1"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-xs font-semibold tracking-widest" style={{ color: 'var(--text-2)' }}>{c.label}</p>
            <p className="text-sm font-semibold" style={{ color: c.active ? c.color : 'var(--text-2)' }}>{c.value}</p>
          </div>
        ))}
      </div>

      {/* What's happening */}
      <div className="p-4 rounded-xl space-y-2"
        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
            ⚡ What's happening at {formatHour(hour)}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
            style={{ background: 'rgba(0,240,255,0.1)', color: 'var(--c-cyan)' }}>
            {PERIOD_LABELS[hour]}
          </span>
        </div>
        <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.8)' }}>
          {HOUR_DESCRIPTIONS[hour]}
        </p>
      </div>

      {/* Daily summary */}
      <div className="p-4 rounded-xl space-y-3"
        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
          ⚡ Daily Energy Summary
        </p>
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {[
            { label: 'Consumption', value: `${dailyConsumption.toFixed(1)} kWh` },
            { label: 'Grid Import', value: `${dailyImport.toFixed(1)} kWh` },
            { label: 'Self-Suff.', value: `${selfSuff.toFixed(0)}%` },
          ].map(s => (
            <div key={s.label}>
              <p className="text-[10px] sm:text-xs uppercase tracking-widest mb-1" style={{ color: 'var(--text-2)' }}>{s.label}</p>
              <p className="text-sm sm:text-base font-semibold font-mono text-white">{s.value}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
