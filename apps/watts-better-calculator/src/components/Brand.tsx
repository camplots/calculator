import { Sun } from 'lucide-react';
import { cn } from '@project/components/lib/utils';

/** The Watts Better mark: a sun-yellow disc with a white outline, made to sit on navy. */
export function BrandMark({ className, iconClass }: { className?: string; iconClass?: string }) {
  return (
    <span className={cn('grid place-items-center rounded-full bg-[#ffc93c] border-[3px] border-white text-[#13204b]', className)}>
      <Sun className={cn('w-5 h-5', iconClass)} strokeWidth={2.4} />
    </span>
  );
}

/** "WATTS BETTER" in the brand's heavy condensed type — white and sun yellow, for navy backgrounds. */
export function Wordmark({ className, tone = 'dark' }: { className?: string; tone?: 'dark' | 'light' }) {
  return (
    <span className={cn('font-display uppercase tracking-wide', tone === 'dark' ? 'text-white' : 'text-[#13204b]', className)}>
      Watts <span className={tone === 'dark' ? 'text-[#ffc93c]' : 'text-[#e0457a]'}>Better</span>
    </span>
  );
}

/** A big sun with slowly turning rays, for the landing hero. */
export function SunBurst({ className }: { className?: string }) {
  const rays = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <g className="spin-slow">
        {rays.map((a) => (
          <rect key={a} x={190} y={6} width={20} height={a % 45 === 0 ? 62 : 42} rx={10} fill="#ffc93c" transform={`rotate(${a} 200 200)`} />
        ))}
      </g>
      <circle cx={200} cy={200} r={104} fill="#13204b" opacity={0.35} transform="translate(8 9)" />
      <circle cx={200} cy={200} r={104} fill="#ffc93c" stroke="#fff" strokeWidth={8} />
      <circle cx={200} cy={200} r={74} fill="none" stroke="#13204b" strokeWidth={5} strokeDasharray="2 14" strokeLinecap="round" opacity={0.55} />
    </svg>
  );
}
