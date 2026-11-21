import { ArrowRight } from 'lucide-react';
import { Button } from '@project/components/ui/button';

export default function UnlockReport({ onUnlock, portalUrl }: { onUnlock: () => void; portalUrl?: string }) {
  return (
    <section className="rounded-2xl border-[3px] border-[#13204b] bg-[hsl(var(--solution-independent))] p-4 text-center shadow-[4px_4px_0_#13204b] sm:p-5">
      {portalUrl ? (
        <Button asChild className="btn-go w-full sm:w-auto">
          <a href={portalUrl} target="_blank" rel="noopener noreferrer">Generate Report<ArrowRight className="ml-1.5 h-4 w-4" /></a>
        </Button>
      ) : (
        <Button className="btn-go w-full sm:w-auto" onClick={onUnlock}>Generate Report<ArrowRight className="ml-1.5 h-4 w-4" /></Button>
      )}
    </section>
  );
}
