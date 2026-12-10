import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import type { FigureKey } from '../lib/billScan';
import type { PendingCheck } from './BillUpload';

/**
 * Shown when the bill reader is unsure of one or two figures: the visitor confirms or corrects just those, and the rest of
 * the form is filled in from the bill.
 */
export default function ConfirmFigures({ pending, onConfirm, onSkip }: {
  pending: PendingCheck | null;
  onConfirm: (values: Partial<Record<FigureKey, number>>) => void;
  onSkip: () => void;
}) {
  const [vals, setVals] = useState<Record<string, string>>({});
  useEffect(() => {
    setVals(Object.fromEntries((pending?.checks ?? []).map((c) => [c.key, c.value === null ? '' : String(c.value)])));
  }, [pending]);

  const checks = pending?.checks ?? [];
  const num = (k: string) => (vals[k] !== undefined && vals[k].trim() !== '' && Number.isFinite(Number(vals[k])) && Number(vals[k]) >= 0 ? Number(vals[k]) : null);
  const ready = checks.length > 0 && checks.every((c) => num(c.key) !== null);

  return (
    <Dialog open={!!pending} onOpenChange={(o) => { if (!o) onSkip(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Quick check before we fill in your bill</DialogTitle>
          <DialogDescription>
            We’ve read your bill but weren’t certain of {checks.length === 1 ? 'one figure' : 'two figures'}. Please confirm or correct {checks.length === 1 ? 'it' : 'them'} against your bill and we’ll fill in the rest.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {checks.map((c) => (
            <div key={c.key} className="space-y-1.5 rounded-xl bg-muted/50 p-3">
              <Label htmlFor={`cf-${c.key}`} className="font-semibold">{c.label}</Label>
              <div className="flex items-center gap-2">
                <Input id={`cf-${c.key}`} type="number" inputMode="decimal" min={0} step="any" value={vals[c.key] ?? ''} placeholder="Enter the figure"
                  onFocus={(e) => e.currentTarget.select()} onChange={(e) => setVals((v) => ({ ...v, [c.key]: e.target.value }))} />
                <span className="text-sm font-semibold text-muted-foreground w-14 shrink-0">{c.unit}</span>
              </div>
              <p className="text-xs text-muted-foreground">{c.note}</p>
            </div>
          ))}
          <Button className="btn-go w-full" disabled={!ready}
            onClick={() => onConfirm(Object.fromEntries(checks.map((c) => [c.key, num(c.key) as number])))}>
            <CheckCircle2 className="w-4 h-4 mr-2" />Confirm and fill in my bill
          </Button>
          <Button variant="ghost" className="w-full" onClick={onSkip}>Skip. I’ll check these on the next page</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
