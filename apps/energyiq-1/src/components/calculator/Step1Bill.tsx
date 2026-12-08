import { useState, useRef } from 'react';
import { Upload, FileText, User, MapPin, ArrowRight, CheckCircle, AlertCircle, Sparkles, RefreshCw } from 'lucide-react';
import { uploadFile } from 'zitejs/upload';
import { readBill, ReadBillOutputType } from 'zitejs/api';
import { BillData, TariffData, ConsumptionData } from './CalculatorTypes';

interface Props {
  data: BillData;
  onChange: (d: BillData) => void;
  onTariffExtracted?: (t: Partial<TariffData>) => void;
  onConsumptionExtracted?: (c: Partial<ConsumptionData>) => void;
}

type Status = 'idle' | 'uploading' | 'analyzing' | 'done' | 'error';

function ConfidenceBadge({ confidence }: { confidence: string }) {
  const colors: Record<string, { bg: string; text: string }> = {
    high: { bg: 'rgba(34,197,94,0.15)', text: '#86efac' },
    medium: { bg: 'rgba(234,179,8,0.15)', text: '#fde68a' },
    low: { bg: 'rgba(239,68,68,0.15)', text: '#fca5a5' },
  };
  const c = colors[confidence] || colors.medium;
  return (
    <span className="text-xs px-2 py-0.5 rounded-full font-bold uppercase tracking-wide"
      style={{ background: c.bg, color: c.text }}>
      {confidence} confidence
    </span>
  );
}

