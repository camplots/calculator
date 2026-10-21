import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { parseBill, ParseBillOutputType } from 'zitejs/api';
import { Bill } from '../lib/bill';
import { SeasonKey } from '../lib/sim';

type Fields = NonNullable<ParseBillOutputType['fields']>;

const seasonOf = (iso?: string): SeasonKey | undefined => {
  if (!iso) return;
  const m = new Date(iso).getMonth();
  if (isNaN(m)) return;
  return m === 11 || m <= 1 ? 'summer' : m <= 4 ? 'autumn' : m <= 7 ? 'winter' : 'spring';
};

/** Fill the bill with whatever the bill-reading service found; anything it didn't find keeps its current value. */
export function apply(b: Bill, f: Fields): Bill {
  const r = f.rates ?? {};
  return {
    ...b,
    days: f.days ?? b.days,
    season: seasonOf(f.startDate) ?? b.season,
    exported: f.exported ?? b.exported,
    invoiceTotal: f.invoiceTotal ?? b.invoiceTotal,
    use: { ...b.use, ...f.use },
    tariff: {
      ...b.tariff,
      mode: f.tariffMode ?? b.tariff.mode,
      supply: f.supply ?? b.tariff.supply,
      feedIn: f.feedIn ?? b.tariff.feedIn,
      flat: r.flat ?? b.tariff.flat, peak: r.peak ?? b.tariff.peak,
      shoulder: r.shoulder ?? b.tariff.shoulder, offpeak: r.offpeak ?? b.tariff.offpeak,
    },
  };
}

/** What happened to an uploaded bill: `read` is true when the figures were filled in automatically. */
export type UploadResult = { fileName: string; read: boolean; message: string };

/** Uploads a bill and asks the bill-reading service for its figures. Whether or not they could be read, `onResult` reports it. */
export function useBillUpload(b: Bill, set: (b: Bill) => void, onResult: (r: UploadResult) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const { upload, isUploading } = useUpload();
  const [busy, setBusy] = useState(false);

  const onFile = async (file?: File) => {
    if (!file) return;
    if (!(file.type === 'application/pdf' || file.type.startsWith('image/'))) {
      toast.error('Please choose a PDF or a photo of your bill.');
      return;
    }
    setBusy(true);
    try {
      const { url } = await upload(file);
      const res = await parseBill({ fileUrl: url, fileName: file.name, mimeType: file.type || 'application/octet-stream' });
      if (res.fields) set(apply(b, res.fields));
      onResult({ fileName: file.name, read: !!res.fields, message: res.message });
    } catch {
      toast.error('Upload failed — please try again.');
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return { ref, working: busy || isUploading, onFile, choose: () => ref.current?.click() };
}
