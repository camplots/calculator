import { Switch } from '@project/components/ui/switch';
import { cn } from '@project/components/lib/utils';
import { Tariff, windowOf, hourLabel, windowLabel } from '../lib/sim';
import { Rate } from './TariffControls';
import SliderField from './NumberField';

export const DEFAULT_CAP_KWH = 24;
/** South East Queensland Solar Sharer Offer: free power 11am–2pm, up to 24 kWh a day. */
export const SOLAR_SHARER = { window: { start: 11, end: 14 }, gridChargeRate: 0, freeCapKwh: DEFAULT_CAP_KWH as number | undefined };

const sel = 'rounded-lg border bg-background px-2 py-1.5 text-sm font-medium';

/** Edits the grid-charging window on a tariff: when it is, what's paid inside it, and the daily allowance of window-priced power.
 *  `optional` (the Tweak screen): the plan may have no special window price at all. */
export function WindowControls({ t, set, optional = false }: { t: Tariff; set: (t: Tariff) => void; optional?: boolean }) {
  const w = windowOf(t);
  const priced = t.gridChargeRate !== undefined;
  const sharer = priced && w.start === 11 && w.end === 14 && t.gridChargeRate === 0 && t.freeCapKwh === DEFAULT_CAP_KWH;
  const up = (p: Partial<Tariff>) => set({ ...t, ...p });
  const setStart = (start: number) => up({ window: { start, end: Math.max(start + 1, w.end) } });
  const setEnd = (end: number) => up({ window: { start: Math.min(w.start, end - 1), end } });
  return (
    <div className="space-y-3">
      {optional && (
        <label className="flex items-center justify-between gap-3 text-sm font-semibold">
          My plan has a special price in this window
          <Switch checked={priced} onCheckedChange={(v) => up(v ? { gridChargeRate: 0 } : { gridChargeRate: undefined, freeCapKwh: undefined })} />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => up({ ...SOLAR_SHARER })}
          className={cn('rounded-xl border p-2.5 text-left transition-colors', sharer ? 'border-[#13204b] bg-[#fff0a8] shadow-[3px_3px_0_#13204b]' : 'bg-muted/40 hover:bg-muted')}>
          <p className="text-sm font-semibold leading-tight">Solar Sharer</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">11am–2pm, no charge up to {DEFAULT_CAP_KWH} kWh a day (South East Qld)</p>
        </button>
        <button type="button" onClick={() => up({ freeCapKwh: undefined })}
          className={cn('rounded-xl border p-2.5 text-left transition-colors', !sharer ? 'border-[#13204b] bg-[#fff0a8] shadow-[3px_3px_0_#13204b]' : 'bg-muted/40 hover:bg-muted')}>
          <p className="text-sm font-semibold leading-tight">My own plan</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Set the hours, price and any daily limit yourself</p>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Window</span>
        <select className={sel} value={w.start} onChange={(e) => setStart(Number(e.target.value))} aria-label="Window starts">
          {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
        </select>
        <span>to</span>
        <select className={sel} value={w.end} onChange={(e) => setEnd(Number(e.target.value))} aria-label="Window ends">
          {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">{w.end - w.start} {w.end - w.start === 1 ? 'hour' : 'hours'}</span>
      </div>
      {priced && (
        <>
          <Rate label={`Price ${windowLabel(t)}`} value={t.gridChargeRate ?? 0} max={8} step={0.5} onChange={(v) => up({ gridChargeRate: Math.min(8, v) })} />
          <label className="flex items-center justify-between gap-3 text-sm font-semibold">
            Daily limit on window-priced power
            <Switch checked={t.freeCapKwh !== undefined} onCheckedChange={(v) => up({ freeCapKwh: v ? DEFAULT_CAP_KWH : undefined })} />
          </label>
          {t.freeCapKwh !== undefined && (
            <SliderField label="Window price applies to the first" unit="kWh/day" value={t.freeCapKwh} min={4} max={60} step={1} onChange={(v) => up({ freeCapKwh: v })} />
          )}
        </>
      )}
    </div>
  );
}
