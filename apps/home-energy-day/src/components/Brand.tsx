import { Sun } from 'lucide-react';
import { cn } from '@project/components/lib/utils';

/** The Watts Better mark: a soft sun in a rounded tile. */
export function BrandMark({ className, iconClass }: { className?: string; iconClass?: string }) {
  return (
    <span className={cn('grid place-items-center rounded-xl bg-gradient-to-br from-amber-300 via-orange-300 to-[hsl(var(--accent))] text-white shadow-sm', className)}>
      <Sun className={cn('w-5 h-5', iconClass)} />
    </span>
  );
}

/** "Watts Better" set in the brand serif, with "Better" picked out in the warm accent. */
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('font-serif font-extrabold tracking-tight', className)}>Watts <span className="text-[hsl(var(--chart-1-ink))]">Better</span></span>;
}
