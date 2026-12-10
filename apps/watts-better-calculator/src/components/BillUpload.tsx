import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { parseBill, ParseBillOutputType } from 'zitejs/api';
import { Bill, DEFAULT_CONTROLLED, endFrom, seasonOfPeriod } from '../lib/bill';
import { BillCheck, FigureKey, withFigure } from '../lib/billScan';

type Fields = NonNullable<ParseBillOutputType['fields']>;

/** Fill the bill with whatever the bill-reading service found; anything it didn't find keeps its current value. */
export function apply(b: Bill, f: Fields): Bill {
  const r = f.rates ?? {};
  const days = f.days ?? b.days;
  const startDate = f.startDate ?? null;
  const mode = f.tariffMode ?? b.tariff.mode;
  // solar exports on the bill answer "Do you have solar?" (only the system size is left to ask); none means we check with the visitor
  const solar: Partial<Bill> = f.hasSolarExport === true ? { hasSolar: true, solarFromBill: 'found' }
    : f.hasSolarExport === false ? { hasSolar: null, solarFromBill: 'none', exported: 0 } : {};
  return {
    ...b,
    days,
    ...(startDate ? { startDate, endDate: endFrom(startDate, days) } : {}),
    season: (startDate ? seasonOfPeriod(startDate, days) : undefined) ?? b.season,
    exported: f.exported ?? b.exported,
    ...solar,
    invoiceTotal: f.invoiceTotal ?? b.invoiceTotal,
    use: { ...b.use, ...f.use },
    // a controlled load the bill has: whatever we read, with typical figures for anything we couldn't (the visitor is told to check); one it hasn't: cleared
    controlled: f.controlled === undefined ? b.controlled : f.controlled === null ? null : { ...(b.controlled ?? DEFAULT_CONTROLLED(f.days ?? b.days)), ...f.controlled },
    tariff: {
      ...b.tariff,
      mode,
      hours: mode === 'tou' && f.brackets && !f.brackets.includes('shoulder') ? b.tariff.hours.map((period) => period === 'shoulder' ? 'offpeak' : period) : b.tariff.hours,
      supply: f.supply ?? b.tariff.supply,
      feedIn: f.feedIn ?? b.tariff.feedIn,
      feedInTier: f.feedInTier === undefined ? b.tariff.feedInTier : f.feedInTier?.firstKwh !== undefined && f.feedInTier.rate2 !== undefined ? { firstKwh: f.feedInTier.firstKwh, rate2: f.feedInTier.rate2 } : undefined,
      flat: r.flat ?? b.tariff.flat, peak: r.peak ?? b.tariff.peak,
      shoulder: r.shoulder ?? b.tariff.shoulder, offpeak: r.offpeak ?? b.tariff.offpeak,
    },
  };
}

/** What happened to an uploaded bill: `read` is true when the figures were filled in automatically. */
export type UploadResult = { fileName: string; read: boolean; message: string };

/** A bill read that is waiting on the visitor to confirm one or two figures before the form is filled in. */
export type PendingCheck = { fields: Fields; checks: BillCheck[]; fileName: string; notes: string[] };

export type StagedFile = { id: string; file: File; preview: string | null };

export const MAX_FILES = 8;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
/** Up to this many unsure figures are put to the visitor one by one; more than this and the form is filled in with them flagged. */
const MAX_CONFIRM = 2;

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const FILE_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
const extensionOf = (f: File) => f.name.toLowerCase().split('.').pop() ?? '';
const isPdf = (f: File) => f.type.toLowerCase() === 'application/pdf' || extensionOf(f) === 'pdf';
const isReadable = (f: File) => isPdf(f) || IMAGE_TYPES.has(f.type.toLowerCase()) || FILE_EXTENSIONS.has(extensionOf(f));
const keyOf = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

/** Phone photos can be many megabytes. Shrink big ones to a sharp, smaller JPEG (this also drops any location data in the photo). */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 1_500_000) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.88));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file; // a format this browser can't open: send it as it is
  }
}

/**
 * Collects the pages of a bill (PDFs or photos, as many as it takes), uploads them and asks the bill-reading service for the figures.
 * If it is unsure of one or two, `pending` holds them for the visitor to confirm before the form is filled in. Whether or not the
 * bill could be read, `onResult` reports what happened.
 */
