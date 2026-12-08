import { Bill, Calibration, billLines, useKeys, solarPerDay } from '../lib/bill';
import { Home, Option, Prices, WARRANTY_HEALTH, MIN_NEW_PV, battRate, evaluate, fmtKw, inverterFor, neighbourCaps, nightUse, panelKw, timerValue } from './optimise';
import { modeledSelfPoweredLabel, solarSuppliedSharePercent } from '../lib/types';
import { controlledWords } from '../lib/controlled';
import { chatBookingUrl } from '../lib/chat';
import { REPORT_FONTS } from './reportFonts';
import { DT, NAVY, PERIOD_META, Period, SEASONS, STEPS, Settings, Step, Tariff, Totals, dollars, fmtTime, isTweaked, maxPv as pvLimit, milestones, netCost, simulate, totalsUpTo } from './sim';

const n1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '0.0');
const pct = (v: number) => `${Math.round(Number.isFinite(v) ? v : 0)}%`;
const yrs = (p: number) => (p < 50 ? `${p.toFixed(1)} yrs` : '10+ yrs');
// "+" only when the panels are added to an existing system (set per report in buildReport)
let addsToExisting = false;
const sysLine = (o: Option) => `${addsToExisting ? '+' : ''}${fmtKw(o.newPv)} kW solar · ${fmtKw(o.cap)} kWh battery${o.cap > 0 ? ` · ${o.inverter} kW inverter` : ''}`;
const cfg = (s: Settings) => ({ newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase });
const clock = (h: number) => (h === 0 || h === 24 ? '12am' : h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`);

// Watts Better palette (navy / orange / yellow) plus data colours for the charts
const C = { ink: '#0f172a', navy: '#11172d', orange: '#ff8a00', yellow: '#ffd000', sun: '#f59e0b', green: '#10b981', teal: '#0d9488', sky: '#0ea5e9', rose: '#f43f5e', slate: '#94a3b8', violet: '#8b5cf6', blue: '#2563eb', sent: '#fde68a' };
const SRC = [
  { label: 'Solar, direct', color: C.sun },
  { label: 'Battery', color: C.green },
  { label: 'Grid', color: C.slate },
];

const logo = (px: number, bg: string, fg: string) => `<svg width="${px}" height="${px}" viewBox="0 0 32 32" style="vertical-align:middle"><rect width="32" height="32" rx="8" fill="${bg}"/><path d="M18.5 4 8 18h7l-2 10 11-15h-7z" fill="${fg}"/></svg>`;

let gid = 0; // unique SVG gradient ids
const legend = (items: [string, string][]) => `<div class="legend">${items.map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>`;
const bandLegend = (bands: Period[]) => (['peak', 'shoulder', 'offpeak'] as const).filter((k) => bands.includes(k)).map((k) => [`${PERIOD_META[k].label} rate`, PERIOD_META[k].color] as [string, string]);

/** Line chart; `bands` shades each hour by the rate bracket it is billed in. */
function lineChart(series: { values: number[]; color: string; label: string; fill?: boolean }[], xLabels: string[], unit: string, bands?: Period[]) {
  const W = 640, H = 200, P = 34, R = 8;
  const iw = W - P - R;
  const max = Math.max(0.1, ...series.flatMap((s) => s.values));
  const x = (i: number, len: number) => P + ((i + 0.5) / len) * iw;
  const y = (v: number) => H - 22 - (v / max) * (H - 36);
  const shade = bands ? bands.map((p, h) => `<rect x="${(P + (h / 24) * iw).toFixed(1)}" y="14" width="${(iw / 24 + 0.4).toFixed(1)}" height="${H - 36}" fill="${PERIOD_META[p].color}" fill-opacity=".15"/>`).join('') : '';
  const grid = [0, 0.5, 1].map((f) => `<line x1="${P}" x2="${W - R}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#e2e8f0"/><text x="${P - 4}" y="${y(max * f) + 3}" font-size="9" text-anchor="end" fill="#64748b">${n1(max * f)}</text>`).join('');
  const lines = series.map((s) => {
    const pts = s.values.map((v, i) => `${x(i, s.values.length).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const area = s.fill ? `<polygon fill="${s.color}" fill-opacity="0.18" points="${x(0, s.values.length).toFixed(1)},${y(0)} ${pts} ${x(s.values.length - 1, s.values.length).toFixed(1)},${y(0)}"/>` : '';
    return `${area}<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" points="${pts}"/>`;
  }).join('');
  const xs = xLabels.map((l, i) => (l ? `<text x="${x(i, xLabels.length).toFixed(1)}" y="${H - 6}" font-size="9" text-anchor="middle" fill="#64748b">${l}</text>` : '')).join('');
  return `<div class="keep"><svg viewBox="0 0 ${W} ${H}" width="100%"><text x="${P - 4}" y="9" font-size="9" text-anchor="end" fill="#64748b">${unit}</text>${shade}${grid}${lines}${xs}</svg>${legend([...series.map((s) => [s.label, s.color] as [string, string]), ...(bands ? bandLegend(bands) : [])])}</div>`;
}

function bars(groups: { label: string; a: number; b?: number }[], lb?: string, la = 'Option A') {
  const W = 640, H = 190, P = 48;
  const id = `g${++gid}`;
  const max = Math.max(1, ...groups.flatMap((g) => [g.a, g.b ?? 0]));
  const bw = (W - P) / groups.length;
  const h = (v: number) => (Math.max(0, v) / max) * (H - 40);
  const body = groups.map((g, i) => {
    const x0 = P + i * bw + bw * 0.15, w = lb ? bw * 0.35 : bw * 0.7;
    return `<rect x="${x0}" y="${H - 22 - h(g.a)}" width="${w}" height="${h(g.a)}" fill="url(#${id}a)" rx="3"/>`
      + (lb && g.b !== undefined ? `<rect x="${x0 + w}" y="${H - 22 - h(g.b)}" width="${w}" height="${h(g.b)}" fill="url(#${id}b)" rx="3"/>` : '')
      + `<text x="${P + i * bw + bw / 2}" y="${H - 8}" font-size="9" text-anchor="middle" fill="#64748b">${g.label}</text>`;
  }).join('');
  const axis = [0, 0.5, 1].map((f) => `<line x1="${P}" x2="${W}" y1="${H - 22 - (H - 40) * f}" y2="${H - 22 - (H - 40) * f}" stroke="#e2e8f0"/><text x="${P - 4}" y="${H - 22 - (H - 40) * f + 3}" font-size="9" text-anchor="end" fill="#64748b">${dollars(max * f)}</text>`).join('');
  const defs = `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.orange}"/><stop offset="1" stop-color="${C.yellow}"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.blue}"/><stop offset="1" stop-color="#93c5fd"/></linearGradient></defs>`;
  return `<div class="keep"><svg viewBox="0 0 ${W} ${H}" width="100%">${defs}${axis}${body}</svg>${legend(lb ? [[la, C.orange], [lb, C.blue]] : [[la, C.orange]])}</div>`;
}

/** Horizontal stacked bar. */
function stack(parts: { v: number; color: string; label: string }[], showPct = true) {
  const tot = parts.reduce((a, p) => a + Math.max(0, p.v), 0) || 1;
  return `<div class="stack">${parts.filter((p) => p.v > 0.001).map((p) => `<div style="width:${(p.v / tot) * 100}%;background:${p.color}">${showPct && p.v / tot > 0.08 ? pct((p.v / tot) * 100) : ''}</div>`).join('')}</div>`;
}

/** A list of horizontal bars: label, bar, value (and an optional note under the label and a pill after the value). */
function hbars(rows: { label: string; sub?: string; v: number; color: string; text: string; pill?: string; strong?: boolean }[], max?: number) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.v));
  return `<div class="keep">${rows.map((r) => `<div class="hb${r.strong ? ' strong' : ''}"><div class="lab">${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</div><div class="trk"><div class="fl" style="width:${Math.max(0.8, (Math.max(0, r.v) / m) * 100)}%;background:${r.color}"></div></div><div class="val">${r.text}</div>${r.pill !== undefined ? `<div class="pl">${r.pill}</div>` : ''}</div>`).join('')}</div>`;
}

/** Two bars per metric — Option A against Option B. */
function pairBars(rows: { label: string; a: number; b: number; fa: string; fb: string; high: boolean }[], accentA: string, accentB: string) {
  return `<div class="keep">${rows.map((r) => {
    const m = Math.max(Math.abs(r.a), Math.abs(r.b), 1e-9);
    const aWins = r.high ? r.a > r.b + 1e-9 : r.a < r.b - 1e-9, bWins = r.high ? r.b > r.a + 1e-9 : r.b < r.a - 1e-9;
    const line = (tag: string, col: string, v: number, f: string, win: boolean) => `<div class="pbl"><span class="tg" style="background:${col}">${tag}</span><div class="trk"><div class="fl" style="width:${Math.max(0.8, (Math.max(0, v) / m) * 100)}%;background:${col};opacity:${win ? 1 : 0.55}"></div></div><span class="val" style="${win ? 'font-weight:800' : 'color:#64748b'}">${f}</span></div>`;
    return `<div class="pb"><div class="pbk">${r.label}</div>${line('A', accentA, r.a, r.fa, aWins)}${line('B', accentB, r.b, r.fb, bWins)}</div>`;
  }).join('')}</div>`;
}

/** A labelled meter with an optional "good" zone. */
function meter(label: string, value: number, max: number, zone: [number, number] | null, text: string, caption: string, color: string) {
  const p = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  return `<div class="mt keep"><div class="mtl"><b>${label}</b><span style="color:${color}">${text}</span></div>
<div class="mtr">${zone ? `<div class="zone" style="left:${p(zone[0])};width:${(Math.min(100, (zone[1] / max) * 100) - Math.min(100, (zone[0] / max) * 100)).toFixed(1)}%"></div>` : ''}<div class="mfill" style="width:${p(value)};background:${color}"></div><div class="mk2" style="left:${p(value)};border-color:${color}"></div></div>
<div class="small muted">${caption}</div></div>`;
}

/** The 24-hour rate clock as a static SVG — one wedge per hour, coloured by the bracket it is billed in. */
function rateClockSvg(hours: Period[]) {
  const RO = 74, RI = 40;
  const pol = (r: number, deg: number): [number, number] => { const a = (deg * Math.PI) / 180; return [100 + r * Math.sin(a), 100 - r * Math.cos(a)]; };
  const f = (n: number) => n.toFixed(2);
  const wedges = hours.map((p, h) => {
    const [x1, y1] = pol(RO, h * 15), [x2, y2] = pol(RO, (h + 1) * 15), [x3, y3] = pol(RI, (h + 1) * 15), [x4, y4] = pol(RI, h * 15);
    return `<path d="M ${f(x1)} ${f(y1)} A ${RO} ${RO} 0 0 1 ${f(x2)} ${f(y2)} L ${f(x3)} ${f(y3)} A ${RI} ${RI} 0 0 0 ${f(x4)} ${f(y4)} Z" fill="${PERIOD_META[p].color}" stroke="${NAVY}" stroke-width="1.4" stroke-linejoin="round"/>`;
  }).join('');
  const names = ['12am', '6am', '12pm', '6pm'];
  const labels = names.map((n, i) => { const [x, y] = pol(RO + 13, i * 90); return `<text x="${f(x)}" y="${f(y)}" text-anchor="middle" dominant-baseline="central" font-size="8" font-weight="700" fill="${NAVY}">${n}</text>`; }).join('');
  return `<svg viewBox="0 0 200 200" width="38mm" height="38mm" style="display:block;margin:0 auto">${wedges}<circle cx="100" cy="100" r="${RI}" fill="${NAVY}"/><text x="100" y="104" text-anchor="middle" font-size="19" font-weight="800" fill="#ffc93c">24hr</text><text x="100" y="117" text-anchor="middle" font-size="6.2" font-weight="700" fill="#ffffff" letter-spacing="1.2">RATE CLOCK</text>${labels}</svg>`;
}

function touBar(t: Bill['tariff']) {
  if (t.mode === 'flat') return `<div class="stack"><div style="width:100%;background:${PERIOD_META.flat.color};color:${NAVY}">One rate · ${t.flat}c/kWh all day</div></div>`;
  return `<div class="keep">${rateClockSvg(t.hours)}
${legend((['peak', 'shoulder', 'offpeak'] as const).map((k) => [`${PERIOD_META[k].label} ${t[k]}c (${t.hours.filter((x) => x === k).length}h)`, PERIOD_META[k].color]))}</div>`;
}

function hourly(steps: Step[]) {
  return Array.from({ length: 24 }, (_, h) => {
    const ss = steps.filter((s) => Math.floor(s.hour) === h);
    const sum = (f: (s: Step) => number) => ss.reduce((a, s) => a + f(s) * DT, 0);
    const last = ss[ss.length - 1];
    return { h, pv: sum((s) => s.solarMade), load: sum((s) => s.load), sun: sum((s) => s.sunHome), batt: sum((s) => s.battSun + s.battOld + s.battGrid), grid: sum((s) => s.gridHome + s.chargeGrid), gridHome: sum((s) => s.gridHome), exp: sum((s) => s.exportKw), soc: last.socOld + last.socSun + last.socGrid, price: last.price };
  });
}

const srcParts = (t: Pick<Totals, 'sunHome' | 'battSun' | 'battOld' | 'battGrid' | 'gridHome'>) => [
  { v: t.sunHome, color: C.sun, label: 'Solar, direct' },
  { v: t.battSun + t.battOld + t.battGrid, color: C.green, label: 'Battery' },
  { v: t.gridHome, color: C.slate, label: 'Grid' },
];

