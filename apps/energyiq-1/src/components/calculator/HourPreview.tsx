import { getTariffPeriod, formatHour, TariffConfig } from '@/lib/energyCalc';

interface Props {
  tariff: TariffConfig;
}

export default function HourPreview({ tariff }: Props) {
  const peakCount = Array.from({ length: 24 }, (_, h) => getTariffPeriod(h, tariff)).filter(p => p === 'peak').length;
  const shoulderCount = Array.from({ length: 24 }, (_, h) => getTariffPeriod(h, tariff)).filter(p => p === 'shoulder').length;
  const offCount = 24 - peakCount - shoulderCount;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
          24-Hour Period Preview
        </span>
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
            <span style={{ color: 'var(--text-2)' }}>Peak {peakCount}H</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-yellow-500 inline-block" />
            <span style={{ color: 'var(--text-2)' }}>Shoulder {shoulderCount}H</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />
            <span style={{ color: 'var(--text-2)' }}>Off-Peak {offCount}H</span>
          </span>
        </div>
      </div>

      {/* Hour blocks */}
      <div className="flex gap-0.5 overflow-x-auto pb-1">
        {Array.from({ length: 24 }, (_, h) => {
          const p = getTariffPeriod(h, tariff);
          return (
            <div
              key={h}
              title={`${formatHour(h)} — ${p}`}
              className="flex-shrink-0 w-[calc(100%/24)] min-w-[26px] h-9 flex items-center justify-center text-[10px] font-mono rounded-sm cursor-default"
              style={{
                background:
                  p === 'peak' ? 'rgba(239,68,68,0.25)' :
                  p === 'shoulder' ? 'rgba(234,179,8,0.2)' :
                  'rgba(34,197,94,0.15)',
                color:
                  p === 'peak' ? '#fca5a5' :
                  p === 'shoulder' ? '#fde68a' :
                  '#86efac',
              }}
            >
              {h}
            </div>
          );
        })}
      </div>

      {/* Time labels */}
      <div className="flex justify-between text-[10px]" style={{ color: 'var(--text-2)' }}>
        <span>12am</span>
        <span>6am</span>
        <span>12pm</span>
        <span>6pm</span>
        <span>11pm</span>
      </div>
    </div>
  );
}
