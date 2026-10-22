import fs from 'fs';
const file = 'apps/home-energy-day/src/components/EnergyFlow.tsx';
let t = fs.readFileSync(file, 'utf8');
const swap = (from, to) => {
  const n = t.split(from).length - 1;
  if (n !== 1) throw new Error(`expected 1 match, found ${n}: ${from.slice(0, 80)}`);
  t = t.replace(from, () => to);
};

// ---- imports
swap("import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';", "import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';\nimport { createPortal } from 'react-dom';");
swap("import { Moon, Pause, Play, RotateCcw, Sun } from 'lucide-react';", "import { Maximize2, Moon, Pause, Play, RotateCcw, Sun, X } from 'lucide-react';");

// ---- screen-orientation helper (the lock calls are not in every TypeScript lib)
swap("const kwTxt = (v: number) => `${v.toFixed(1)} kW`;", "const kwTxt = (v: number) => `${v.toFixed(1)} kW`;\n\ntype Orientation = { lock?: (o: string) => Promise<void>; unlock?: () => void };\nconst orient = (): Orientation | undefined => (typeof screen !== 'undefined' ? (screen.orientation as unknown as Orientation | undefined) : undefined);");

// ---- full-screen state
swap("  const sim = useRef({ t: initialHour,", `  // Full screen: the page goes full screen where the browser allows it, otherwise the picture fills the window.
  // On a phone held upright the picture is turned on its side so it can use the long edge of the screen.
  const [full, setFull] = useState(false);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const openFull = () => {
    setVp({ w: window.innerWidth, h: window.innerHeight });
    setFull(true);
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' })
        .then(() => { if (Math.min(window.screen.width, window.screen.height) < 600) orient()?.lock?.('landscape')?.catch?.(() => {}); })
        .catch(() => {});
    }
  };
  const closeFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    try { orient()?.unlock?.(); } catch { /* not supported */ }
    setFull(false);
  };
  useEffect(() => {
    if (!full) return;
    const measure = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeFull(); };
    const onFs = () => { if (!document.fullscreenElement) closeFull(); };
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  const rotated = full && vp.h > vp.w && Math.min(vp.w, vp.h) < 600;
  const effW = rotated ? vp.h : vp.w, effH = rotated ? vp.w : vp.h;
  const rowLayout = full && effW / Math.max(1, effH) > 1.25;
  const sim = useRef({ t: initialHour,`);

// ---- the stage card becomes the full-screen layer
swap(`      <div className="nb-card bg-[#d6ecff] p-3 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="nb-pill bg-[#ffc93c]">24 hours in 90 seconds</span>`,
`      <div
        className={cn('nb-card bg-[#d6ecff] p-3 sm:p-5', full && '!rounded-none !border-0 !shadow-none fixed z-[100] overflow-hidden grid gap-2 !p-3 grid-rows-[auto_minmax(0,1fr)_auto]', full && !rotated && 'inset-0', rowLayout ? 'grid-cols-[minmax(0,1fr)_230px]' : full && 'grid-cols-1')}
        style={rotated ? { top: 0, left: vp.w, width: vp.h, height: vp.w, transform: 'rotate(90deg)', transformOrigin: 'top left' } : undefined}
        role={full ? 'dialog' : undefined} aria-modal={full || undefined} aria-label={full ? 'Energy flow, full screen' : undefined}>
        <div className={cn('flex items-start justify-between gap-3', rowLayout && 'col-start-2 row-start-1')}>
          <div className="min-w-0">
            <span className={cn('nb-pill bg-[#ffc93c]', rowLayout && 'hidden')}>24 hours in 90 seconds</span>`);
swap(`<p className="font-display text-4xl sm:text-6xl leading-none tnum text-[#13204b] whitespace-nowrap">`, "<p className={cn('font-display text-4xl sm:text-6xl leading-none tnum text-[#13204b] whitespace-nowrap', full && '!text-4xl')}>");
swap(`<div className="w-[96px] sm:w-[150px] shrink-0 -mr-1">`, "<div className={cn('w-[96px] sm:w-[150px] shrink-0 -mr-1', rowLayout && 'hidden')}>");

// ---- the picture: sized to the space available when full
swap(`        <div className="rounded-2xl overflow-hidden border-[3px] border-[#13204b] bg-[#6a3fb0] max-w-[680px] mx-auto mt-2">
          <svg viewBox="68 68 476 356.8"`,
`        <div className={cn(full ? 'min-h-0 min-w-0 flex items-center justify-center [container-type:size]' : 'contents', rowLayout && 'col-start-1 row-start-1 row-span-3')}>
        <div className={cn('relative rounded-2xl overflow-hidden border-[3px] border-[#13204b] bg-[#6a3fb0]', !full && 'max-w-[680px] mx-auto mt-2')}
          style={full ? { width: 'min(100cqw, calc((100cqh - 6px) * 1.3341 + 6px))' } : undefined}>
          <svg viewBox="68 68 476 356.8"`);
swap(`          </svg>
        </div>
        <div className="sm:hidden mt-2 grid grid-cols-2 gap-2">`,
`          </svg>
          <button type="button" onClick={full ? closeFull : openFull} aria-label={full ? 'Close full screen' : 'Full screen'}
            className="absolute right-2 bottom-2 grid place-items-center w-9 h-9 rounded-full border-[3px] border-[#13204b] bg-white/90 hover:bg-[#ffc93c]">
            {full ? <X className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
        </div>
        <div className={cn('sm:hidden mt-2 grid grid-cols-2 gap-2', full && 'hidden')}>`);

// ---- controls
swap(`        <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-3">`, "        <div className={cn('flex flex-wrap items-center gap-2 sm:gap-3 mt-3', full && '!mt-0', rowLayout && 'col-start-2 row-start-3')}>");
swap(`          <input type="range" min={0} max={24} step={0.05}`, `          <button type="button" onClick={full ? closeFull : openFull} className="nb-btn h-10 px-3 bg-white">{full ? <><X className="w-4 h-4" />Close</> : <><Maximize2 className="w-4 h-4" /><span className="hidden min-[400px]:inline">Full screen</span></>}</button>
          <input type="range" min={0} max={24} step={0.05}`);

// ---- lift the stage into a variable so it can be moved to the top of the page when full
const startMarker = '      {/* the stage */}\n';
const endMarker = '\n      {/* narration + where the power came from */}';
const a = t.indexOf(startMarker), b = t.indexOf(endMarker);
if (a < 0 || b < 0 || b < a) throw new Error('stage markers not found');
const stageJsx = t.slice(a + startMarker.length, b);
t = t.slice(0, a) + '      {full ? createPortal(stageEl, document.body) : stageEl}\n' + t.slice(b);
swap('  return (\n    <div className="space-y-4">', `  const stageEl = (\n${stageJsx}\n  );\n\n  return (\n    <div className="space-y-4">`);

fs.writeFileSync(file, t);
console.log('ok', t.length);