function ExtractedSummary({ data }: { data: ReadBillOutputType }) {
  const rows = [
    { label: 'Plan type', value: data.tariffType === 'tou' ? 'Time-of-Use (TOU)' : 'Flat rate' },
    { label: data.tariffType === 'tou' ? 'Peak rate' : 'Usage rate', value: `$${(data.tariffType === 'tou' ? data.peakRate : data.flatRate).toFixed(4)}/kWh` },
    ...(data.tariffType === 'tou' ? [
      { label: 'Off-peak rate', value: `$${data.offPeakRate.toFixed(4)}/kWh` },
    ] : []),
    { label: 'Supply charge', value: `$${data.dailySupplyCharge.toFixed(2)}/day` },
    { label: 'Daily usage', value: `${data.dailyGridImport.toFixed(1)} kWh/day` },
    ...(data.hasSolar ? [{ label: 'Solar export', value: `${data.dailySolarExport.toFixed(1)} kWh/day` }] : []),
    ...(data.feedInTariff > 0 ? [{ label: 'Feed-in tariff', value: `$${data.feedInTariff.toFixed(4)}/kWh` }] : []),
  ];
  return (
    <div className="grid grid-cols-2 gap-2 mt-3">
      {rows.map(r => (
        <div key={r.label} className="flex flex-col gap-0.5 px-3 py-2 rounded-lg"
          style={{ background: 'rgba(255,255,255,0.04)' }}>
          <span className="text-[10px] uppercase tracking-widest font-semibold" style={{ color: 'rgba(255,255,255,0.35)' }}>{r.label}</span>
          <span className="text-sm font-mono font-bold text-white">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function Step1Bill({ data, onChange, onTariffExtracted, onConsumptionExtracted }: Props) {
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [fileName, setFileName] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ReadBillOutputType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPG, GIF or WebP image of your bill. PDFs are not supported — please take a screenshot or photo instead.');
      setStatus('error');
      return;
    }
    setFileName(file.name);
    setStatus('uploading');
    setError(null);
    setExtracted(null);
    try {
      const { fileUrl } = await uploadFile({ data: file, filename: file.name });
      setStatus('analyzing');
      const result = await readBill({ fileUrl });
      setExtracted(result);
      setStatus('done');
      // Auto-fill parent state
      onChange({ name: result.name, address: result.address });
      onTariffExtracted?.({
        type: result.tariffType,
        peakRate: result.peakRate,
        shoulderRate: result.shoulderRate,
        offPeakRate: result.offPeakRate,
        flatRate: result.flatRate,
        dailySupplyCharge: result.dailySupplyCharge,
        feedInTariff: result.feedInTariff,
        peakStartHour: result.peakStartHour,
        peakEndHour: result.peakEndHour,
        shoulderStartHour: result.shoulderStartHour,
        shoulderEndHour: result.shoulderEndHour,
        isCappedPlan: result.isCappedPlan,
      });
      onConsumptionExtracted?.({
        dailyGridImport: result.dailyGridImport,
        peakPercent: result.peakPercent,
        shoulderPercent: result.shoulderPercent,
        dayTimePercent: result.dayTimePercent,
        hasSolar: result.hasSolar,
        dailySolarExport: result.dailySolarExport,
      });
    } catch (e: any) {
      setError(e?.message || 'Something went wrong reading the bill. Please try again or enter details manually.');
      setStatus('error');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const reset = () => {
    setStatus('idle');
    setFileName(null);
    setExtracted(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const isProcessing = status === 'uploading' || status === 'analyzing';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: 'rgba(0,240,255,0.1)', border: '1px solid rgba(0,240,255,0.2)' }}>
          <Sparkles size={18} style={{ color: 'var(--c-cyan)' }} />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">AI Bill Reader</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
            Drop a PDF or photo of your electricity bill — GPT-4o Vision extracts every rate,
            charge and usage figure automatically.
          </p>
        </div>
      </div>

      {/* Drop zone */}
      {status !== 'done' && (
        <div
          className="relative rounded-2xl border-2 border-dashed p-6 sm:p-10 text-center transition-all"
          style={{
            borderColor: dragging ? 'var(--c-cyan)' : isProcessing ? 'rgba(226,255,49,0.4)' : status === 'error' ? 'rgba(239,68,68,0.4)' : 'rgba(255,255,255,0.12)',
            background: dragging ? 'rgba(0,240,255,0.04)' : isProcessing ? 'rgba(226,255,49,0.02)' : 'rgba(255,255,255,0.02)',
            cursor: isProcessing ? 'default' : 'pointer',
          }}
          onDragOver={(e) => { if (!isProcessing) { e.preventDefault(); setDragging(true); } }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => { if (!isProcessing) inputRef.current?.click(); }}
        >
          <input ref={inputRef} type="file" accept=".png,.jpg,.jpeg,.gif,.webp" className="hidden" onChange={handleFile} />

          {isProcessing ? (
            <div className="flex flex-col items-center gap-4">
              <div className="flex items-center gap-3">
                <svg className="animate-spin" width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="rgba(226,255,49,0.2)" strokeWidth="3" />
                  <path d="M12 2a10 10 0 0 1 10 10" stroke="#e2ff31" strokeWidth="3" strokeLinecap="round" />
                </svg>
                <span className="text-base font-bold" style={{ color: 'var(--c-yellow)' }}>
                  {status === 'uploading' ? 'Uploading bill…' : 'AI is reading your bill…'}
                </span>
              </div>
              {fileName && <p className="text-xs font-mono" style={{ color: 'rgba(255,255,255,0.35)' }}>{fileName}</p>}
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                {status === 'analyzing' ? 'GPT-4o Vision is extracting tariff rates and usage data — this takes about 10 seconds' : 'Uploading to secure storage…'}
              </p>
            </div>
          ) : status === 'error' ? (
            <div className="flex flex-col items-center gap-3">
              <AlertCircle size={28} style={{ color: '#ef4444' }} />
              <p className="text-sm font-semibold text-white">Could not read the bill</p>
              <p className="text-xs max-w-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>{error}</p>
              <button onClick={(e) => { e.stopPropagation(); reset(); }}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full"
                style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5' }}>
                <RefreshCw size={11} /> Try again
              </button>
            </div>
          ) : (
            <>
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-5"
                style={{ background: 'rgba(255,255,255,0.05)' }}>
                <Upload size={22} style={{ color: 'var(--c-cyan)' }} />
              </div>
              <p className="text-lg font-semibold text-white mb-1">Drop your bill here, or browse</p>
              <p className="text-sm mb-5" style={{ color: 'var(--text-2)' }}>PNG, JPG, GIF or WebP · up to 25MB</p>
              <button
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold"
                style={{ background: 'var(--c-yellow)', color: '#050505' }}
                onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}>
                <FileText size={15} /> Choose file
              </button>
            </>
          )}

          <p className="text-xs mt-5" style={{ color: 'var(--text-2)' }}>
            No bill on hand?{' '}
            <button
              className="underline underline-offset-2 inline-flex items-center gap-1"
              style={{ color: 'var(--c-cyan)' }}
              onClick={(e) => e.stopPropagation()}>
              Skip and enter manually <ArrowRight size={12} />
            </button>
          </p>
        </div>
      )}

      {/* Success state */}
      {status === 'done' && extracted && (
        <div className="rounded-2xl p-5 space-y-3"
          style={{ background: 'rgba(34,197,94,0.05)', border: '1px solid rgba(34,197,94,0.25)' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle size={18} style={{ color: '#86efac' }} />
              <span className="text-sm font-bold text-white">Bill read successfully</span>
              <ConfidenceBadge confidence={extracted.confidence} />
            </div>
            <button onClick={reset}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full transition-all"
              style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.5)' }}>
              <RefreshCw size={11} /> Re-upload
            </button>
          </div>
          {fileName && <p className="text-xs font-mono" style={{ color: 'rgba(255,255,255,0.35)' }}>{fileName}</p>}
          <ExtractedSummary data={extracted} />
          {extracted.notes && (
            <p className="text-xs pt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
              <span className="font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>Note: </span>
              {extracted.notes}
            </p>
          )}
          <p className="text-xs pt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>
            ✓ Steps 2 &amp; 3 have been auto-filled — review and adjust anything that looks off.
          </p>
        </div>
      )}

      {/* Customer details */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <User size={13} style={{ color: 'var(--text-2)' }} />
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: 'var(--text-2)' }}>
            Customer Details
          </span>
          {status === 'done' && (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold"
              style={{ background: 'rgba(34,197,94,0.12)', color: '#86efac' }}>
              AI filled
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-white">Full name</label>
            <input
              type="text"
              placeholder="Sarah Jenkins"
              value={data.name}
              onChange={e => onChange({ ...data, name: e.target.value })}
              className="w-full px-4 py-3 rounded-xl text-sm text-white placeholder:text-muted-foreground outline-none focus:ring-1 transition-all"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}
              onFocus={e => (e.target.style.borderColor = 'var(--c-cyan)')}
              onBlur={e => (e.target.style.borderColor = 'rgba(255,255,255,0.1)')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-white flex items-center gap-1.5">
              <MapPin size={13} /> Address
            </label>
            <input
              type="text"
              placeholder="12 Crown St, Sydney NSW"
              value={data.address}
              onChange={e => onChange({ ...data, address: e.target.value })}
              className="w-full px-4 py-3 rounded-xl text-sm text-white placeholder:text-muted-foreground outline-none transition-all"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)' }}
              onFocus={e => (e.target.style.borderColor = 'var(--c-cyan)')}
              onBlur={e => (e.target.style.borderColor = 'rgba(255,255,255,0.1)')}
            />
          </div>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.3)' }}>
          This tool is provided to support informed consumer decisions. Name and address are extracted from your bill
          where possible and are never stored or shared.
        </p>
      </div>
    </div>
  );
}