const BNE: Record<string, { months: string; temp: string; note: string; bg: string; edge: string; ink: string }> = {
  summer: { months: 'Dec–Feb', temp: '21–30°C', note: 'Longest days; storms and air-con', bg: '#fff1e6', edge: '#fdc9a4', ink: '#c2410c' },
  autumn: { months: 'Mar–May', temp: '15–27°C', note: 'Milder, moderate output', bg: '#fef9e7', edge: '#f6dd8c', ink: '#a16207' },
  winter: { months: 'Jun–Aug', temp: '10–21°C', note: 'Lowest sun of the year; the leanest', bg: '#eaf3ff', edge: '#b4d2fb', ink: '#1d4ed8' },
  spring: { months: 'Sep–Nov', temp: '15–27°C', note: 'Bright and mild; often the best', bg: '#ecfbf3', edge: '#a7e8c5', ink: '#047857' },
};

type Ctx = { bill: Bill; calib: Calibration; home: Home; prices: Prices; baseTariff?: Tariff };

/** Everything the report needs to know about one system. */
function analyse(ctx: Ctx, tag: 'A' | 'B', s0: Settings) {
  const { home, prices, calib } = ctx;
  const s: Settings = s0;
  const sHome = { ...home, existingPv: s.existingPv };
  const bt = ctx.baseTariff ?? s.tariff;
  const R = evaluate(sHome, prices, cfg(s), s.tariff, bt);
  const o = R.o;
  const steps = simulate(s);
  const day = totalsUpTo(steps, STEPS - 1, s.tariff);

  // seasons: one average day for each season, on this system
  const seasons = SEASONS.map((x) => {
    const sim = simulate({ ...s, sunHours: x.sun, season: x.key });
    const typical = totalsUpTo(sim, STEPS - 1, s.tariff);
    const self = solarSuppliedSharePercent(typical);
    const before = bt === s.tariff ? typical.noSolarCost : totalsUpTo(sim, STEPS - 1, bt).noSolarCost;
    const cost = netCost(typical);
    return { key: x.key, label: x.label, pv: typical.pv, before, cost, self,
      quarterBefore: before * 91, quarterAfter: cost * 91, quarterSave: (before - cost) * 91 };
  });
  const qSaves = seasons.map((x) => x.quarterSave);

  // what-if variants: one change at a time from this system
  const pk = panelKw(prices);
  const tp = !!s.threePhase;
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const { lower, higher } = neighbourCaps(s.cap);
  const withCap = (cap: number) => ({ ...cfg(s), cap, inverter: inverterFor(cap, tp) });
  const pvStep = Math.max(1, Math.round(2 / pk)) * pk; // about 2 kW of panels
  const keepNoBatt = Math.floor((pvLimit(false) - s.existingPv) / pk + 1e-9) * pk; // largest new array without a battery
  const variants: { label: string; why: string; c: ReturnType<typeof cfg> }[] = [
    ...(lower !== undefined ? [{ label: `Smaller battery (${fmtKw(lower)} kWh)`, why: 'Cheaper, less evening cover', c: withCap(lower) }] : []),
    ...(higher !== undefined ? [{ label: `Larger battery (${fmtKw(higher)} kWh)`, why: 'More headroom, slower fade', c: withCap(higher) }] : []),
    ...(s.existingPv + s.newPv + pvStep <= pvLimit(s.cap > 0) + 1e-6 ? [{ label: `Solar +${fmtKw(pvStep)} kW (${fmtKw(s.newPv + pvStep)} kW)`, why: 'More daytime and winter cover', c: { ...cfg(s), newPv: r3(s.newPv + pvStep) } }] : []),
    ...(s.newPv - pvStep >= MIN_NEW_PV - 1e-6 ? [{ label: `Solar −${fmtKw(pvStep)} kW (${fmtKw(s.newPv - pvStep)} kW)`, why: 'Lower outlay, less winter cover', c: { ...cfg(s), newPv: r3(s.newPv - pvStep) } }] : []),
    { label: 'Solar only, no battery', why: 'Lowest cost; evenings on the grid', c: { ...cfg(s), cap: 0, inverter: 5, newPv: s.newPv <= keepNoBatt + 1e-6 ? s.newPv : keepNoBatt >= MIN_NEW_PV ? r3(keepNoBatt) : 0 } },
  ];
  const whatIf = variants.map((v) => ({ ...v, o: evaluate(sHome, prices, v.c, s.tariff, bt).o }));

  const sens = [
    { label: 'No electricity price rises', p: { ...prices, escalation: 0 } },
    { label: `Faster price rises (${prices.escalation + 3}%/yr)`, p: { ...prices, escalation: prices.escalation + 3 } },
    { label: 'Usage stays flat', p: { ...prices, usageGrowth: 0 } },
    { label: 'Install costs 15% higher', p: { ...prices, solarPerKw: prices.solarPerKw * 1.15, battPerKwh: prices.battPerKwh * 1.15 } },
  ].map((x) => ({ ...x, o: evaluate(sHome, x.p, cfg(s), s.tariff, bt).o }));

  // environmental: grid kWh avoided × Queensland emissions factor
  const pc = calib.totals;
  const co2 = Math.max(0, (pc.gridHome * 365 - (day.gridHome + day.chargeGrid) * 365 + day.exportE * 365 - pc.exportE * 365) * 0.73) / 1000;

  return {
    tag, s, o, baseline: R.baseline, steps, day, hrs: hourly(steps), ms: milestones(steps, s.cap, s.tariff, s.season), seasons, whatIf, sens, co2,
    dodPct: o.cap > 0 ? ((day.battSun + day.battOld + day.battGrid) / o.cap) * 100 : 0,
    totalPv: s.existingPv + s.newPv,
    bestS: seasons[qSaves.indexOf(Math.max(...qSaves))], worstS: seasons[qSaves.indexOf(Math.min(...qSaves))],
    maxQ: Math.max(...seasons.map((x) => x.quarterBefore), 1),
  };
}
type Sys = ReturnType<typeof analyse>;

const CSS = `
@page { size: A4; margin: 15mm 12mm 16mm;
  @top-left { content: "Watts Better"; font: 700 8pt Helvetica, Arial, sans-serif; color: ${C.navy}; }
  @top-right { content: "Solar & battery report"; font: 7.5pt Helvetica, Arial, sans-serif; color: #64748b; }
  @bottom-right { content: counter(page); font: 8pt Helvetica, Arial, sans-serif; color: #64748b; } }
@page :first { margin-top: 12mm; @top-left { content: none; } @top-right { content: none; } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; color: ${C.ink}; font-size: 9.5pt; line-height: 1.45; }
.page { break-after: page; page-break-after: always; }
.part { margin-top: 16px; }
.newpage { break-before: page; page-break-before: always; margin-top: 0; }
.keep { break-inside: avoid; page-break-inside: avoid; }
.wm { font-weight: 800; letter-spacing: -.01em; color: ${C.navy}; font-size: 11pt; margin-left: 6px; } .wm b { color: ${C.orange}; }
.cover { background: ${C.navy}; background-image: linear-gradient(135deg, ${C.navy} 0%, #2b3170 62%, #6b3a0a 100%); color: #fff; border-radius: 14px; padding: 18px 24px 20px; border-bottom: 6px solid ${C.orange}; }
.cover .wm { color: #fff; font-size: 15pt; margin-left: 10px; } .cover .wm b { color: ${C.yellow}; }
.cover .tag { float: right; font-size: 8.5pt; letter-spacing: .12em; text-transform: uppercase; color: #cbd5e1; margin-top: 8px; }
.cover .sub { margin-top: 14px; font-size: 8.8pt; letter-spacing: .08em; text-transform: uppercase; color: #cbd5e1; }
.cover .hl { font-size: 24pt; font-weight: 800; line-height: 1.12; letter-spacing: -.02em; margin: 5px 0 4px; } .cover .hl b { color: ${C.yellow}; }
.cover .hl2 { font-size: 11pt; color: #e2e8f0; margin-bottom: 4px; } .cover .hl2 b { color: #fff; }
.chip { display: block; margin-top: 8px; padding: 6px 12px; border-radius: 8px; background: rgba(255,255,255,.12); border-left: 5px solid ${C.orange}; font-weight: 600; font-size: 9.5pt; }
.chip.b { border-left-color: #60a5fa; } .chip b { color: ${C.yellow}; margin-right: 6px; }
h2 { font-size: 15pt; margin: 4px 0 6px; padding-bottom: 4px; border-bottom: 2px solid #fde4c4; letter-spacing: -.01em; color: ${C.navy}; break-after: avoid; page-break-after: avoid; }
h2 .bar { display: inline-block; width: 6px; height: 15px; border-radius: 3px; margin-right: 8px; vertical-align: -2px; }
h3 { font-size: 10.5pt; margin: 12px 0 4px; color: #334155; break-after: avoid; page-break-after: avoid; }
p { margin: 4px 0 8px; } .muted { color: #64748b; } .small { font-size: 8.5pt; }
.lead { font-size: 10.5pt; color: #334155; margin: 0 0 8px; } .lead, .ka { break-after: avoid; page-break-after: avoid; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; margin: 6px 0 10px; }
thead { display: table-header-group; } tr { break-inside: avoid; page-break-inside: avoid; }
th { text-align: left; font-size: 7.8pt; text-transform: uppercase; letter-spacing: .04em; color: #475569; background: #f1f5f9; border-bottom: 1.5px solid #cbd5e1; padding: 5px 6px; }
td { padding: 4px 6px; border-bottom: 1px solid #eef2f7; vertical-align: top; } .num { text-align: right; white-space: nowrap; }
table.kv { table-layout: fixed; } table.kv td:first-child { width: 34%; font-weight: 600; } table.kv td:last-child { text-align: right; overflow-wrap: anywhere; }
img, svg { max-width: 100%; }
tr.tot td { font-weight: 700; border-top: 1.5px solid #cbd5e1; background: #fff7ed; } tr.hl td { background: #fff7ed; font-weight: 600; }
table.cols { table-layout: fixed; margin: 0; } table.cols > tbody > tr > td, table.cols > tr > td { border: 0; padding: 0; vertical-align: top; }
table.cols td.l { padding-right: 3.5mm; } table.cols td.r { padding-left: 3.5mm; }
table.tiles { table-layout: fixed; margin: 8px -1.5mm 4px; width: calc(100% + 3mm); border-collapse: separate; border-spacing: 1.5mm 0; }
table.tiles td { border: 0; padding: 0; }
.hero { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 11px 8px; margin-bottom: 1.5mm; }
.hv { font-size: 20pt; font-weight: 800; letter-spacing: -.02em; line-height: 1.1; } .hv small { font-size: 10pt; font-weight: 700; letter-spacing: 0; }
.hk { font-size: 7.4pt; text-transform: uppercase; letter-spacing: .06em; color: #64748b; margin-top: 3px; } .hs { font-size: 8pt; color: #64748b; }
.callout { border-left: 4px solid; border-radius: 6px; padding: 7px 12px; margin: 9px 0; break-inside: avoid; page-break-inside: avoid; }
.card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 12px; break-inside: avoid; page-break-inside: avoid; }
.card h3 { margin-top: 0; }
.stack { display: flex; height: 22px; border-radius: 6px; overflow: hidden; margin: 4px 0; } .stack.thin { height: 16px; }
.stack div { color: #fff; font-size: 8pt; font-weight: 700; text-align: center; line-height: 22px; white-space: nowrap; }
.legend { font-size: 8.3pt; margin: 4px 0 8px; } .legend span { display: inline-block; margin-right: 14px; } .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.good { color: #047857; font-weight: 700; } .bad { color: #be123c; font-weight: 700; }
.pill { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 8pt; font-weight: 700; }
.banner { border-radius: 10px; padding: 9px 14px; margin: 0 0 10px; color: #fff; font-weight: 700; font-size: 10.5pt; break-after: avoid; page-break-after: avoid; }
.banner small { display: block; font-weight: 500; opacity: .92; font-size: 8.8pt; margin-top: 1px; }
.cta { margin: 12px 0; padding: 13px 16px; border-radius: 12px; background: ${C.navy}; color: #fff; break-inside: avoid; page-break-inside: avoid; border-bottom: 5px solid ${C.orange}; }
.cta .h { font-size: 14pt; font-weight: 800; } .cta .h span { color: ${C.orange}; } .cta ul { margin: 6px 0 0 16px; padding: 0; font-size: 9.5pt; line-height: 1.5; } .cta .s { font-size: 9.5pt; opacity: .92; margin-top: 3px; }
.cta .why { font-size: 9.5pt; margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: rgba(255,255,255,.1); } .cta .why b { color: ${C.yellow}; } .cta .go { font-size: 9.5pt; margin-top: 6px; color: ${C.yellow}; font-weight: 700; }
.cta .btn { display: inline-block; margin-top: 10px; padding: 9px 18px; border-radius: 999px; background: ${C.yellow}; color: ${C.navy}; font-weight: 800; font-size: 11pt; text-decoration: none; }
.cta .alt { font-size: 8.8pt; margin-top: 8px; opacity: .88; } .cta .alt a { color: ${C.yellow}; }
.sbox { border-radius: 10px; padding: 9px 10px 8px; }
ul { margin: 4px 0 8px; padding-left: 18px; } li { margin: 3px 0; }
.foot { margin-top: 14px; padding-top: 8px; border-top: 2px solid #fed7aa; font-size: 8pt; color: #64748b; }
.toolbar { display: none; }
/* picture building blocks */
.hb { display: flex; align-items: center; gap: 8px; margin: 5px 0; }
.hb .lab { width: 46mm; font-size: 8.8pt; line-height: 1.25; } .hb .lab small { display: block; font-size: 7.6pt; color: #64748b; }
.hb .trk { flex: 1; height: 17px; background: #f1f5f9; border-radius: 6px; overflow: hidden; } .hb .fl { height: 100%; border-radius: 6px; }
.hb .val { width: 22mm; text-align: right; font-weight: 800; font-size: 9.5pt; white-space: nowrap; } .hb .pl { width: 19mm; text-align: right; font-size: 8pt; font-weight: 700; white-space: nowrap; }
.hb.strong .lab { font-weight: 700; }
.pb { margin: 8px 0; } .pbk { font-size: 8.6pt; font-weight: 700; color: #334155; margin-bottom: 2px; }
.pbl { display: flex; align-items: center; gap: 7px; margin: 2px 0; } .pbl .tg { width: 15px; height: 15px; border-radius: 4px; color: #fff; font-size: 7.5pt; font-weight: 800; text-align: center; line-height: 15px; }
.pbl .trk { flex: 1; height: 11px; background: #f1f5f9; border-radius: 5px; overflow: hidden; } .pbl .fl { height: 100%; border-radius: 5px; } .pbl .val { width: 24mm; text-align: right; font-size: 9pt; white-space: nowrap; }
.mt { margin: 9px 0; } .mtl { display: flex; justify-content: space-between; font-size: 9pt; } .mtl span { font-weight: 800; }
.mtr { position: relative; height: 12px; background: #f1f5f9; border-radius: 6px; margin: 3px 0 2px; } .mtr .zone { position: absolute; top: 0; bottom: 0; background: #bbf7d0; border-radius: 6px; }
.mtr .mfill { position: absolute; left: 0; top: 4px; height: 4px; border-radius: 2px; } .mtr .mk2 { position: absolute; top: -2px; width: 0; height: 16px; border-left: 3px solid; margin-left: -1.5px; border-radius: 2px; }
.comp { display: flex; gap: 8px; margin: 8px 0; } .comp > div { flex: 1; border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 11px; break-inside: avoid; page-break-inside: avoid; }
.comp svg { display: block; margin-bottom: 4px; } .comp .big { font-size: 15pt; font-weight: 800; letter-spacing: -.01em; line-height: 1.1; } .comp .k { font-size: 7.4pt; text-transform: uppercase; letter-spacing: .06em; color: #64748b; } .comp .s { font-size: 8.2pt; color: #64748b; margin-top: 2px; }
.mom { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; } .mom > div { flex: 1 1 28%; min-width: 40mm; border: 1px solid #e2e8f0; border-top: 4px solid; border-radius: 8px; padding: 5px 9px; break-inside: avoid; page-break-inside: avoid; }
.mom b { display: block; font-size: 12pt; letter-spacing: -.01em; } .mom span { font-size: 8.2pt; color: #475569; line-height: 1.25; display: block; }
.chk { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; } .chk > div { flex: 1 1 45%; display: flex; gap: 9px; align-items: flex-start; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; break-inside: avoid; page-break-inside: avoid; }
.chk .n { flex: none; width: 21px; height: 21px; border-radius: 50%; background: ${C.orange}; color: #fff; font-size: 9pt; font-weight: 800; text-align: center; line-height: 21px; } .chk b { display: block; font-size: 9.5pt; } .chk span { font-size: 8.6pt; color: #475569; line-height: 1.3; }
.chk .n.ok { background: ${C.green}; }
.jr { margin: 10px 0 6px; padding: 10px 10px 9px; border: 1px solid #e2e8f0; border-radius: 12px; background: #fffaf2; }
.jr .jh { display: flex; justify-content: space-between; align-items: baseline; font-size: 8.4pt; color: #64748b; } .jr .jh b { font-size: 9.5pt; color: ${C.navy}; }
.jr .row { display: flex; margin-top: 10px; }
.jr .st { flex: 1; position: relative; text-align: center; padding: 0 3px; }
.jr .st::before { content: ''; position: absolute; top: 10px; left: -50%; width: 100%; height: 3px; background: #e2e8f0; }
.jr .st:first-child::before { display: none; } .jr .st.done::before, .jr .st.now::before { background: ${C.green}; }
.jr .dot { position: relative; z-index: 2; width: 22px; height: 22px; margin: 0 auto; border-radius: 50%; background: #fff; border: 2px solid #cbd5e1; color: #94a3b8; font-size: 9pt; font-weight: 800; line-height: 18px; }
.jr .st.done .dot { background: ${C.green}; border-color: ${C.green}; color: #fff; } .jr .st.now .dot { background: ${C.orange}; border-color: ${C.orange}; color: #fff; }
.jr .lb { margin-top: 5px; font-size: 7.8pt; font-weight: 800; line-height: 1.2; color: ${C.navy}; } .jr .sb { margin-top: 2px; font-size: 7.2pt; line-height: 1.2; color: #64748b; }
.jr .st.now .sb { color: #c2410c; font-weight: 700; } .jr .st.done .sb { color: #047857; font-weight: 700; }
.plans { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 2px; } .plans span { padding: 3px 10px; border-radius: 999px; font-size: 8.4pt; font-weight: 700; border: 1.5px solid ${C.navy}; background: #fff; } .plans span.now { background: ${C.yellow}; }
.dband { margin: 18px 0 8px; padding: 10px 16px; border-radius: 12px; background: ${C.navy}; color: #fff; break-after: avoid; page-break-after: avoid; border-bottom: 4px solid ${C.orange}; } .dband b { font-size: 14pt; display: block; } .dband span { font-size: 9pt; color: #cbd5e1; }
`;

