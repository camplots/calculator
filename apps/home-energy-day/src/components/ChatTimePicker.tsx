import { useEffect, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Calendar } from '@project/components/ui/calendar';
import { cn } from '@project/components/lib/utils';
import { chatSlots } from 'zitejs/api';

// A slot is a local Brisbane time "YYYY-MM-DDTHH:MM:SS". Parsed with no zone, so it reads back as the same wall-clock time for everyone.
/** "Thursday 29 October" */
export const slotDay = (s: string) => format(new Date(s), 'EEEE d MMMM');
/** "11:30 am" */
export const slotTime = (s: string) => format(new Date(s), 'h:mm a').toLowerCase();
/** "Thu 29 Oct, 11:30 am" */
export const slotShort = (s: string) => `${format(new Date(s), 'EEE d MMM')}, ${slotTime(s)}`;

const MAX_TIMES = 12;
/** Spread the times evenly across the day rather than listing a long run of them. */
const thin = (a: string[]) => (a.length <= MAX_TIMES ? a : Array.from({ length: MAX_TIMES }, (_, i) => a[Math.round((i * (a.length - 1)) / (MAX_TIMES - 1))]));

const CAL = {
  months: 'flex flex-col',
  month: 'space-y-2 w-full',
  caption: 'flex justify-center items-center relative h-9',
  caption_label: 'font-serif text-lg font-bold text-[#13204b]',
  nav: 'flex items-center',
  nav_button: 'h-8 w-8 inline-flex items-center justify-center rounded-lg border-2 border-[#13204b] bg-white p-0 opacity-100 text-[#13204b] hover:bg-[#ffc93c]',
  nav_button_previous: 'absolute left-0',
  nav_button_next: 'absolute right-0',
  table: 'w-full border-collapse',
  head_row: 'flex w-full',
  head_cell: 'flex-1 text-center text-[11px] font-bold uppercase tracking-wide text-[#13204b]/60 pb-1',
  row: 'flex w-full mt-1',
  cell: 'flex-1 flex items-center justify-center p-0 text-sm relative focus-within:z-20',
  day: 'h-10 w-10 p-0 rounded-xl border-2 border-transparent bg-[#eaf6ff] font-bold text-[#13204b] hover:bg-[#9fd8ff]',
  day_selected: '!bg-[#ffc93c] !text-[#13204b] !border-[#13204b] shadow-[2px_2px_0_#13204b] font-extrabold hover:!bg-[#ffc93c]',
  day_today: '!border-[#ff8fb1]',
  day_outside: '!bg-transparent !text-[#13204b]/25 !border-transparent',
  day_disabled: '!bg-transparent !text-[#13204b]/25 cursor-not-allowed hover:!bg-transparent',
  day_hidden: 'invisible',
};

/**
 * Pick a day, then a time, for the 15-minute chat. The open times come from the Watts Better CRM calendar (the same one the booking page
 * uses), weekdays only, from tomorrow for two weeks. It holds no details form: the visitor confirms those after choosing.
 */
export default function ChatTimePicker({ value, onChange }: { value: string | null; onChange: (slot: string | null) => void }) {
  const [day, setDay] = useState<Date | undefined>(() => (value ? new Date(value) : undefined));
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const today = new Date();

  const load = (d: Date) => {
    const n = ++seq.current;
    setSlots(null); setFailed(false); setLoading(true);
    chatSlots({ date: format(d, 'yyyy-MM-dd') })
      .then((r) => { if (n === seq.current) setSlots(r.slots); })
      .catch(() => { if (n === seq.current) setFailed(true); })
      .finally(() => { if (n === seq.current) setLoading(false); });
  };
  // coming back to change the time: show that day's times again
  useEffect(() => { if (day) load(day); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (d?: Date) => {
    setDay(d);
    onChange(null);
    if (d) load(d);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-[3px] border-[#13204b] bg-white p-3">
        <Calendar
          mode="single" selected={day} onSelect={pick}
          disabled={(d) => d.getDay() === 0 || d.getDay() === 6}
          fromDate={addDays(today, 1)} toDate={addDays(today, 14)} defaultMonth={day ?? addDays(today, 1)}
          className="w-full p-0" classNames={CAL}
        />
      </div>

      {!day && <p className="text-sm text-[#13204b]/70 text-center">Pick a day to see the times.</p>}
      {day && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#13204b]/70">Times on {format(day, 'EEE d MMM')} · Brisbane time</p>
          {loading && <p className="text-sm flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Checking the calendar…</p>}
          {failed && <p className="text-sm font-semibold text-destructive">We couldn’t load the times. <button type="button" className="underline underline-offset-2" onClick={() => load(day)}>Try again</button></p>}
          {slots && slots.length === 0 && <p className="text-sm font-semibold">No times are free on this day. Please try another.</p>}
          {slots && slots.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {thin(slots).map((s) => (
                <button key={s} type="button" aria-pressed={value === s} onClick={() => onChange(s)}
                  className={cn('min-h-[48px] rounded-xl border-[3px] border-[#13204b] text-sm font-extrabold tnum transition-colors', value === s ? 'bg-[#ffc93c] shadow-[3px_3px_0_#13204b]' : 'bg-white hover:bg-[#fff0a8]')}>
                  {slotTime(s)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
