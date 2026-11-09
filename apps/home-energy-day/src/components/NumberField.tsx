import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { Slider } from './TouchSlider';
import { cn } from '@project/components/lib/utils';

/**
 * Compact number box that can be cleared while typing and selects its contents on focus. With `blank`, a box left empty stays
 * empty (the value becomes NaN, "not entered") rather than turning into 0.
 */
export function NumberBox({ value, onChange, unit, max, className, blank, placeholder, id }: { value: number; onChange: (v: number) => void; unit: string; max?: number; className?: string; blank?: boolean; placeholder?: string; id?: string }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(Number.isFinite(value) ? String(+value.toFixed(2)) : ''); }, [value, focused]);
  return (
    <div className={cn('relative w-[7.5rem] shrink-0', className)}>
      <Input id={id} type="number" inputMode="decimal" min={0} step="any" value={text} placeholder={placeholder} className="h-10 pr-12 text-right tnum text-base font-semibold shadow-inner bg-background placeholder:font-normal placeholder:text-muted-foreground/60"
        onFocus={(e) => { setFocused(true); e.currentTarget.select(); }}
        onBlur={() => { setFocused(false); if (text === '') onChange(blank ? NaN : 0); }}
        onChange={(e) => { setText(e.target.value); if (e.target.value !== '') onChange(Math.min(max ?? Infinity, Math.max(0, Number(e.target.value) || 0))); }} />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>
    </div>
  );
}

/** Slider with a small editable value box for exact figures. */
export default function SliderField({ label, value, onChange, unit, min = 0, max, step, hint }: {
  label: string; value: number; onChange: (v: number) => void; unit: string; min?: number; max: number; step: number; hint?: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground leading-tight">{label}</span>
        <NumberBox value={value} onChange={onChange} unit={unit} />
      </div>
      <Slider min={min} max={Math.max(max, value)} step={step} value={[value]} onValueChange={([v]) => onChange(+v.toFixed(2))} aria-label={label} />
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

/**
 * A figure typed in (or nudged with − / +), for exact numbers copied off a bill. Starts empty until the visitor enters it.
 */
export function StepperField({ label, value, onChange, unit, step, min = 0, max, help, placeholder = 'From your bill' }: {
  label: string; value: number; onChange: (v: number) => void; unit: string; step: number; min?: number; max?: number; help?: React.ReactNode; placeholder?: string;
}) {
  const id = `sf-${label.replace(/\W+/g, '-').toLowerCase()}`;
  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min, +v.toFixed(2)));
  const nudge = (d: number) => onChange(clamp((Number.isFinite(value) ? value : 0) + d));
  const btn = 'grid place-items-center h-10 w-10 shrink-0 rounded-xl border-2 border-[#13204b] bg-white text-[#13204b] active:translate-y-px disabled:opacity-40';
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-foreground leading-tight">{label}</label>
      <div className="flex items-center gap-1.5 w-full max-w-[13.5rem]">
        <button type="button" className={btn} aria-label={`Less ${label.toLowerCase()}`} onClick={() => nudge(-step)} disabled={Number.isFinite(value) && value <= min}><Minus className="w-4 h-4" /></button>
        <NumberBox id={id} value={value} unit={unit} max={max} blank placeholder={placeholder} onChange={onChange} className="flex-1 w-auto" />
        <button type="button" className={btn} aria-label={`More ${label.toLowerCase()}`} onClick={() => nudge(step)} disabled={max !== undefined && Number.isFinite(value) && value >= max}><Plus className="w-4 h-4" /></button>
      </div>
      {help && <div className="text-[11px] text-muted-foreground">{help}</div>}
    </div>
  );
}