/** The website's look laid over the base styles: Anton headlines, Archivo headings, Hanken Grotesk body, Space Mono labels,
 *  cream panels, navy outlines and hard offset shadows. */
const FONTS = `<style>${REPORT_FONTS}</style>`;
const WB = { cream: '#fffaeb', yellow: '#ffe15c', lav: '#d4b3fc', sky: '#87d3fd', mint: '#8ff0c8', peach: '#ffb899', soft: '#3d4567' };
const THEME = `
body { font-family: 'Hanken Grotesk', -apple-system, Helvetica, Arial, sans-serif; color: ${C.navy}; }
.mono, .cover .tag, .cover .sub, th, .hk, .comp .k, .cta .h span { font-family: 'Space Mono', ui-monospace, monospace; }
.cover { background: ${WB.cream}; background-image: none; color: ${C.navy}; border: 3px solid ${C.navy}; border-radius: 16px; box-shadow: 7px 7px 0 ${WB.lav}; padding: 20px 24px 22px; margin-right: 7px; }
.cover .wm { color: ${C.navy}; font-family: 'Archivo', sans-serif; font-weight: 900; letter-spacing: -.03em; font-size: 16pt; } .cover .wm b { color: ${C.orange}; }
.cover .tag { float: right; margin-top: 4px; font-size: 7pt; font-weight: 700; letter-spacing: .2em; color: ${C.navy}; background: #fff; border: 2px solid ${C.navy}; border-radius: 999px; padding: 3px 10px; box-shadow: 3px 3px 0 ${WB.lav}; transform: rotate(-2deg); }
.cover .sub { margin-top: 16px; font-size: 7.6pt; letter-spacing: .14em; color: ${WB.soft}; }
.cover .hl { font-family: 'Anton', Impact, sans-serif; font-weight: 400; font-size: 30pt; line-height: 1.04; letter-spacing: 0; margin: 6px 0 6px; color: ${C.navy}; }
.cover .hl b { color: ${C.navy}; font-weight: 400; }
.cover .hl2 { font-size: 11pt; color: ${WB.soft}; } .cover .hl2 b { color: ${C.navy}; }
.chip { background: #fff; color: ${C.navy}; border: 2px solid ${C.navy}; border-left: 8px solid ${C.orange}; border-radius: 10px; margin-top: 10px; } .chip.b { border-left-color: ${C.blue}; }
.chip b { color: ${C.navy}; background: ${WB.yellow}; padding: 0 6px; border-radius: 4px; }
h2 { font-family: 'Archivo', sans-serif; font-weight: 800; font-size: 16pt; letter-spacing: -.03em; color: ${C.navy}; border-bottom: 3px solid ${C.navy}; padding-bottom: 5px; }
h2 .bar { width: 12px; height: 12px; border-radius: 3px; border: 2px solid ${C.navy}; vertical-align: 0; }
h3 { font-family: 'Archivo', sans-serif; font-weight: 800; letter-spacing: -.02em; color: ${C.navy}; }
.lead { color: ${WB.soft}; }
.hero { border: 2.5px solid ${C.navy}; border-radius: 12px; box-shadow: 4px 4px 0 ${C.navy}; }
.hv { font-family: 'Archivo', sans-serif; font-weight: 900; letter-spacing: -.03em; }
.hk { font-size: 6.8pt; letter-spacing: .1em; color: ${WB.soft}; }
.card, .comp > div, .chk > div, .mom > div, .sbox { border: 2px solid ${C.navy}; border-radius: 12px; box-shadow: 3px 3px 0 ${C.navy}; }
.comp .big, .mom b { font-family: 'Archivo', sans-serif; font-weight: 900; letter-spacing: -.03em; }
.chk .n { background: ${C.navy}; color: ${WB.yellow}; } .chk .n.ok { background: ${WB.mint}; color: ${C.navy}; border: 2px solid ${C.navy}; line-height: 17px; }
th { font-size: 6.8pt; letter-spacing: .08em; color: ${C.navy}; background: ${WB.cream}; border-bottom: 2px solid ${C.navy}; }
tr.tot td, tr.hl td { background: ${WB.cream}; } tr.tot td { border-top: 2px solid ${C.navy}; }
.banner { border: 2.5px solid ${C.navy}; box-shadow: 4px 4px 0 ${C.navy}; border-radius: 12px; font-family: 'Archivo', sans-serif; letter-spacing: -.01em; }
.cta { background: ${WB.yellow}; color: ${C.navy}; border: 3px solid ${C.navy}; border-radius: 16px; box-shadow: 6px 6px 0 ${C.navy}; margin-right: 6px; }
.cta .h { font-family: 'Archivo', sans-serif; font-weight: 900; font-size: 15pt; letter-spacing: -.03em; }
.cta .h span { display: block; color: ${WB.soft}; font-size: 7pt; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; margin-bottom: 3px; }
.cta .s, .cta ul, .cta .alt { opacity: 1; } .cta .why { background: rgba(255,255,255,.6); border: 2px solid ${C.navy}; } .cta .why b, .cta .go { color: ${C.navy}; }
.cta .btn { background: ${C.navy}; color: ${WB.cream}; font-family: 'Archivo', sans-serif; letter-spacing: -.01em; }
.cta .alt a { color: ${C.navy}; font-weight: 700; text-decoration: underline; }
.dband { border: 3px solid ${C.navy}; border-bottom: 3px solid ${C.navy}; box-shadow: 5px 5px 0 ${WB.lav}; } .dband b { font-family: 'Anton', Impact, sans-serif; font-weight: 400; font-size: 17pt; letter-spacing: .005em; }
.jr { background: ${WB.cream}; border: 2px solid ${C.navy}; box-shadow: 3px 3px 0 ${C.navy}; }
.plans span { border: 2px solid ${C.navy}; } .plans span.now { background: ${WB.yellow}; }
.foot { border-top: 3px solid ${C.navy}; color: ${WB.soft}; }
`;

/** Extra styles for the report opened as a web page in its own tab (screen only — printing from that page uses the flowing print layout above). */
const WEB_CSS = `
@media screen {
  body { background: #f4efe7; font-size: 10.5pt; }
  .toolbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 12px; padding: 10px 18px; background: ${C.navy}; color: #fff; }
  .toolbar .wm { color: #fff; font-size: 13pt; margin-left: 8px; } .toolbar .wm b { color: ${C.yellow}; }
  .toolbar .sp { flex: 1; } .toolbar .sub { font-size: 9pt; color: #cbd5e1; }
  .toolbar button { cursor: pointer; border: 0; border-radius: 999px; padding: 9px 18px; font-weight: 700; background: ${C.orange}; color: ${C.navy}; font-size: 10pt; font-family: inherit; }
  .sheet { max-width: 900px; margin: 18px auto 48px; background: #fff; border-radius: 16px; padding: 28px 30px; box-shadow: 0 8px 30px rgba(29,33,64,.12); }
  .page { break-after: auto; margin-bottom: 8px; }
  .part { margin-top: 26px; } .newpage { margin-top: 26px; }
}
@media screen and (max-width: 680px) {
  body { font-size: 10pt; }
  .toolbar { padding: 8px 12px; } .toolbar .sub { display: none; } .toolbar button { padding: 8px 14px; }
  .sheet { margin: 0; border-radius: 0; padding: 14px 13px 40px; box-shadow: none; }
  .cover { padding: 16px 16px 18px; } .cover .hl { font-size: 19pt; } .cover .tag { display: none; }
  table.cols, table.cols > tbody, table.cols > tbody > tr, table.cols > tbody > tr > td { display: block; width: 100% !important; padding: 0 !important; }
  table.cols td.l { margin-bottom: 8px; }
  table.tiles { margin: 8px 0 4px; width: 100%; border-spacing: 0; } table.tiles > tbody { display: block; } table.tiles tr { display: flex; flex-wrap: wrap; }
  table.tiles td { display: block; width: 50% !important; padding: 0 3px; }
  table.wide { display: block; overflow-x: auto; }
  td, th { padding: 4px 5px; }
  .hb { flex-wrap: wrap; row-gap: 2px; } .hb .lab { width: 100%; } .hb .trk { flex: 1 1 50%; } .hb .pl { width: auto; }
  .comp { flex-direction: column; } .chk > div { flex-basis: 100%; }
  .jr .row { flex-wrap: wrap; row-gap: 12px; } .jr .st { flex: 1 1 33%; } .jr .st::before { display: none; } .jr .jh { flex-direction: column; }
  .hv { font-size: 17pt; }
}
`;

