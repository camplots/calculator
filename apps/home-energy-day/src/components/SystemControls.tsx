import { Slider } from './TouchSlider';
import { Switch } from '@project/components/ui/switch';
import { Label } from '@project/components/ui/label';
import { MAX_PV, MAX_PV_BATT, Settings, maxPv, windowLabel } from '../lib/sim';
import { BATTERY_SIZES, MIN_NEW_PV, THREE_PHASE_CAP, fmtKw, inverterFor } from '../lib/optimise';
import { WindowControls } from './WindowControls';

type Props = { s: Settings; set: (p: Partial<Settings>) => void; panelKw: number; existingBatt?: number };

export function Ctl({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <div className="flex justify-between text-sm font-semibold">
        <span>{label}</span>
        <span className="tnum text-muted-foreground font-medium">{value}</span>
      </div>
      {children}
    </div>
  );
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export default function SystemControls({ s, set, panelKw, existingBatt = 0 }: Props) {
  const tp = !!s.threePhase;
  const total = s.existingPv + s.newPv;
  const limit = maxPv(s.cap > 0);
  const maxN = Math.max(0, Math.floor((limit - s.existingPv) / panelKw + 1e-9));
  const minN = Math.ceil(MIN_NEW_PV / panelKw - 1e-9);
  const n = Math.min(maxN, Math.round(s.newPv / panelKw));
  // a battery can't be installed without solar: with no existing system, a chosen battery keeps at least the minimum new array
  const needsSolar = s.cap > 0 && s.existingPv <= 0;
  const setPanels = (v: number) => {
    let k = v >= minN ? Math.min(v, maxN) : v >= minN / 2 && maxN >= minN ? minN : 0;
    if (needsSolar && maxN >= minN) k = Math.max(k, minN);
    set({ newPv: k > 0 ? r3(k * panelKw) : 0 });
  };

  // batteries come in set sizes (9.6–25.6 kWh in 3.2 kWh steps, 16–48 kWh in 8 kWh steps)
  const sizes = existingBatt > 0 ? [existingBatt, ...BATTERY_SIZES.filter((c) => c > existingBatt)] : [0, ...BATTERY_SIZES];
  const idx = sizes.reduce((best, c, i) => (Math.abs(c - s.cap) < Math.abs(sizes[best] - s.cap) ? i : best), 0);
  const setCap = (i: number) => {
    const cap = sizes[i];
    const patch: Partial<Settings> = { cap, inverter: inverterFor(cap, tp) };
    // choosing a battery with no solar at all adds the minimum system
    if (cap > 0 && s.existingPv <= 0 && s.newPv < minN * panelKw - 1e-6) patch.newPv = r3(minN * panelKw);
    // without a battery the whole array is limited to 13.3 kW
    if (cap <= 0 && total > MAX_PV + 1e-6) {
      const keep = Math.floor((MAX_PV - s.existingPv) / panelKw + 1e-9);
      patch.newPv = keep >= minN ? r3(keep * panelKw) : 0;
    }
    set(patch);
  };
  const setPhase = (v: boolean) => set({ threePhase: v, exportLimit: v ? 15 : 5, inverter: inverterFor(s.cap, v) });

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {s.existingPv > 0 && (
          <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 text-sm">
            <span className="font-semibold">Your existing solar</span>
            <span className="tnum font-bold">{s.existingPv.toFixed(1)} kW</span>
          </div>
        )}
        <Ctl label={s.existingPv > 0 ? 'Additional solar to add' : 'New solar to add'} value={n > 0 ? `${n} panels · ${fmtKw(s.newPv)} kW` : 'None'}>
          <Slider min={needsSolar ? minN : 0} max={Math.max(1, maxN)} step={1} value={[n]} disabled={maxN < minN} onValueChange={([v]) => setPanels(v)} />
          <p className="text-[11px] text-muted-foreground">
            {maxN < minN
              ? `Not enough room for a ${MIN_NEW_PV} kW system${s.cap > 0 ? '' : ` — add a battery to go up to ${MAX_PV_BATT} kW in total`}.`
              : `${Math.round(panelKw * 1000)} W panels; new systems start at ${minN} panels (${fmtKw(minN * panelKw)} kW).${needsSolar ? ' A battery needs solar, so this can’t go lower while a battery is selected.' : ''}${s.cap > 0 ? '' : ` Add a battery to go beyond ${MAX_PV} kW in total, up to ${MAX_PV_BATT} kW.`}`}
          </p>
        </Ctl>
        <div>
          <div className="flex h-3 rounded-full overflow-hidden bg-muted">
            <div className="bg-amber-500" style={{ width: `${(s.existingPv / MAX_PV_BATT) * 100}%` }} />
            <div className="bg-[hsl(var(--chart-2))]" style={{ width: `${(s.newPv / MAX_PV_BATT) * 100}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground mt-1.5 tnum">
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-500 mr-1" />Existing {s.existingPv.toFixed(1)} kW</span>
            <span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-[hsl(var(--chart-2))] mr-1" />New {fmtKw(s.newPv)} kW</span>
            <span className="font-semibold text-foreground">{total.toFixed(1)} / {limit} kW array limit</span>
          </div>
          <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm tnum">
            {s.existingPv > 0
              ? <>Existing <b>{s.existingPv.toFixed(1)} kW</b> + adding <b>{fmtKw(s.newPv)} kW</b> = <b>{total.toFixed(1)} kW total</b></>
              : <>Adding <b>{fmtKw(s.newPv)} kW</b> of solar</>}
          </p>
        </div>
      </div>
      <Ctl label="Battery size (usable)" value={s.cap > 0 ? `${fmtKw(s.cap)} kWh` : 'None'}>
        <Slider min={0} max={sizes.length - 1} step={1} value={[idx]} onValueChange={([v]) => setCap(v)} />
        <p className="text-[11px] text-muted-foreground">Sizes: {BATTERY_SIZES.map(fmtKw).join(' · ')} kWh.{s.existingPv <= 0 ? ' A battery needs solar: with no existing system, choosing one adds the minimum solar system.' : ''}</p>
      </Ctl>
      <Ctl label="Inverter / charge rate" value={s.cap > 0 ? `${s.inverter} kW` : '—'}>
        <div className="flex items-start justify-between gap-4 rounded-xl bg-muted/60 p-3">
          <div>
            <Label htmlFor="tp" className="font-semibold">My home has 3-phase power</Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              {tp ? `10 kW inverter up to ${THREE_PHASE_CAP} kWh, stepping up to 20 kW for larger batteries.` : 'Single-phase homes use a 10 kW inverter.'}
            </p>
          </div>
          <Switch id="tp" checked={tp} onCheckedChange={setPhase} />
        </div>
      </Ctl>
      <div className="space-y-3 rounded-xl bg-muted/60 p-3.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Label htmlFor="gc" className="font-semibold">Bi-directional charging</Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              Charge the battery from the grid {windowLabel(s.tariff)}, topping up at the inverter rate. The battery holds during this window.
            </p>
          </div>
          <Switch id="gc" checked={s.gridCharge} onCheckedChange={(v) => set({ gridCharge: v })} />
        </div>
        {s.gridCharge && <WindowControls t={s.tariff} set={(tariff) => set({ tariff })} optional />}
      </div>
    </div>
  );
}
