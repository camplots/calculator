import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SOURCES, Step, fmtTime } from '../lib/sim';

const ticks = [0, 6, 12, 18, 24];
const tick = (h: number) => (h === 12 ? 'noon' : h % 24 === 0 ? '12am' : h < 12 ? `${h}am` : `${h - 12}pm`);
const niceTop = (v: number) => {
  if (v <= 0) return 1;
  const step = v <= 2 ? 0.5 : v <= 5 ? 1 : v <= 20 ? 2 : 5;
  return Math.ceil(v / step) * step;
};

export function SupplyChart({ steps, hour }: { steps: Step[]; hour: number }) {
  const peak = Math.max(0, ...steps.map((s) => SOURCES.reduce((a, src) => a + (Number((s as any)[src.key]) || 0), 0)));
  const top = niceTop(peak * 1.15);
  return (
    <div>
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={steps} margin={{ top: 12, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={ticks} tickFormatter={tick} fontSize={11} stroke="hsl(var(--muted-foreground))" />
          <YAxis domain={[0, top]} allowDataOverflow={false} fontSize={11} stroke="hsl(var(--muted-foreground))" unit=" kW" width={52} tickFormatter={(v: number) => `${+v.toFixed(1)}`} />
          <Tooltip labelFormatter={(h) => fmtTime(Number(h))} formatter={(v: number) => `${v.toFixed(2)} kW`} />
          {SOURCES.map((s) => (
            <Area key={s.key} type="linear" dataKey={s.key} name={s.label} stackId="1" stroke="none" fill={s.color} fillOpacity={1} isAnimationActive={false} />
          ))}
          <ReferenceLine x={hour} stroke="hsl(var(--foreground))" strokeWidth={1.5} />
        </AreaChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mt-2">
        {SOURCES.map((s) => <span key={s.key}><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-[-1px]" style={{ background: s.color }} />{s.label}</span>)}
      </div>
    </div>
  );
}

export function BatteryChart({ steps, hour, cap }: { steps: Step[]; hour: number; cap: number }) {
  const layers = [
    { key: 'socOld', label: 'From yesterday', color: 'hsl(var(--chart-3))' },
    { key: 'socSun', label: 'From your sun', color: 'hsl(var(--chart-2))' },
    { key: 'socGrid', label: 'From the grid', color: 'hsl(var(--chart-4))' },
  ];
  // Clamp tiny float overshoot so a full battery reads as a clean flat line at capacity.
  const data = steps.map((s) => {
    const total = s.socOld + s.socSun + s.socGrid;
    const k = cap > 0 && total > cap ? cap / total : 1;
    return { hour: s.hour, socOld: s.socOld * k, socSun: s.socSun * k, socGrid: s.socGrid * k };
  });
  const top = niceTop(Math.max(cap, 1) * 1.25);
  return (
    <div>
      <ResponsiveContainer width="100%" height={190}>
        <AreaChart data={data} margin={{ top: 12, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="hour" type="number" domain={[0, 24]} ticks={ticks} tickFormatter={tick} fontSize={11} stroke="hsl(var(--muted-foreground))" />
          <YAxis domain={[0, top]} fontSize={11} stroke="hsl(var(--muted-foreground))" unit=" kWh" width={58} tickFormatter={(v: number) => `${+v.toFixed(1)}`} />
          <Tooltip labelFormatter={(h) => fmtTime(Number(h))} formatter={(v: number) => `${v.toFixed(2)} kWh`} />
          {layers.map((l) => (
            <Area key={l.key} type="linear" dataKey={l.key} name={l.label} stackId="1" stroke="none" fill={l.color} fillOpacity={1} isAnimationActive={false} />
          ))}
          {cap > 0 && (
            <ReferenceLine y={cap} stroke="hsl(var(--chart-2))" strokeWidth={1.5} strokeDasharray="5 4"
              label={{ value: `Full · ${cap.toFixed(1)} kWh`, position: 'insideTopLeft', fontSize: 10, fill: 'hsl(var(--muted-foreground))', dy: -14 }} />
          )}
          <ReferenceLine x={hour} stroke="hsl(var(--foreground))" strokeWidth={1.5} />
        </AreaChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mt-2">
        {layers.map((s) => <span key={s.key}><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-[-1px]" style={{ background: s.color }} />{s.label}</span>)}
        {cap > 0 && <span><i className="inline-block w-4 border-t-2 border-dashed mr-1.5 align-middle" style={{ borderColor: 'hsl(var(--chart-2))' }} />Full capacity</span>}
      </div>
    </div>
  );
}
