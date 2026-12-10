import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Tariff, windowOf } from '../lib/sim';
import { cn } from '@project/components/lib/utils';
import SliderField, { StepperField, NumberBox } from './NumberField';
import RateClock, { hoursText } from './RateClock';

const RANGES: Record<string, [number, number]> = { 'c/kWh': [80, 0.5], 'c/day': [300, 1], '$/kW': [3000, 50], '$/kWh': [2000, 25], '%/yr': [10, 0.5], W: [700, 5] };

export function Rate({ label, value, onChange, unit = 'c/kWh', min, max, step, hint, boxes }: { label: string; value: number; onChange: (v: number) => void; unit?: string; min?: number; max?: number; step?: number; hint?: React.ReactNode; boxes?: boolean }) {
  const [m, s] = RANGES[unit] ?? [100, 1];
  // boxes: a typed figure with − / + (the bill form), rather than a slider
  if (boxes && unit === 'c/day') return (
    <div className="space-y-1.5">
      <label htmlFor="rate-supply" className="block text-sm font-semibold text-foreground leading-tight">{label}</label>
      <div className="flex w-full max-w-[9rem]"><NumberBox id="rate-supply" value={value} unit={unit} max={max ?? m * 2} blank placeholder="" onChange={onChange} className="flex-1 w-auto" /></div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
  if (boxes) return <StepperField label={label} value={value} onChange={onChange} unit={unit} min={0} max={max ?? m * 2} step={step ?? (unit === 'c/kWh' ? 1 : s)} help={hint} />;
  return <SliderField label={label} value={value} onChange={onChange} unit={unit} min={min} max={max ?? m} step={step ?? s} hint={hint} />;
}

export const PRICE_MIN = 15, PRICE_MAX = 50;

/** Feed-in tariff, with an optional two-stage rate (e.g. 10c for the first 10 kWh a day, then 3c). */
export function FeedIn({ t, up, boxes }: { t: Tariff; up: (p: Partial<Tariff>) => void; boxes?: boolean }) {
  const tier = t.feedInTier;
  return (
    <div className="space-y-3">
      <Rate boxes={boxes} label={tier ? 'Feed-in — first stage' : 'Feed-in tariff'} value={t.feedIn} min={2} max={boxes ? 99 : 20} onChange={(feedIn) => up({ feedIn })}
        hint="Exports are limited to 5 kW at any one time on single-phase homes (the export limit)." />
      <button type="button" onClick={() => up({ feedInTier: tier ? undefined : { firstKwh: 10, rate2: 3 } })}
        className={cn('w-full rounded-xl border-2 px-3 py-2 text-sm font-semibold transition', tier ? 'border-primary bg-primary/10' : 'border-dashed hover:bg-muted')}>
        {tier ? '✓ Two-stage feed-in (tap to remove)' : '+ My feed-in has two stages (e.g. 10c then 3c)'}
      </button>
      {tier && (
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 rounded-xl bg-muted/50 p-3">
          {boxes
            ? <StepperField label="First stage applies to" unit="kWh/day" value={tier.firstKwh} max={30} step={0.5} onChange={(v) => up({ feedInTier: { ...tier, firstKwh: v } })} />
            : <SliderField label="First stage applies to" unit="kWh/day" value={tier.firstKwh} max={30} step={0.5} onChange={(v) => up({ feedInTier: { ...tier, firstKwh: v } })} />}
          <Rate boxes={boxes} label="Rate for the rest" value={tier.rate2} min={2} max={boxes ? 99 : 20} onChange={(v) => up({ feedInTier: { ...tier, rate2: v } })} />
        </div>
      )}
    </div>
  );
}

/** The time-of-use hours are marked on the 24-hour rate clock. */
export { RateClock as HourGrid, hoursText };

export default function TariffControls({ t, set }: { t: Tariff; set: (t: Tariff) => void }) {
  const up = (p: Partial<Tariff>) => set({ ...t, ...p });
  return (
    <div className="space-y-5">
      <Tabs value={t.mode} onValueChange={(v) => up({ mode: v as Tariff['mode'] })}>
        <TabsList className="grid grid-cols-2 w-full">
          <TabsTrigger value="flat">Flat rate</TabsTrigger>
          <TabsTrigger value="tou">Time of use</TabsTrigger>
        </TabsList>
      </Tabs>
      {t.mode === 'flat' ? (
        <Rate label="Grid electricity" min={PRICE_MIN} max={PRICE_MAX} value={t.flat} onChange={(v) => up({ flat: v })} />
      ) : (
        <div className="space-y-4">
          <Rate label="Peak" min={PRICE_MIN} max={PRICE_MAX} value={t.peak} onChange={(v) => up({ peak: v })} />
          <Rate label="Shoulder" min={PRICE_MIN} max={PRICE_MAX} value={t.shoulder} onChange={(v) => up({ shoulder: v })} />
          <Rate label="Off-peak" min={PRICE_MIN} max={PRICE_MAX} value={t.offpeak} onChange={(v) => up({ offpeak: v })} />
          <RateClock hours={t.hours} onChange={(hours) => up({ hours })} window={t.gridChargeRate !== undefined ? windowOf(t) : undefined} />
        </div>
      )}
      <FeedIn t={t} up={up} />
      <Rate label="Daily supply" unit="c/day" value={t.supply} onChange={(v) => up({ supply: v })} />
    </div>
  );
}