export function useBillUpload(b: Bill, set: (b: Bill) => void, onResult: (r: UploadResult) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const { upload } = useUpload();
  const [files, setFiles] = useState<StagedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingCheck | null>(null);
  /** Why the pages couldn't be read (wrong or missing pages, unclear photos). The visitor stays on the upload to fix it. */
  const [notice, setNotice] = useState<string | null>(null);
  const bRef = useRef(b); bRef.current = b;
  const filesRef = useRef(files); filesRef.current = files;
  useEffect(() => () => filesRef.current.forEach((s) => s.preview && URL.revokeObjectURL(s.preview)), []);

  const add = (list?: FileList | File[] | null) => {
    const incoming = Array.from(list ?? []);
    if (!incoming.length) return;
    const have = new Set(filesRef.current.map((s) => keyOf(s.file)));
    const next: StagedFile[] = [];
    let wrongType = false, tooBig = false, full = false;
    for (const file of incoming) {
      if (!isReadable(file)) { wrongType = true; continue; }
      if (file.size > (isPdf(file) ? MAX_PDF_BYTES : MAX_IMAGE_BYTES)) { tooBig = true; continue; }
      if (have.has(keyOf(file))) continue;
      if (filesRef.current.length + next.length >= MAX_FILES) { full = true; break; }
      have.add(keyOf(file));
      next.push({ id: `${keyOf(file)}:${Math.random().toString(36).slice(2, 7)}`, file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null });
    }
    if (wrongType) toast.error('Please choose PDFs or photos of your bill.');
    if (tooBig) toast.error('That file is too large. Try a smaller PDF or photo.');
    if (full) toast.error(`You can add up to ${MAX_FILES} files.`);
    if (next.length) { setFiles((prev) => [...prev, ...next]); setNotice(null); }
  };

  const remove = (id: string) => {
    setNotice(null);
    setFiles((prev) => {
      prev.filter((s) => s.id === id).forEach((s) => s.preview && URL.revokeObjectURL(s.preview));
      return prev.filter((s) => s.id !== id);
    });
  };

  const read = async () => {
    if (busy || files.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const prepared = await Promise.all(files.map((s) => shrink(s.file)));
      const uploaded = await Promise.all(prepared.map(async (f) => ({ url: (await upload(f)).url, name: f.name, type: f.type })));
      const res = await parseBill({ files: uploaded.map((u) => ({ fileUrl: u.url, fileName: u.name, mimeType: u.type || 'application/octet-stream' })) });
      const fileName = files.length === 1 ? files[0].file.name : `${files.length} files`;
      const checks = res.checks ?? [];
      if (!res.fields) {
        // reading isn't switched on: carry on to the form. Anything else is fixable here (add the missing pages, remove a stray one), so stay put.
        if (res.configured) setNotice(res.message); else onResult({ fileName, read: false, message: res.message });
        return;
      }
      if (checks.length > 0 && checks.length <= MAX_CONFIRM) {
        setPending({ fields: res.fields, checks, fileName, notes: res.notes ?? [] }); // the visitor confirms these first
        return;
      }
      set(apply(bRef.current, res.fields));
      onResult({ fileName, read: true, message: res.message });
    } catch {
      toast.error('Upload failed — please try again.');
    } finally {
      setBusy(false);
    }
  };

  /** The visitor confirmed (or corrected) the unsure figures: fill the form in with them. */
  const confirm = (values: Partial<Record<FigureKey, number>>) => {
    if (!pending) return;
    let f = pending.fields;
    for (const c of pending.checks) {
      const v = values[c.key];
      if (typeof v === 'number' && Number.isFinite(v)) f = withFigure(f, c.key, v);
    }
    const missing = pending.checks.filter((c) => typeof values[c.key] !== 'number');
    set(apply(bRef.current, f));
    onResult({
      fileName: pending.fileName, read: true,
      message: [missing.length ? `Bill read. Still to fill in: ${missing.map((c) => c.label.toLowerCase()).join(', ')}.` : 'Bill read, and you checked the figures we weren’t sure of.', ...pending.notes].join(' '),
    });
    setPending(null);
  };

  /** The visitor closed the check without answering: fill the form in with our best reading and flag those figures. */
  const skip = () => {
    if (!pending) return;
    set(apply(bRef.current, pending.fields));
    onResult({ fileName: pending.fileName, read: true, message: [`Bill read. Please check these against your bill: ${pending.checks.map((c) => c.label.toLowerCase()).join(', ')}.`, ...pending.notes].join(' ') });
    setPending(null);
  };

  return { ref, files, add, remove, read, working: busy, choose: () => ref.current?.click(), pending, confirm, skip, notice };
}