/** What the customer has chosen in their Portal, with each option already worked out by the engine. Turns the planner's report into
 *  their Complete Report: one report that fills in as they choose. Anything not chosen yet shows as "to be chosen". */
export type PortalPart = {
  name?: string;
  /** Actively chosen in the Portal (not just the suggested default) */
  confirmed: { system: boolean; plan: boolean };
  planTitle: string;
  /** The plan isn't modelled (VPP, wholesale): figures are on today's plan */
  planModelled: boolean;
  /** Their favourite battery and how its price was set */
  favourite: { name: string; kwh: number; price: number; priceText: string } | null;
  /** Every shortlisted battery priced on their system (favourite first) */
  shortlist: { name: string; kwh: number; priceText: string; priced: boolean; fav: boolean; o: Option }[];
  /** The electricity plans compared on their system */
  plans: { title: string; note: string; o: Option | null; chosen: boolean; best: boolean }[];
  /** The planner's recommended systems on their plan */
  systems: { label: string; blurb: string; o: Option; chosen: boolean }[];
  bookingUrl?: string;
  chatTime?: string | null;
};

export function buildReport(p: { bill: Bill; calib: Calibration; home: Home; prices: Prices; rec: Settings; cur: Settings; chatUrl?: string; portalUrl?: string; progress?: { portal?: boolean; batteries?: boolean; plans?: boolean; chat?: boolean; fullReport?: boolean; intro?: boolean; photos?: boolean; introduced?: boolean }; portal?: PortalPart; baseTariff?: Tariff }, mode: 'pdf' | 'web' = 'pdf') {
  const { bill, calib, home, prices, rec, cur } = p;
  const P = p.portal;
  addsToExisting = home.existingPv > 0;
  // where the report's "Schedule 15-min Chat" button goes: the visitor's own pre-filled link once they have a lead, otherwise the plain booking page
  const chatUrl = p.chatUrl ?? chatBookingUrl();
  const prog0 = p.progress ?? {};
  const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const portalUrl = p.portalUrl ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const ctx: Ctx = { bill, calib, home, prices, baseTariff: p.baseTariff };
  const b = billLines(bill);
  const t = bill.tariff;
  const days = Math.max(1, bill.days);
  const pc = calib.totals;
  // the controlled load is on its own circuit, outside the simulated main-meter day: add it back to the totals so they match the bill
  const clDay = bill.controlled && bill.controlled.kWh > 0 ? bill.controlled.kWh / days : 0;
  const night = nightUse(home);
  const peakRate = t.mode === 'flat' ? t.flat : t.peak;
  const date = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  // a second system only when the visitor really tweaked the one they picked — picking a recommended system is not a tweak
  const tweaked = isTweaked(rec, cur);

  const A = analyse(ctx, 'A', rec);
  const B = tweaked ? analyse(ctx, 'B', cur) : null;
  const systems: Sys[] = B ? [A, B] : [A];
  const both = !!B;
  const bName = P ? (P.confirmed.system ? 'Your Portal choice' : 'Your Portal selection') : 'Your system';
  const nameOf = (S: Sys) => (both ? (S.tag === 'A' ? 'Option A · Recommended system' : `Option B · ${bName}`) : P && P.confirmed.system ? 'Your chosen system' : 'Recommended system');
  const shortName = (S: Sys) => (both ? (S.tag === 'A' ? 'Option A' : 'Option B') : 'Your system');
  const accent = (S: Sys) => (S.tag === 'B' ? C.blue : C.orange);
  const pk = panelKw(prices);
  const bands = t.mode === 'tou' ? t.hours : undefined;
  const stepTicks = (s: { hour: number }) => (Math.abs(s.hour - Math.round(s.hour)) < 1e-6 && Math.round(s.hour) % 6 === 0 ? clock(Math.round(s.hour)) : '');

  // ---------- building blocks ----------
  const cols = (l: string, r: string) => `<table class="cols"><tr><td class="l" style="width:50%">${l}</td><td class="r" style="width:50%">${r}</td></tr></table>`;
  // label / value rows; the value wraps (a long sentence must never push the table past the page edge)
  const kv = (rows: [string, string][]) => `<table class="keep kv">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`;
  const hero = (k: string, v: string, c: string, sub = '') => `<div class="hero" style="border-top:5px solid ${c}"><div class="hv" style="color:${c}">${v}</div><div class="hk">${k}</div><div class="hs">${sub || '&nbsp;'}</div></div>`;
  const tiles = (items: string[]) => {
    const rows: string[] = [];
    for (let i = 0; i < items.length; i += 4) rows.push(`<tr>${items.slice(i, i + 4).map((x) => `<td style="width:25%">${x}</td>`).join('')}</tr>`);
    return `<table class="tiles keep">${rows.join('')}</table>`;
  };
  const callout = (color: string, title: string, body: string) => `<div class="callout" style="border-left-color:${color};background:${color}14"><b style="color:${color}">${title}</b> ${body}</div>`;
  // sections flow one after another so pages fill; `np` starts a fresh page
  const section = (body: string, np = false) => `<section class="part${np ? ' newpage' : ''}">${body}</section>`;
  const h2 = (title: string, color: string) => `<h2><span class="bar" style="background:${color}"></span>${title}</h2>`;
  const banner = (S: Sys, sub: string) => `<div class="banner" style="background:${accent(S)}">${nameOf(S)}<small>${sysLine(S.o)} — ${sub}</small></div>`;
  const sources = (S: Sys) => cols(`<div class="card"><b>Today</b>${stack(srcParts(pc))}<span class="small muted">${n1(pc.gridHome)} kWh/day from the grid</span></div>`, `<div class="card"><b>With the system</b> <span class="small muted">(typical day)</span>${stack(srcParts(S.day))}<span class="small muted">${n1(S.day.gridHome)} kWh/day from the grid</span></div>`) + legend(SRC.map((s) => [s.label, s.color]));

  // Next step: the Portal (their report, plan and batteries to explore) comes first; the chat is where brand and pricing are settled.
  // The saved copy is built before the Portal exists, so it points to the email that carries the Portal link.
  const portalLink = p.portalUrl
    ? `<a class="btn" href="${attr(p.portalUrl)}">Open my Portal →</a>`
    : prog0.portal
      ? `<div class="s"><b>Open your Portal from the email we sent you.</b> Your report, plan choice and battery options are all there.</div>`
      : `<a class="btn" href="${attr(portalUrl)}">Save my results &amp; open my Portal →</a>`;
  const chatWhen = P?.chatTime ? new Date(P.chatTime).toLocaleString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Australia/Brisbane' }) : null;
  const portalCta = () => `<div class="cta">
<div class="h"><span>Next step –</span> ${chatWhen ? 'Your 15-min chat is booked' : 'Book your 15-min chat'}</div>
<div class="s">${chatWhen ? `On <b>${chatWhen}</b> we’ll help you choose a battery brand, give you installer prices and answer your questions. Before then, please send your photos using the link we texted you.` : 'Battery prices here are standard estimates for each size, after rebates. In a free 15-minute chat we’ll help you choose a battery brand, give you installer prices, check it suits your switchboard and plan, and answer your questions. No obligation.'}</div>
${!chatWhen && P!.bookingUrl ? `<a class="btn" href="${attr(P!.bookingUrl)}">Book my 15-min chat →</a>` : ''}
${p.portalUrl ? `<div class="alt"><a href="${attr(p.portalUrl)}">Open my Portal</a> to change your choices. <a href="${attr(`${p.portalUrl.split(/[?#]/)[0]}?email=report`)}">Email me a copy</a> of this report.</div>` : ''}</div>`;
  const cta = (full = false) => P ? portalCta() : `<div class="cta">
<div class="h"><span>Next step –</span> Save your results to your free Portal</div>
<div class="s">These figures use a typical battery price. Your Portal keeps this report up to date in one place, and from there:</div>
<ul><li>Compare your current electricity plan with a battery-friendly one, on your own system</li><li>Look through battery brands side by side, if you’d like to</li>${full ? '<li>Book a 15-minute chat to choose a battery brand and get installer prices</li>' : ''}</ul>
${full ? '<div class="why"><b>Why Watts Better?</b> We are the only business in Queensland that arranges independent inspections of every install through the Watts Better network, a feature standard to Watts Better installer introductions — plus expert guidance on solution and brand selection, and quality, compliant installations.</div>' : ''}
${portalLink}
<div class="alt">Prefer to chat sooner? <a href="${attr(chatUrl)}">Schedule a 15-min chat</a>: we’ll help you choose a battery brand, give you installer prices and answer your questions.</div></div>`;

  // payback: where the running total crosses zero
  const cum = (o: Option) => o.years.map((_, i) => o.years.slice(0, i + 1).reduce((x, y) => x + y, 0) - o.upfront);
  function payChart(items: { o: Option; color: string; label: string }[]) {
    const W = 640, H = 230, P = 52, R = 62, T = 16, Bm = 26;
    const iw = W - P - R, ih = H - T - Bm;
    const series = items.map((it) => ({ ...it, pts: [-it.o.upfront, ...cum(it.o)] }));
    const lo = Math.min(...series.flatMap((s) => s.pts));
    const hi = Math.max(1, ...series.flatMap((s) => s.pts));
    const span = hi - lo || 1;
    const x = (yr: number) => P + (yr / 10) * iw;
    const y = (v: number) => T + (1 - (v - lo) / span) * ih;
    const y0 = y(0);
    const tick = (v: number) => `<line x1="${P}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#e2e8f0"/><text x="${P - 5}" y="${(y(v) + 3).toFixed(1)}" font-size="9" text-anchor="end" fill="#64748b">${dollars(v)}</text>`;
    const ticks = [lo, hi].map(tick).join('');
    const xs = Array.from({ length: 11 }, (_, i) => `<text x="${x(i).toFixed(1)}" y="${H - 8}" font-size="9" text-anchor="middle" fill="#64748b">${i === 0 ? 'Now' : `Yr ${i}`}</text>`).join('');
    const lines = series.map((s) => {
      const pts = s.pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const end = s.pts[s.pts.length - 1];
      const area = items.length === 1 ? `<polygon fill="${s.color}" fill-opacity=".14" points="${x(0).toFixed(1)},${y0.toFixed(1)} ${pts} ${x(10).toFixed(1)},${y0.toFixed(1)}"/>` : '';
      const pay = s.o.payback < 10 ? `<circle cx="${x(s.o.payback).toFixed(1)}" cy="${y0.toFixed(1)}" r="5.5" fill="#fff" stroke="${s.color}" stroke-width="2.5"/>` : '';
      return `${area}<polyline fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" points="${pts}"/>${pay}<text x="${(x(10) + 6).toFixed(1)}" y="${(y(end) + 4).toFixed(1)}" font-size="10.5" font-weight="800" fill="${s.color}">${dollars(end)}</text>`;
    }).join('');
    const payLabels = series.map((s, i) => (s.o.payback < 10 ? `<text x="${x(s.o.payback).toFixed(1)}" y="${(y0 + (i % 2 === 0 ? -11 : 17)).toFixed(1)}" font-size="9.5" font-weight="800" text-anchor="middle" fill="${s.color}" stroke="#fff" stroke-width="3" paint-order="stroke">${items.length > 1 ? `${s.label}: ` : 'Pays back '}${s.o.payback.toFixed(1)} yrs</text>` : '')).join('');
    return `<div class="keep"><svg viewBox="0 0 ${W} ${H}" width="100%">
<rect x="${P}" y="${T}" width="${iw}" height="${(y0 - T).toFixed(1)}" fill="#10b981" fill-opacity=".07"/><rect x="${P}" y="${y0.toFixed(1)}" width="${iw}" height="${(T + ih - y0).toFixed(1)}" fill="#f43f5e" fill-opacity=".07"/>
${ticks}<line x1="${P}" x2="${W - R}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="${NAVY}" stroke-width="1.6"/><text x="${P + 4}" y="${(y0 - 4).toFixed(1)}" font-size="8" fill="#047857" font-weight="700">IN FRONT</text><text x="${P + 4}" y="${(y0 + 11).toFixed(1)}" font-size="8" fill="#be123c" font-weight="700">STILL PAYING IT OFF</text>${xs}${lines}${payLabels}</svg>
${items.length > 1 ? legend(items.map((i) => [i.label, i.color])) : ''}</div>`;
  }

  // a typical day: where the home's power comes from each hour, the battery level, and what each hour costs
  function dayChart(S: Sys) {
    const W = 640, H = 250, P = 34, R = S.s.cap > 0 ? 34 : 10, T = 14, base = H - 36;
    const iw = W - P - R, bw = iw / 24;
    const hs = S.hrs;
    const max = Math.max(0.5, ...hs.map((r) => r.sun + r.batt + r.gridHome + r.exp));
    const y = (v: number) => base - (v / max) * (base - T);
    const shade = bands ? bands.map((pd, h) => `<rect x="${(P + h * bw).toFixed(1)}" y="${T}" width="${(bw + 0.4).toFixed(1)}" height="${base - T}" fill="${PERIOD_META[pd].color}" fill-opacity=".13"/><rect x="${(P + h * bw).toFixed(1)}" y="${base + 3}" width="${(bw + 0.4).toFixed(1)}" height="6" fill="${PERIOD_META[pd].color}"/>`).join('') : '';
    const grid = [0, 0.5, 1].map((f) => `<line x1="${P}" x2="${W - R}" y1="${y(max * f).toFixed(1)}" y2="${y(max * f).toFixed(1)}" stroke="#e2e8f0"/><text x="${P - 4}" y="${(y(max * f) + 3).toFixed(1)}" font-size="9" text-anchor="end" fill="#64748b">${n1(max * f)}</text>`).join('');
    const colsSvg = hs.map((r) => {
      let acc = 0;
      const seg = (v: number, fill: string, extra = '') => { if (v < 0.005) return ''; const h = (v / max) * (base - T); const out = `<rect x="${(P + r.h * bw + bw * 0.1).toFixed(1)}" y="${(base - acc - h).toFixed(1)}" width="${(bw * 0.8).toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" ${extra}/>`; acc += h; return out; };
      return seg(r.sun, C.sun) + seg(r.batt, C.green) + seg(r.gridHome, C.slate) + seg(r.exp, C.sent, `stroke="${C.sun}" stroke-width=".7" stroke-dasharray="2 1.5"`);
    }).join('');
    const soc = S.s.cap > 0 ? `<polyline fill="none" stroke="${NAVY}" stroke-width="2" stroke-linejoin="round" points="${hs.map((r) => `${(P + (r.h + 0.5) * bw).toFixed(1)},${(base - Math.min(1, r.soc / S.s.cap) * (base - T)).toFixed(1)}`).join(' ')}"/>${[0, 50, 100].map((v) => `<text x="${W - R + 4}" y="${(base - (v / 100) * (base - T) + 3).toFixed(1)}" font-size="9" fill="${NAVY}">${v}%</text>`).join('')}` : '';
    const xs = [0, 6, 12, 18, 24].map((h) => `<text x="${(P + h * bw).toFixed(1)}" y="${H - 6}" font-size="9" text-anchor="${h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}" fill="#64748b">${clock(h)}</text>`).join('');
    return `<div class="keep"><svg viewBox="0 0 ${W} ${H}" width="100%"><text x="${P - 4}" y="9" font-size="9" text-anchor="end" fill="#64748b">kWh</text>${shade}${grid}${colsSvg}${soc}${xs}</svg>
${legend([['Solar, direct', C.sun], ['Battery', C.green], ['Grid', C.slate], ['Sent to the grid', C.sent], ...(S.s.cap > 0 ? [['Battery level (right axis)', NAVY] as [string, string]] : []), ...(bands ? bandLegend(bands) : [])])}</div>`;
  }

  const icon = (kind: 'solar' | 'battery' | 'inverter', color: string) => {
    const box = (inner: string) => `<svg width="34" height="34" viewBox="0 0 34 34"><rect width="34" height="34" rx="9" fill="${color}" fill-opacity=".14"/>${inner}</svg>`;
    if (kind === 'solar') return box(`<circle cx="25" cy="9" r="3.4" fill="${color}"/><g fill="${color}">${[0, 1, 2].map((c) => [0, 1].map((r) => `<rect x="${6 + c * 7.4}" y="${14 + r * 7}" width="6.6" height="6" rx="1"/>`).join('')).join('')}</g>`);
    if (kind === 'battery') return box(`<rect x="7" y="11" width="18" height="13" rx="2.5" fill="none" stroke="${color}" stroke-width="2.2"/><rect x="25.5" y="15" width="2.6" height="5" rx="1" fill="${color}"/><path d="M17.5 13 13.5 18.2h3l-1 4.3 4.5-5.7h-3z" fill="${color}"/>`);
    return box(`<rect x="8" y="8" width="18" height="18" rx="3" fill="none" stroke="${color}" stroke-width="2.2"/><path d="M11 19c2-5 4-5 6 0s4 5 6 0" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`);
  };

  const sysTiles = (S: Sys) => tiles([
    hero('Upfront (after rebates)', dollars(S.o.upfront), C.navy),
    hero('Saves in year 1', dollars(S.o.yearlySaving), C.green, `${dollars(S.o.yearlySaving / 12)} a month`),
    hero('Pays for itself in', yrs(S.o.payback), C.orange),
    hero('10-year net', dollars(S.o.tenYear), C.violet, `${dollars(S.o.tenYear + S.o.upfront)} saved · ${pct(S.o.roi)} ROI`),
  ]);

  const cmpRows: [string, (o: Option) => string, (o: Option) => number, boolean][] = [
    ['Upfront cost', (o) => dollars(o.upfront), (o) => o.upfront, false],
    ['Saving, year 1', (o) => dollars(o.yearlySaving), (o) => o.yearlySaving, true],
    ['Year 10 saving vs today (today’s rates)', (o) => dollars(o.saving10), (o) => o.saving10, true],
    ['Total 10-year savings', (o) => dollars(o.tenYear + o.upfront), (o) => o.tenYear + o.upfront, true],
    ['10-year net return', (o) => dollars(o.tenYear), (o) => o.tenYear, true],
    ['10-year ROI', (o) => pct(o.roi), (o) => o.roi, true],
    ['Payback', (o) => yrs(o.payback), (o) => o.payback, false],
    ['Modelled solar-supplied share', (o) => modeledSelfPoweredLabel(o.selfPct), (o) => o.selfPct, true],
    ['Battery cycles / year', (o) => `${Math.round(o.cyclesYr)}`, (o) => o.cyclesYr, false],
    ['Battery capacity at year 10', (o) => pct(o.health10 * 100), (o) => o.health10, true],
  ];
  const diffPill = (a: number, c: number, up: boolean) => {
    const d = c - a;
    const same = d === 0;
    const good = (d > 0) === up;
    return `<span class="pill" style="background:${same ? '#f1f5f9' : good ? '#d1fae5' : '#ffe4e6'};color:${same ? '#64748b' : good ? '#047857' : '#be123c'}">${same ? 'no change' : good ? 'better' : 'worse'}</span>`;
  };
  const cmpTable = (withSystemRow: boolean) => B ? `<table class="keep wide"><thead><tr><th></th><th class="num" style="color:${C.orange}">Option A · Recommended</th><th class="num" style="color:${C.blue}">Option B · ${bName}</th><th class="num">B vs A</th></tr></thead><tbody>
${withSystemRow ? `<tr><td>System</td><td class="num small" style="white-space:normal">${sysLine(A.o)}</td><td class="num small" style="white-space:normal">${sysLine(B.o)}</td><td></td></tr>` : ''}
${cmpRows.map(([l, f, v, up]) => `<tr><td>${l}</td><td class="num">${f(A.o)}</td><td class="num">${f(B.o)}</td><td class="num">${diffPill(v(A.o), v(B.o), up)}</td></tr>`).join('')}
</tbody></table>` : '';
  const abPairs = () => B ? pairBars([
    { label: 'Upfront cost (lower is better)', a: A.o.upfront, b: B.o.upfront, fa: dollars(A.o.upfront), fb: dollars(B.o.upfront), high: false },
    { label: 'Saving in year 1', a: A.o.yearlySaving, b: B.o.yearlySaving, fa: dollars(A.o.yearlySaving), fb: dollars(B.o.yearlySaving), high: true },
    { label: '10-year net return', a: A.o.tenYear, b: B.o.tenYear, fa: dollars(A.o.tenYear), fb: dollars(B.o.tenYear), high: true },
    { label: 'Payback (shorter is better)', a: Math.min(A.o.payback, 10), b: Math.min(B.o.payback, 10), fa: yrs(A.o.payback), fb: yrs(B.o.payback), high: false },
    { label: 'Modelled solar-supplied share', a: A.o.selfPct, b: B.o.selfPct, fa: modeledSelfPoweredLabel(A.o.selfPct), fb: modeledSelfPoweredLabel(B.o.selfPct), high: true },
  ], C.orange, C.blue) : '';
  const preferB = (a: Option, b: Option) => b.tenYear > a.tenYear || (b.tenYear === a.tenYear && (b.roi > a.roi
    || (b.roi === a.roi && (b.upfront < a.upfront || (b.upfront === a.upfront && (b.cap < a.cap || (b.cap === a.cap && b.newPv < a.newPv)))))));
  const verdictLine = () => {
    if (!B) return '';
    const dNet = B.o.tenYear - A.o.tenYear;
    if (dNet === 0) return `${preferB(A.o, B.o) ? 'Your system' : 'The recommendation'} is preferred by the ROI, upfront-cost and system-size rules.`;
    return `Over 10 years, <b>Option B returns ${dollars(Math.abs(dNet))} ${dNet > 0 ? 'more' : 'less'}</b> than the recommendation and costs ${dollars(Math.abs(B.o.upfront - A.o.upfront))} ${B.o.upfront >= A.o.upfront ? 'more' : 'less'} up front.`;
  };

  // ---------- sections ----------
  const pages: string[] = [];

  // cover + at a glance
  const headline = B
    ? `<div class="hl">${B.o.tenYear === A.o.tenYear ? `<b>${preferB(A.o, B.o) ? 'Your system' : 'The recommended system'} is preferred by the ROI, upfront-cost and system-size rules</b>` : `${B.o.tenYear > A.o.tenYear ? 'Your system' : 'The recommended system'} <b>comes out ${dollars(Math.abs(B.o.tenYear - A.o.tenYear))} ahead</b> over ten years`}</div><div class="hl2">Two systems compared on your bill, your energy profile and the same assumptions.</div>`
    : `<div class="hl">Your bill could fall from <b>${dollars(A.baseline.cost)}</b> to <b>${dollars(A.o.cost)}</b> a year</div><div class="hl2">…and the system pays for itself in about <b>${yrs(A.o.payback)}</b>, leaving you <b>${dollars(A.o.tenYear)}</b> ahead after ten years.</div>`;
  pages.push(`<section class="page">
<div class="cover">
  <div class="tag">${P ? 'Your Watts Better report' : 'Solar &amp; battery planner'}</div>
  <div>${logo(34, C.orange, C.navy)}<span class="wm">Watts <b>Better</b></span></div>
  <div class="sub">${P ? `Prepared for ${P.name ? P.name.replace(/[<>&]/g, '') : 'Your home'}` : 'Your solar &amp; battery report · Brisbane household'} · ${date}</div>
  ${headline}
  ${systems.map((S) => `<div class="chip${S.tag === 'B' ? ' b' : ''}"><b>${both ? `Option ${S.tag}` : 'Recommended'}</b>${both ? (S.tag === 'A' ? 'Recommended system: ' : 'Your system: ') : ''}${sysLine(S.o)}</div>`).join('')}
</div>
${B ? `<h3>The two systems at a glance</h3>${abPairs()}${callout(preferB(A.o, B.o) ? C.green : C.rose, 'Verdict', verdictLine())}`
    : `${sysTiles(A)}
<h3>Your yearly power bill</h3>
${hbars([{ label: 'Today', v: A.baseline.cost, color: C.slate, text: dollars(A.baseline.cost), strong: true }, { label: 'With the system', v: A.o.cost, color: C.green, text: dollars(A.o.cost), pill: `<span class="good">−${pct((1 - A.o.cost / Math.max(1, A.baseline.cost)) * 100)}</span>`, strong: true }], A.baseline.cost)}
<h3>Where your home’s power comes from</h3>
${sources(A)}`}
${cta()}
</section>`);

  // the Portal: what they've chosen so far, and what's still to choose
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const status = (kind: 'chosen' | 'suggested' | 'todo', text?: string) => {
    const m = { chosen: ['#d1fae5', '#047857', 'Chosen'], suggested: ['#fef3c7', '#b45309', 'Suggested · still to choose'], todo: ['#ffe4e6', '#be123c', 'To be chosen'] }[kind];
    return `<span class="pill" style="background:${m[0]};color:${m[1]}">${text ?? m[2]}</span>`;
  };
  if (P) {
    const mySys = B ?? A;
    const fav = P.shortlist.find((x) => x.fav);
    const others = P.shortlist.filter((x) => !x.fav);
    const hasBatt = mySys.o.cap > 0;
    const rows: [string, string, string][] = [
      ['System', sysLine(mySys.o), status(P.confirmed.system ? 'chosen' : 'suggested')],
      ['Electricity plan', P.confirmed.plan ? `${esc(P.planTitle)}${P.planModelled ? '' : ' <span class="small muted">(priced in your chat; figures here use your current plan)</span>'}` : 'Your current plan, until you choose', status(P.confirmed.plan ? 'chosen' : 'todo')],
      ['Battery brand', fav ? `<b>${esc(fav.name)}</b> ${fmtKw(fav.kwh)} kWh${others.length ? `<br/><span class="small muted">Also liked: ${others.map((x) => `${esc(x.name)} ${fmtKw(x.kwh)} kWh`).join(', ')}</span>` : ''}` : hasBatt ? 'Settled with you in your 15-min chat. Figures use a typical battery price' : 'No battery in this system', fav ? status('chosen', 'You like this one') : ''],
      ['15-min chat', chatWhen ? chatWhen : 'Not booked yet', chatWhen ? status('chosen', 'Booked') : status('todo', 'Next step')],
    ];
    const missing = [!P.confirmed.system && 'your system', !P.confirmed.plan && 'your electricity plan'].filter(Boolean) as string[];
    pages.push(section(`${h2('Your choices so far', C.orange)}
<p class="lead">${missing.length ? `This report fills in as you choose in your Portal. Still to choose: <b>${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}</b>.` : 'Everything is chosen. These are the figures for the system and plan you picked.'}</p>
<table class="keep wide"><tbody>${rows.map(([k, v, s]) => `<tr><td style="width:24%;font-weight:700">${k}</td><td style="white-space:normal">${v}</td><td class="num" style="width:26%">${s}</td></tr>`).join('')}</tbody></table>
${tiles([hero('Upfront (after rebates)', dollars(mySys.o.upfront), C.navy), hero('Saves in year 1', dollars(mySys.o.yearlySaving), C.green), hero('Pays for itself in', yrs(mySys.o.payback), C.orange), hero('10-year net', dollars(mySys.o.tenYear), C.violet, `${pct(mySys.o.roi)} return`)])}
${P.favourite ? `<p class="small muted">Battery priced for your favourite, ${esc(P.favourite.name)}: ${P.favourite.priceText} for ${fmtKw(P.favourite.kwh)} kWh after rebates (a standard estimate for the size until brand pricing is added).</p>` : ''}`));
  }

  // where you start
  pages.push(section(`${h2('Where you’re starting from', C.rose)}
<p class="lead">Your latest ${days}-day ${bill.season} bill: <b>${dollars(b.total)}</b>, about <b>$${(b.total / days).toFixed(2)} a day</b> or ${dollars((b.total / days) * 365)} a year.</p>
${cols(`<h3 style="margin-top:0">When each rate applies</h3>${touBar(t)}`, `<h3 style="margin-top:0">Where the money goes</h3>
${hbars([...b.lines.map((l) => ({ label: PERIOD_META[l.key].label, sub: `${Math.round(l.kWh)} kWh at ${l.rate}c`, v: l.cost, color: PERIOD_META[l.key].color, text: `$${l.cost.toFixed(0)}` })), { label: 'Daily supply charge', sub: `${days} days at ${t.supply}c`, v: b.supply, color: C.violet, text: `$${b.supply.toFixed(0)}` }, ...(b.controlled ? [{ label: 'Controlled load', sub: `${Math.round(b.controlled.kWh)} kWh at ${b.controlled.rate}c, plus ${bill.controlled!.supply}c a day supply`, v: b.controlled.cost, color: C.orange, text: `$${b.controlled.cost.toFixed(0)}` }] : [])], Math.max(b.supply, b.controlled?.cost ?? 0, ...b.lines.map((l) => l.cost)))}
${b.credit > 0 ? `<div class="small muted">Less ${dollars(b.credit)} solar feed-in credit (${Math.round(bill.exported)} kWh at ${t.feedIn}c).</div>` : ''}
${t.mode === 'tou' ? `<div class="small" style="margin-top:6px">Peak power costs <b>${n1(t.peak / Math.max(0.1, t.feedIn))}×</b> what you earn exporting (${t.feedIn}c/kWh feed-in). A battery exploits that gap.</div>` : ''}`)}
<h3>A typical day at home</h3>
${lineChart([{ values: calib.steps.map((s) => s.load), color: C.ink, label: 'Home use', fill: true }, ...(bill.existingPv > 0 ? [{ values: calib.steps.map((s) => s.solarMade), color: C.sun, label: 'Your existing solar', fill: true }] : [])], calib.steps.map(stepTicks), 'kW', bands)}
${tiles([
    hero('Home uses', `${n1(pc.load + clDay)}<small> kWh/day</small>`, C.navy, clDay > 0 ? `incl. ${n1(clDay)} controlled load` : ''),
    hero('Bought from grid', `${n1(pc.gridHome + clDay)}<small> kWh/day</small>`, C.slate, clDay > 0 ? `incl. ${n1(clDay)} controlled load` : ''),
    hero('Used 3pm–7am', `${pct((night / Math.max(0.1, pc.load)) * 100)}`, C.rose, `${n1(night)} kWh · little solar then`),
    bill.existingPv > 0 ? hero('Exported', `${n1(pc.exportE)}<small> kWh/day</small>`, C.sun, `earns just ${t.feedIn}c`) : hero('Peak rate', `${peakRate}c`, C.sun, 'per kWh'),
  ])}
<p class="small muted">Rebuilt from the bill figures you entered, so the same kWh in each time bracket${bill.existingPv > 0 ? ' and the same exports' : ''} cost the same. Every result is tested against this day.${clDay > 0 ? ` The curve is your main meter: your controlled load (${n1(clDay)} kWh a day) is on its own circuit and tariff, so it is in the totals above but not in the hour-by-hour picture.` : ''}</p>`, false));

  // a controlled load: what it is, what the customer chose, and what a daytime timer changes
  const clWords = controlledWords(cur.tariff);
  if (clWords) {
    const worth = timerValue(home, prices, cfg(cur), cur.tariff).yearly;
    const onTimer = !!cur.tariff.controlled?.timer;
    pages.push(section(`${h2('Your controlled load', C.orange)}
<p class="lead">${clWords.what}</p>
<p><b>Your choice in this report:</b> ${onTimer ? 'put it on a daytime timer' : 'leave it as it is, overnight on its own tariff'}. ${worth >= 0 ? `With this system a daytime timer is worth about <b>${dollars(worth)} a year</b> more than leaving it overnight.` : `With this system a daytime timer would cost about <b>${dollars(-worth)} a year</b> more than leaving it overnight, so we’d leave it as it is.`}</p>
<h3>What a daytime timer does</h3>
<p>${clWords.timer}</p>
<p><b>On your bill:</b> ${clWords.changes}</p>
<h3>Worth knowing</h3>
<p>${clWords.caveats}</p>`, false));
  }

  // ---------- the Portal: the options side by side ----------
  if (P) {
    const best = (xs: { o: Option | null }[]) => xs.reduce<Option | null>((winner, item) => {
      const option = item.o;
      if (!option) return winner;
      if (!winner || option.tenYear > winner.tenYear
        || (option.tenYear === winner.tenYear && (option.roi > winner.roi
          || (option.roi === winner.roi && (option.upfront < winner.upfront
            || (option.upfront === winner.upfront && (option.cap < winner.cap
              || (option.cap === winner.cap && option.newPv < winner.newPv)))))))) return option;
      return winner;
    }, null);
    const optRow = (label: string, sub: string, o: Option, chosen: boolean, top: boolean) => `<tr${chosen ? ' class="hl"' : ''}><td style="white-space:normal"><b>${label}</b>${chosen ? ' <span class="pill" style="background:#d1fae5;color:#047857">Your choice</span>' : ''}${top ? ' <span class="pill" style="background:#fef3c7;color:#b45309">Best 10 years</span>' : ''}<div class="small muted">${sub}</div></td><td class="num">${dollars(o.upfront)}</td><td class="num">${dollars(o.yearlySaving)}</td><td class="num">${yrs(o.payback)}</td><td class="num">${dollars(o.tenYear)}</td><td class="num">${modeledSelfPoweredLabel(o.selfPct)}</td></tr>`;
    const head = '<thead><tr><th>Option</th><th class="num">Upfront</th><th class="num">Saves yr 1</th><th class="num">Payback</th><th class="num">10-yr net</th><th class="num">Modelled solar-supplied share</th></tr></thead>';
    // best opportunities: the planner's recommended systems
    if (P.systems.length) {
      const top = best(P.systems);
      pages.push(section(`${h2('Your best opportunities', C.green)}
<p class="lead">The planner’s recommended systems for your home, each on ${P.confirmed.plan && P.planModelled ? esc(P.planTitle.toLowerCase()) : 'your current plan'}${P.favourite ? ` with your favourite battery’s pricing` : ''}. Each was picked for a different goal.</p>
${hbars(P.systems.map((s) => ({ label: esc(s.label), sub: `${sysLine(s.o)} · pays back ${yrs(s.o.payback)}`, v: s.o.tenYear, color: s.chosen ? C.orange : C.slate, text: dollars(s.o.tenYear), pill: s.chosen ? '<span class="good">your choice</span>' : '', strong: s.chosen })))}
<table class="wide keep">${head}<tbody>${P.systems.map((s) => optRow(esc(s.label), `${sysLine(s.o)} · ${esc(s.blurb)}`, s.o, s.chosen, top === s.o)).join('')}</tbody></table>`));
    }
    // electricity plans on their system
    if (P.plans.length) {
      const top = best(P.plans);
      const modelled = P.plans.filter((x) => x.o);
      pages.push(section(`${h2('Electricity plans compared', C.sky)}
<p class="lead">The same system on each plan. A battery-friendly plan lets the battery fill from cheap or free midday power as well as your panels. Savings are measured against your bill today, so a plan switch counts.</p>
${hbars(modelled.map((x) => ({ label: esc(x.title), sub: `saves ${dollars(x.o!.yearlySaving)} a year · pays back ${yrs(x.o!.payback)}`, v: x.o!.tenYear, color: x.chosen ? C.orange : C.sky, text: dollars(x.o!.tenYear), pill: x.chosen ? '<span class="good">your choice</span>' : '', strong: x.chosen })))}
<table class="wide keep">${head}<tbody>${P.plans.map((x) => x.o ? optRow(esc(x.title), esc(x.note), x.o, x.chosen, top === x.o) : `<tr${x.chosen ? ' class="hl"' : ''}><td style="white-space:normal"><b>${esc(x.title)}</b>${x.chosen ? ' <span class="pill" style="background:#d1fae5;color:#047857">Your choice</span>' : ''}<div class="small muted">${esc(x.note)}</div></td><td colspan="5" class="num small muted">Priced with you in your chat: only listed batteries can join</td></tr>`).join('')}</tbody></table>
${P.confirmed.plan ? '' : callout(C.rose, 'Still to choose:', 'pick a plan in your Portal. Staying on your current plan is fine, but choose it so we know.')}`));
    }
    // the battery shortlist on their system. Until brand pricing exists, no price is shown for a specific battery: what each
    // saves depends on its size, and pricing for these batteries is given in the 15-min chat.
    if (P.shortlist.length) {
      const anyPriced = P.shortlist.some((x) => x.priced);
      const top = best(P.shortlist);
      const plainRow = (x: PortalPart['shortlist'][number]) => `<tr${x.fav ? ' class="hl"' : ''}><td style="white-space:normal"><b>${x.fav ? '★ ' : ''}${esc(x.name)}</b>${x.fav ? ' <span class="pill" style="background:#d1fae5;color:#047857">Favourite</span>' : ''}</td><td class="num">${fmtKw(x.kwh)} kWh</td><td class="num">${dollars(x.o.yearlySaving)}</td><td class="num">${modeledSelfPoweredLabel(x.o.selfPct)}</td><td class="num">${esc(x.priceText)}</td></tr>`;
      pages.push(section(`${h2('Batteries you like, on your system', C.green)}
<p class="lead">Each battery you marked in your Portal, at its size nearest what your system needs. ${anyPriced ? 'Prices are after rebates.' : 'What a battery saves depends on its size; pricing for these specific batteries is given in your 15-min chat.'}</p>
${anyPriced
  ? `${hbars(P.shortlist.map((x) => ({ label: `${x.fav ? '★ ' : ''}${esc(x.name)}`, sub: `${fmtKw(x.kwh)} kWh · ${esc(x.priceText)}`, v: x.o.tenYear, color: x.fav ? C.orange : C.green, text: dollars(x.o.tenYear), pill: x.fav ? '<span class="good">favourite</span>' : '', strong: x.fav })))}
<table class="wide keep">${head}<tbody>${P.shortlist.map((x) => optRow(`${x.fav ? '★ ' : ''}${esc(x.name)}`, `${fmtKw(x.kwh)} kWh · ${esc(x.priceText)}`, x.o, x.fav, top === x.o)).join('')}</tbody></table>`
  : `<table class="wide keep"><thead><tr><th>Battery</th><th class="num">Size</th><th class="num">Saves yr 1</th><th class="num">Modelled solar-supplied share</th><th class="num">Price</th></tr></thead><tbody>${P.shortlist.map(plainRow).join('')}</tbody></table>`}
`));
    }
  }

  // ---------- one set of pages per system ----------
  const diffs = (): string[] => {
    if (!B) return [];
    const out: string[] = [];
    if (Math.abs(A.o.newPv - B.o.newPv) > 1e-6) out.push(`Solar: <b>${fmtKw(B.o.newPv)} kW</b> (${Math.round(B.o.newPv / pk)} panels) instead of ${fmtKw(A.o.newPv)} kW (${Math.round(A.o.newPv / pk)} panels)`);
    if (Math.abs(A.o.cap - B.o.cap) > 1e-6) out.push(`Battery: <b>${fmtKw(B.o.cap)} kWh</b> instead of ${fmtKw(A.o.cap)} kWh`);
    if (A.o.inverter !== B.o.inverter && (A.o.cap > 0 || B.o.cap > 0)) out.push(`Inverter: <b>${B.o.inverter} kW</b> instead of ${A.o.inverter} kW`);
    if (A.s.existingPv !== B.s.existingPv) out.push(`Existing solar assumed at <b>${n1(B.s.existingPv)} kW</b> instead of ${n1(A.s.existingPv)} kW`);
    if (JSON.stringify(A.s.tariff) !== JSON.stringify(B.s.tariff)) out.push('Electricity plan assumptions changed');
    return out;
  };

  const systemPages = (S: Sys) => {
    const o = S.o;
    const isA = S.tag === 'A';
    const pt = (x: string) => `${both ? shortName(S) + ' · ' : ''}${x}`;
    const out: string[] = [];
    const bracketCostTable = S.s.tariff.mode === 'tou'
      ? `<table class="wide keep"><thead><tr><th>TOU bracket</th><th class="num">Grid imports</th><th class="num">Cost</th><th class="num">Effective rate</th></tr></thead><tbody>${(['peak', 'shoulder', 'offpeak'] as Period[]).map((period) => {
        const imported = S.day.byPeriod[period];
        const cost = S.day.byPeriodCost[period];
        return `<tr><td>${PERIOD_META[period].label}</td><td class="num">${n1(imported)} kWh/day</td><td class="num">$${cost.toFixed(2)}</td><td class="num">${imported > 0 ? `${(cost / imported * 100).toFixed(1)}¢/kWh` : '—'}</td></tr>`;
      }).join('')}</tbody></table><p class="small muted">Bracket imports include direct home use and grid-to-battery charging; special window prices/caps are reflected in the effective rate. Export credits are shown separately.</p>`
      : '';

    // the system itself
    const solarSub = `Whole array ${n1(S.totalPv)} kW · about ${n1(S.totalPv * (solarPerDay({ ...bill, existingPv: 1 }) || 4.2))} kWh a day in ${bill.season}`;
    out.push(section(`${both ? banner(S, isA ? 'the combination with the best 10-year return' : P ? 'the system and battery from your Portal' : 'the system you built in the planner') : ''}${h2(isA ? (both ? 'Option A — the recommended system' : nameOf(S) === 'Your chosen system' ? 'Your chosen system' : 'Your recommended system') : P ? `Option B — ${bName}` : 'Option B — your system', accent(S))}
${isA ? (!both && P && P.confirmed.system
        ? `<p class="lead">The system you chose in your Portal, modelled on your bill and energy profile.</p>`
        : `<p class="lead">The best 10-year return out of hundreds of solar, battery and inverter combinations, each tested across every season.</p>`)
      : `<div class="callout" style="border-left-color:${C.blue};background:#eff6ff"><b style="color:${C.blue}">What you changed</b><ul style="margin:4px 0 0 16px">${diffs().map((d) => `<li>${d}</li>`).join('') || '<li>Settings were adjusted but the system is effectively the same.</li>'}</ul></div>`}
${both ? sysTiles(S) : ''}
<div class="comp">
<div>${icon('solar', C.sun)}<div class="k">New solar</div><div class="big">${Math.round(o.newPv / pk)} panels · ${fmtKw(o.newPv)} kW</div><div class="s">${solarSub}</div></div>
<div>${icon('battery', C.green)}<div class="k">Battery</div><div class="big">${o.cap > 0 ? `${fmtKw(o.cap)} kWh` : 'None'}</div><div class="s">${o.cap > 0 ? `Evening and night use is ${n1(night)} kWh; this battery could carry ${night > 0.1 ? Math.min(100, Math.round((o.cap / night) * 100)) : 100}% of it` : 'Evenings stay on the grid'}</div></div>
<div>${icon('inverter', C.violet)}<div class="k">Inverter</div><div class="big">${o.cap > 0 ? `${o.inverter} kW` : 'Solar only'}</div><div class="s">${o.cap > 0 ? 'Sets how fast the battery fills and empties' : 'No battery to control'}</div></div>
</div>
<h3>How well it suits your home</h3>
<div class="keep">${meter('Solar headroom', S.day.pv / Math.max(0.1, S.day.load), 2.5, [1.3, 2.5], `${n1(S.day.pv / Math.max(0.1, S.day.load))}× your daily use`, 'Green zone: about 1.3× or more, so the battery still fills through winter.', C.sun)}
${o.cap > 0 ? meter('Battery use per day', S.dodPct, 100, [0, 75], pct(S.dodPct), 'Green zone: under 75% a day for a long battery life.', C.green) : ''}
${o.cap > 0 ? meter('Battery capacity left at year 10', o.health10 * 100, 100, [WARRANTY_HEALTH * 100, 100], pct(o.health10 * 100), `About ${Math.round(o.cyclesYr)} cycles a year. Green zone: above the ${WARRANTY_HEALTH * 100}% warranty floor.`, C.teal) : ''}
${meter('Modelled solar-supplied share', Math.min(o.selfPct, 99), 100, null, modeledSelfPoweredLabel(o.selfPct), 'Estimate across the modelled year-one/year-ten cases. Energy the grid put into the battery is not counted; this is not an off-grid or year-round guarantee.', C.violet)}</div>
`, both));

    // payback
    out.push(section(`${h2(pt('When you’re in front'), accent(S))}
<p class="lead">Your running total after today’s upfront cost of ${dollars(o.upfront)}. Year 1 and Year 10 savings are both measured against today’s bill; electricity price rises of ${prices.escalation}%/yr are applied to the savings cash flow, alongside modeled usage growth, panel wear and battery fade.</p>
<div class="keep">${payChart([{ o, color: accent(S), label: shortName(S) }])}
${tiles([hero('Pays back in', yrs(o.payback), C.orange), hero('Saved in 10 years', dollars(o.tenYear + o.upfront), C.green, `${pct(o.roi)} ROI`), hero('10-year net', dollars(o.tenYear), C.violet), hero('CO<sub>2</sub> avoided', `${n1(S.co2)} t/yr`, C.teal, `about ${Math.round(S.co2 * 45)} trees`)])}</div>
<p class="small muted">CO<sub>2</sub> avoided includes the emissions displaced by the solar you export.</p>`));

    // a day with the system
    // in time order through the replayed day: 7am first, 6:59am the next morning last ("All night" cards at the end)
    const dayPos = (h: number) => (h < 0 ? 99 : (h - 7 + 24) % 24);
    const moments = S.ms.filter((m) => m.hour >= 0 || m.label.startsWith('Battery')).sort((a, b) => dayPos(a.hour) - dayPos(b.hour));
    const toneC: Record<string, string> = { sun: C.sun, battery: C.green, grid: C.slate, night: C.rose };
    out.push(section(`${h2(pt('A day with the system'), C.green)}
<p class="lead">This is the bill-season modeled day. The simulation applies your tariff rate at each interval; annual savings separately average all four seasonal solar profiles. Solar feeds the home first, then charges the battery, then exports surplus.</p>
${dayChart(S)}
<div class="mom">${moments.map((m) => `<div style="border-top-color:${toneC[m.tone]}"><b>${m.hour >= 0 ? fmtTime(m.hour) : 'All night'}</b><span>${m.label}</span></div>`).join('')}</div>
<h3>What the day costs</h3>
${hbars([{ label: 'Today', sub: 'your current bill', v: b.total / days, color: C.slate, text: `$${(b.total / days).toFixed(2)}`, strong: true }, { label: 'With the system', sub: `grid $${(S.day.importCost - S.day.gridChargeCost).toFixed(2)} + supply $${S.day.supplyCost.toFixed(2)}${S.day.exportCredit > 0.005 ? ` − export $${S.day.exportCredit.toFixed(2)}` : ''}${S.s.tariff.controlled ? (S.s.tariff.controlled.timer ? ' (controlled load now runs on solar, in the grid figure)' : ` + controlled load $${S.day.clCost.toFixed(2)}`) : ''}`, v: Math.max(0, netCost(S.day)), color: C.green, text: `$${netCost(S.day).toFixed(2)}`, strong: true }], b.total / days)}
${bracketCostTable}`));

    // seasons
    const seasonCard = (x: Sys['seasons'][number], i: number) => `<td style="width:25%;${i < 3 ? 'padding-right:2mm' : ''}"><div class="sbox" style="background:${BNE[x.key].bg};border:1px solid ${BNE[x.key].edge}">
<div style="font-weight:800;color:${BNE[x.key].ink}">${x.label}</div>
<div class="small muted">${BNE[x.key].months} · ${BNE[x.key].temp}</div>
<div style="margin-top:6px;font-size:16pt;font-weight:800;color:${BNE[x.key].ink};line-height:1.1">${dollars(x.quarterSave)}</div>
<div class="small muted">saved this quarter</div>
<div style="margin-top:7px;height:8px;border-radius:4px;background:#cbd5e1;width:${(x.quarterBefore / S.maxQ) * 100}%"></div>
<div style="margin-top:2px;height:8px;border-radius:4px;background:${BNE[x.key].ink};width:${Math.max(1, (Math.max(0, x.quarterAfter) / S.maxQ) * 100)}%"></div>
<div class="small muted" style="margin-top:3px">${dollars(x.quarterBefore)} → <b style="color:${C.ink}">${dollars(Math.max(0, x.quarterAfter))}</b></div>
<div class="small" style="margin-top:4px">${modeledSelfPoweredLabel(x.self)} modelled solar-supplied</div>
<div class="small muted" style="margin-top:3px">${BNE[x.key].note}</div></div></td>`;
    out.push(section(`${h2(pt('Through the seasons'), C.teal)}
<p class="lead">Brisbane’s sun swings by about a third between summer and winter. Each card is the average day for that season.</p>
<table class="cols keep" style="margin:8px 0"><tr>${S.seasons.map(seasonCard).join('')}</tr></table>
<div class="legend"><span><i style="background:#cbd5e1"></i>Bill today (91 days)</span><span><i style="background:${C.teal}"></i>Bill with the system</span></div>
${callout(C.teal, 'The swing:', `savings peak in <b>${S.bestS.label}</b> (${dollars(S.bestS.quarterSave)} a quarter) and dip in <b>${S.worstS.label}</b> (${dollars(S.worstS.quarterSave)}). Your yearly figures already average all four.`)}`));

    // what-if + sensitivity
    const whatRows = [{ label: both ? shortName(S) : 'This system', sub: `${dollars(o.upfront)} up front · pays back ${yrs(o.payback)}`, v: o.tenYear, color: accent(S), text: dollars(o.tenYear), pill: '', strong: true },
      ...S.whatIf.map((w) => ({ label: w.label, sub: `${w.why} · ${dollars(w.o.upfront)} · ${yrs(w.o.payback)}`, v: w.o.tenYear, color: w.o.tenYear >= o.tenYear ? C.green : C.slate, text: dollars(w.o.tenYear), pill: `<span class="${w.o.tenYear >= o.tenYear ? 'good' : 'bad'}">${w.o.tenYear >= o.tenYear ? '+' : '−'}${dollars(Math.abs(w.o.tenYear - o.tenYear))}</span>`, strong: false }))];
    const sensRows = [{ label: 'Base case', v: o.tenYear, color: accent(S), text: dollars(o.tenYear), pill: '', strong: true },
      ...S.sens.map((x) => ({ label: x.label, v: x.o.tenYear, color: x.o.tenYear >= o.tenYear ? C.green : C.slate, text: dollars(x.o.tenYear), pill: `<span class="${x.o.tenYear >= o.tenYear ? 'good' : 'bad'}">${x.o.tenYear >= o.tenYear ? '+' : '−'}${dollars(Math.abs(x.o.tenYear - o.tenYear))}</span>`, strong: false }))];
    const mx = Math.max(1, ...whatRows.map((r) => r.v), ...sensRows.map((r) => r.v));
    out.push(section(`${h2(pt('What if you changed it?'), accent(S))}
<p class="lead">The 10-year net return when one thing changes. Green beats this system; grey doesn’t.</p>
${hbars(whatRows, mx)}
<h3>How safe is the return?</h3>
<p class="small muted ka" style="margin-top:0">The same system if prices, usage or install costs turn out differently.</p>
${hbars(sensRows, mx)}`));
    return out;
  };
  for (const S of systems) pages.push(...systemPages(S));

  // ---------- head to head ----------
  if (B) {
    const gap = (a: number, c: number) => `${c - a >= 0 ? '+' : '−'}${dollars(Math.abs(c - a))}`;
    pages.push(section(`${h2('Option A vs Option B', C.violet)}
<p class="lead">${verdictLine()}</p>
${payChart([{ o: A.o, color: C.orange, label: 'Option A' }, { o: B.o, color: C.blue, label: 'Option B' }])}
<h3>Where your home’s power comes from</h3>
<div class="keep"><table class="cols"><tr><td class="l" style="width:34%"><div class="card"><b>Today</b>${stack(srcParts(pc))}<span class="small muted">${n1(pc.gridHome)} kWh/day grid</span></div></td>
<td style="width:33%;padding:0 1.5mm"><div class="card"><b style="color:${C.orange}">Option A</b>${stack(srcParts(A.day))}<span class="small muted">${n1(A.day.gridHome)} kWh/day grid</span></div></td>
<td class="r" style="width:33%;padding-left:1.5mm"><div class="card"><b style="color:${C.blue}">Option B</b>${stack(srcParts(B.day))}<span class="small muted">${n1(B.day.gridHome)} kWh/day grid</span></div></td></tr></table>
${legend(SRC.map((s) => [s.label, s.color]))}</div>
<h3>Saved each quarter, by season <span class="small muted" style="font-weight:400">· B vs A: ${A.seasons.map((x, i) => `${x.label.slice(0, 3)} ${gap(x.quarterSave, B.seasons[i].quarterSave)}`).join(' · ')}</span></h3>
${bars(A.seasons.map((x, i) => ({ label: x.label, a: x.quarterSave, b: B.seasons[i].quarterSave })), 'Option B')}`));
  }

  // ---------- next steps ----------
  const quote = (S: Sys) => `${both ? shortName(S) + ': ' : ''}about ${fmtKw(S.o.newPv)} kW of panels${S.o.cap > 0 ? `, a ${fmtKw(S.o.cap)} kWh usable battery and a ${S.o.inverter} kW (or larger) hybrid inverter` : ''}.`;
  const step = (n: number, h: string, s: string) => `<div><div class="n">${n}</div><div><b>${h}</b><span>${s}</span></div></div>`;
  pages.push(section(`${h2('Next steps', C.orange)}
<div class="chk">
${step(1, 'Get 2–3 quotes', systems.map(quote).join('<br/>') + ' Compare against this report after rebates.')}
${step(2, 'Ask for usable capacity', 'Batteries are often quoted as total, not usable, kWh. This report uses usable.')}
${step(3, 'Check the warranty', `At least ${WARRANTY_HEALTH * 100}% capacity after 10 years, and any limit on total throughput (MWh).`)}
${step(4, 'Confirm export limits', 'Ask Energex about your connection and a 5 kW export limit on single-phase homes.')}
${step(5, 'Use the midday sun', 'Run the pool pump, dishwasher, hot water or EV charger while the panels are working.')}
${step(6, 'Pick the right electricity plan', 'See below. It can change what a battery earns.')}
</div>
<div class="card" style="margin-top:8px"><h3>Which electricity plan suits your battery?</h3>
<p style="margin:0 0 4px">${P && P.confirmed.plan && P.planModelled && P.planTitle ? `Every result here uses <b>${esc(P.planTitle)}</b>, the plan you chose, with savings measured against your bill today.` : `Every result here uses ${t.mode === 'flat' ? 'your single-rate plan' : 'your current time-of-use plan'}, with the battery filled from your own panels.`} Some batteries can connect to other plans that pay more or charge from the grid, and which ones depends on the battery.</p>
<div class="plans"><span class="now">Your current plan</span><span>Battery-friendly time-of-use</span><span>Virtual power plant</span><span>Wholesale-price plan</span></div>
<p class="small muted" style="margin:4px 0 0">${P ? 'The plans are compared on your system earlier in this report.' : 'Your Portal compares real plans and batteries side by side.'}</p></div>
<h3>Questions for your installer</h3>
<ul style="columns:2;column-gap:8mm">
<li>Which panel and battery brands, and what warranties?</li>
<li>Which electricity plans can this battery connect to?</li>
<li>What happens in a blackout; is backup included?</li>
<li>Does my roof’s direction or shade cut output?</li>
</ul>
${cta(true)}`));

  // ---------- the detail ----------
  const hourRows = (S: Sys) => S.hrs.map((r) => `<tr><td>${fmtTime(r.h)}</td><td class="num" style="color:${r.pv > 0.05 ? '#b45309' : '#cbd5e1'}">${n1(r.pv)}</td><td class="num">${n1(r.load)}</td><td class="num" style="color:${r.batt > 0.05 ? '#047857' : '#cbd5e1'}">${n1(r.batt)}</td><td class="num" style="color:${r.grid > 0.05 ? '#475569' : '#cbd5e1'}">${n1(r.grid)}</td><td class="num">${n1(r.exp)}</td><td class="num">${S.s.cap > 0 ? pct((r.soc / S.s.cap) * 100) : '—'}</td><td class="num">${r.price}c</td></tr>`).join('');
  const hourTable = (S: Sys) => `<table class="small"><thead><tr><th>Hour</th><th class="num">Solar</th><th class="num">Home</th><th class="num">Batt. to home</th><th class="num">Grid</th><th class="num">Export</th><th class="num">Battery</th><th class="num">Price</th></tr></thead><tbody>${hourRows(S)}</tbody></table>`;
  const hourCompact = (S: Sys) => `<table class="small" style="font-size:7.8pt"><thead><tr><th>Hour</th><th class="num">Solar</th><th class="num">Home</th><th class="num">Grid</th><th class="num">Batt.</th></tr></thead><tbody>${S.hrs.map((r) => `<tr><td style="padding:2px 5px">${fmtTime(r.h)}</td><td class="num" style="padding:2px 5px;color:${r.pv > 0.05 ? '#b45309' : '#cbd5e1'}">${n1(r.pv)}</td><td class="num" style="padding:2px 5px">${n1(r.load)}</td><td class="num" style="padding:2px 5px;color:${r.grid > 0.05 ? '#475569' : '#cbd5e1'}">${n1(r.grid)}</td><td class="num" style="padding:2px 5px">${S.s.cap > 0 ? pct((r.soc / S.s.cap) * 100) : '—'}</td></tr>`).join('')}</tbody></table>`;

  pages.push(`<section class="part newpage"><div class="dband"><b>The numbers behind the pictures</b><span>Every table below is the detail for a chart or card earlier in the report.</span></div>
${h2('Your bill, line by line', C.rose)}
<table class="keep"><thead><tr><th>Item</th><th class="num">Usage</th><th class="num">Per day</th><th class="num">Rate</th><th class="num">Cost</th></tr></thead><tbody>
${b.lines.map((l) => `<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${PERIOD_META[l.key].color};margin-right:6px"></i>${PERIOD_META[l.key].label}</td><td class="num">${Math.round(l.kWh)} kWh</td><td class="num">${n1(l.kWh / days)} kWh</td><td class="num">${l.rate}c/kWh</td><td class="num">$${l.cost.toFixed(2)}</td></tr>`).join('')}
<tr><td>Daily supply charge</td><td class="num">${days} days</td><td></td><td class="num">${t.supply}c/day</td><td class="num">$${b.supply.toFixed(2)}</td></tr>
${b.controlled ? `<tr><td>Controlled load</td><td class="num">${Math.round(b.controlled.kWh)} kWh</td><td class="num">${n1(b.controlled.kWh / days)} kWh</td><td class="num">${b.controlled.rate}c/kWh</td><td class="num">$${b.controlled.energy.toFixed(2)}</td></tr><tr><td>Controlled load supply charge</td><td class="num">${days} days</td><td></td><td class="num">${bill.controlled!.supply}c/day</td><td class="num">$${b.controlled.supply.toFixed(2)}</td></tr>` : ''}
${b.credit > 0 ? `<tr><td>Solar feed-in credit</td><td class="num">${Math.round(bill.exported)} kWh</td><td class="num">${n1(bill.exported / days)} kWh</td><td class="num">${t.feedIn}c/kWh</td><td class="num">−$${b.credit.toFixed(2)}</td></tr>` : ''}
<tr class="tot"><td>Total</td><td class="num">${Math.round(b.kWh)} kWh</td><td class="num">${n1(b.kWh / days)} kWh</td><td></td><td class="num">$${b.total.toFixed(2)}</td></tr></tbody></table>
${bill.existingPv > 0 ? `<p class="small muted">Your existing ${n1(bill.existingPv)} kW system makes about ${n1(solarPerDay(bill))} kWh a day in ${bill.season}; you exported ${n1(bill.exported / days)} kWh/day, so the rest is used at home as it is made.</p>` : ''}
${both ? `${h2('Option A vs Option B', C.violet)}${cmpTable(true)}` : ''}
${systems.map((S) => `${h2(`${both ? shortName(S) + ' · ' : ''}Year by year`, accent(S))}
<table class="keep"><thead><tr><th>Year</th><th class="num">Saving</th><th class="num">Running total (after upfront cost)</th></tr></thead><tbody>
${S.o.years.map((v, i) => { const c = cum(S.o)[i]; return `<tr><td>Year ${i + 1}</td><td class="num">${dollars(v)}</td><td class="num ${c >= 0 ? 'good' : 'bad'}">${dollars(c)}</td></tr>`; }).join('')}
</tbody></table>`).join('')}
${systems.map((S) => `${h2(`${both ? shortName(S) + ' · ' : ''}What-if and sensitivity`, accent(S))}
<table class="wide keep"><thead><tr><th>Option</th><th class="num">Upfront</th><th class="num">Saves yr 1</th><th class="num">Payback</th><th class="num">10-yr net</th><th class="num">ROI</th></tr></thead><tbody>
<tr class="hl"><td>${both ? shortName(S) : 'This system'}<div class="small muted">${sysLine(S.o)}</div></td><td class="num">${dollars(S.o.upfront)}</td><td class="num">${dollars(S.o.yearlySaving)}</td><td class="num">${yrs(S.o.payback)}</td><td class="num">${dollars(S.o.tenYear)}</td><td class="num">${pct(S.o.roi)}</td></tr>
${S.whatIf.map((w) => `<tr><td>${w.label}</td><td class="num">${dollars(w.o.upfront)}</td><td class="num">${dollars(w.o.yearlySaving)}</td><td class="num">${yrs(w.o.payback)}</td><td class="num ${w.o.tenYear >= S.o.tenYear ? 'good' : 'bad'}">${dollars(w.o.tenYear)}</td><td class="num">${pct(w.o.roi)}</td></tr>`).join('')}
${S.sens.map((x) => `<tr><td>${x.label}</td><td class="num">${dollars(x.o.upfront)}</td><td class="num">${dollars(x.o.yearlySaving)}</td><td class="num">${yrs(x.o.payback)}</td><td class="num ${x.o.tenYear >= 0 ? 'good' : 'bad'}">${dollars(x.o.tenYear)}</td><td class="num">${pct(x.o.roi)}</td></tr>`).join('')}
</tbody></table>`).join('')}
${systems.map((S) => `${h2(`${both ? shortName(S) + ' · ' : ''}Seasons`, C.teal)}
<table class="keep wide"><thead><tr><th>Season</th><th class="num">Solar a day</th><th class="num">Daily cost before</th><th class="num">Daily cost with the system</th><th class="num">Modelled solar-supplied share</th></tr></thead><tbody>
${S.seasons.map((x) => `<tr><td style="font-weight:700;color:${BNE[x.key].ink}">${x.label}</td><td class="num">${n1(x.pv)} kWh</td><td class="num">$${x.before.toFixed(2)}</td><td class="num"><b>$${x.cost.toFixed(2)}</b></td><td class="num">${modeledSelfPoweredLabel(x.self)}</td></tr>`).join('')}
</tbody></table>`).join('')}
${h2('Assumptions', C.slate)}
${kv([['Solar output', 'About 4.2 kWh per kW of panels a day on average over the year; more in summer, less in winter, and spread across the day for each season (checked against APVI Queensland solar curves)'], ['Solar installed (after rebates)', `about $${prices.solarPerKw}/kW on average; larger systems cost less per kW`], ['Panel size', `${prices.panelW} W`], ['Battery installed (after rebates)', P?.favourite ? `From your favourite, ${esc(P.favourite.name)} (${P.favourite.priceText} for ${fmtKw(P.favourite.kwh)} kWh, standard estimate); the calculator scales a straight-line total-price curve from $${Math.round(9 * battRate(prices, 9))} at 9 kWh to $${Math.round(48 * battRate(prices, 48))} at 48 kWh` : `Straight-line total-price curve from $${Math.round(9 * battRate(prices, 9))} at 9 kWh to $${Math.round(48 * battRate(prices, 48))} at 48 kWh`], ['Electricity price rises', `${prices.escalation}%/yr`], ['Household usage growth', `${prices.usageGrowth}%/yr`], ['Panel wear', '0.5%/yr'], ['Battery fade', '30% over 10 years at 1 equivalent full cycle/day, scaled to actual throughput'], ['Efficiency loss in the battery', '8% of what goes in'], ['Battery warranty floor', `${WARRANTY_HEALTH * 100}% at 10 years`]])}
<p class="small muted">Prices are after rebates. New solar is built from whole panels, starting at ${MIN_NEW_PV} kW; the whole array, existing plus new, is limited to 13.3 kW, or 15 kW when a battery is part of the system. A battery needs solar, so homes with no existing solar are only offered batteries together with at least the minimum new system. Single-phase homes use a 10 kW inverter; 3-phase homes step up to 20 kW above 24 kWh.</p>
${h2('Plain-English terms', C.slate)}
${cols(`<ul>
<li><b>kW</b> — the size or power of a system at a moment.</li>
<li><b>kWh</b> — energy over time; what your bill charges for.</li>
<li><b>Payback</b> — years until savings equal the upfront cost.</li>
<li><b>ROI</b> — 10-year net return as a % of upfront cost.</li></ul>`, `<ul>
<li><b>Modelled solar-supplied share</b> — estimated household use supplied by direct solar or solar charged into the battery in the model, on the day or on an earlier day. Energy the grid put into the battery is not counted. This is not a promise of off-grid or year-round independence.</li>
<li><b>Cycle</b> — one full charge and discharge of the battery.</li>
<li><b>Usable capacity</b> — energy the battery can actually deliver.</li>
<li><b>Feed-in tariff</b> — what you’re paid for exported solar.</li></ul>`)}
<div class="newpage">${h2('Hour by hour (kWh)', C.slate)}
${B ? `<p class="small muted">A typical day for each system. Battery = state of charge at the end of the hour.</p>${cols(`<h3 style="margin-top:0;color:${C.orange}">Option A</h3>${hourCompact(A)}`, `<h3 style="margin-top:0;color:${C.blue}">Option B</h3>${hourCompact(B)}`)}` : `<p class="small muted">A typical day with the system installed.</p>${hourTable(A)}`}
</div>
<div class="foot"><b>Watts Better</b> · Estimates only. Results use an average day in each Brisbane season, with an energy profile rebuilt from the electricity bill figures you entered. CO<sub>2</sub> uses a Queensland grid factor of 0.73 kg/kWh. Actual results depend on roof orientation, shading, equipment, installation quality, tariff changes and how you use energy. Get several quotes and confirm rebates before buying.</div>
</section>`);

  const body = mode === 'web'
    ? `<div class="toolbar">${logo(24, C.orange, C.navy)}<span class="wm">Watts <b>Better</b></span><span class="sub">Solar &amp; battery report</span><span class="sp"></span><button type="button" onclick="window.print()">Print / Save as PDF</button></div><main class="sheet">${pages.join('\n')}</main>`
    : pages.join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>${FONTS}<title>Watts Better — ${P ? 'Your report' : 'Solar &amp; battery report'}</title><style>${CSS}${THEME}${mode === 'web' ? WEB_CSS : ''}</style></head><body>
${body}
</body></html>`;
}
