import { useState } from 'react';
import { ArrowRight, FileText, Lock, X } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@project/components/ui/dialog';

const SAMPLE_URL = 'https://images.fillout.com/orgid-875502/flowpublicid-hqmfh7ywn6/widgetid-default/n7e8pvygKVNpQ9Mhv3JYKo/pasted-image-1794296159697-00q61b3f.pdf';

export default function UnlockReport({ onUnlock, portalUrl }: { onUnlock: () => void; portalUrl?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-2xl border-[3px] border-[#13204b] bg-[#ffc93c] p-4 text-center shadow-[4px_4px_0_#13204b] sm:p-5">
      <Lock className="mx-auto h-6 w-6 text-[#13204b]" strokeWidth={2.5} />
      <h2 className="mt-1 font-serif text-2xl font-bold text-[#13204b] sm:text-3xl">Unlock Full Report</h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-snug text-[#13204b]/80">
        Includes brand-specific battery pricing · your optimal energy plan · putting your project to tender with installers.
      </p>
      <div className="mt-3 flex flex-col items-center justify-center gap-2 sm:flex-row">
        {portalUrl ? (
          <Button asChild className="btn-go w-full sm:w-auto"><a href={portalUrl} target="_blank" rel="noopener noreferrer">Open my full report<ArrowRight className="ml-1.5 h-4 w-4" /></a></Button>
        ) : (
          <Button className="btn-go w-full sm:w-auto" onClick={onUnlock}>Unlock Full Report<ArrowRight className="ml-1.5 h-4 w-4" /></Button>
        )}
        <Button variant="outline" className="w-full border-2 border-[#13204b] bg-white sm:w-auto" onClick={() => { if (window.innerWidth < 768) window.open(SAMPLE_URL, '_blank', 'noopener'); else setOpen(true); }}>
          <FileText className="mr-1.5 h-4 w-4" />See example report
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 rounded-none p-0 sm:rounded-none [&>button]:hidden">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <DialogTitle className="text-base font-bold">Example Watts Better report</DialogTitle>
            <div className="flex items-center gap-2">
              <a href={SAMPLE_URL} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold underline">Open in new tab</a>
              <Button size="icon" variant="ghost" onClick={() => setOpen(false)} aria-label="Close"><X className="h-5 w-5" /></Button>
            </div>
          </div>
          <iframe src={SAMPLE_URL} title="Example report" className="w-full flex-1" />
        </DialogContent>
      </Dialog>
    </section>
  );
}
