import { useEffect, useState } from 'react';
import { Input } from '@project/components/ui/input';
import { Slider } from './TouchSlider';
import { cn } from '@project/components/lib/utils';

/** Compact number box that can be cleared while typing and selects its contents on focus. */
export function NumberBox({ value, onChange, unit, max, className }: { value: number; onChange: (v: number) => void; unit: string; max?: number; className?: string }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(Number.isFinite(value) ? String(+value.toFixed(2)) : ''); }, [value, focused]);
  return (
    <div className={cn('relative w-[7.5rem] shrink-0', className)}>
      <Input type="number" inputMode="decimal" min={0} step="any" value={text} className="h-10 pr-12 text-right tnum text-base font-semibold shadow-inner bg-background"
        onFocus={(e) => { setFocused(true); e.currentTarget.select(); }}
        onBlur={() => { setFocused(false); if (text === '') onChange(0); }}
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
