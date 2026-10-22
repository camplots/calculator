import { Bill, Calibration, billLines, useKeys, solarPerDay } from './bill';
import { BATT_HEADROOM, Home, Option, Prices, WARRANTY_HEALTH, MIN_NEW_PV, evaluate, fmtKw, inverterFor, neighbourCaps, nightUse, panelKw } from './optimise';
import { DT, NAVY, PERIOD_META, Period, SEASONS, STEPS, Settings, Step, Totals, dollars, fmtTime, maxPv as pvLimit, milestones, netCost, simulate, totalsUpTo, chargeRate, windowLabel } from './sim';

const n1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '0.0');
const pct = (v: number) => `${Math.round(Number.isFinite(v) ? v : 0)}%`;
const yrs = (p: number) => (p < 50 ? `${p.toFixed(1)} yrs` : '10+ yrs');
const sysLine = (o: Option) => `+${fmtKw(o.newPv)} kW solar · ${fmtKw(o.cap)} kWh battery${o.cap > 0 ? ` · ${o.inverter} kW inverter` : ''}${o.gridCharge ? ' · bi-directional charging' : ''}`;
const cfg = (s: Settings) => ({ newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase });

// Watts Better palette (navy / orange / yellow) plus data colours for the charts
const C = { ink: '#0f172a', navy: '#1d2140', orange: '#ff8a00', yellow: '#ffd000', sun: '#f59e0b', green: '#10b981', teal: '#0d9488', sky: '#0ea5e9', rose: '#f43f5e', slate: '#94a3b8', violet: '#8b5cf6', blue: '#2563eb' };
const SRC = [
  { label: 'Solar, direct', color: C.sun },
  { label: 'Battery', color: C.green },
  { label: 'Grid', color: C.slate },
];

const logo = (px: number, bg: string, fg: string) => `<svg width="${px}" height="${px}" viewBox="0 0 32 32" style="vertical-align:middle"><rect width="32" height="32" rx="8" fill="${bg}"/><path d="M18.5 4 8 18h7l-2 10 11-15h-7z" fill="${fg}"/></svg>`;

let gid = 0; // unique SVG gradient ids
const legend = (items: [string, string][]) => `<div class="legend">${items.map(([l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div>`;

function lineChart(series: { values: number[]; color: string; label: string; fill?: boolean }[], xLabels: string[], unit: string) {
  const W = 640, H = 200, P = 34;
  const max = Math.max(0.1, ...series.flatMap((s) => s.values));
  const x = (i: number, len: number) => P + (i / Math.max(1, len - 1)) * (W - P - 8);
  const y = (v: number) => H - 22 - (v / max) * (H - 36);
  const grid = [0, 0.5, 1].map((f) => `<line x1="${P}" x2="${W - 8}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#e2e8f0"/><text x="${P - 4}" y="${y(max * f) + 3}" font-size="9" text-anchor="end" fill="#64748b">${n1(max * f)}</text>`).join('');
  const lines = series.map((s) => {
    const pts = s.values.map((v, i) => `${x(i, s.values.length)},${y(v)}`).join(' ');
    const area = s.fill ? `<polygon fill="${s.color}" fill-opacity="0.18" points="${x(0, s.values.length)},${y(0)} ${pts} ${x(s.values.length - 1, s.values.length)},${y(0)}"/>` : '';
    return `${area}<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" points="${pts}"/>`;
  }).join('');
  const xs = xLabels.map((l, i) => (l ? `<text x="${x(i, xLabels.length)}" y="${H - 6}" font-size="9" text-anchor="middle" fill="#64748b">${l}</text>` : '')).join('');
  return `<div class="keep"><svg viewBox="0 0 ${W} ${H}" width="100%">${grid}${lines}${xs}</svg>${legend(series.map((s) => [s.label, s.color]))}<div class="muted small">Units: ${unit}</div></div>`;
}

function bars(groups: { label: string; a: number; b?: number }[], la: string, lb?: string) {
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
  return `<svg viewBox="0 0 200 200" width="40mm" height="40mm" style="display:block;margin:0 auto">${wedges}<circle cx="100" cy="100" r="${RI}" fill="${NAVY}"/><text x="100" y="104" text-anchor="middle" font-size="19" font-weight="800" fill="#ffc93c">24hr</text><text x="100" y="117" text-anchor="middle" font-size="6.2" font-weight="700" fill="#ffffff" letter-spacing="1.2">RATE CLOCK</text>${labels}</svg>`;
}

function touBar(t: Bill['tariff']) {
  if (t.mode === 'flat') return `<div class="stack"><div style="width:100%;background:${PERIOD_META.flat.color}">Single rate · ${t.flat}c/kWh all day</div></div>`;
  return `<div class="keep">${rateClockSvg(t.hours)}
${legend((['peak', 'shoulder', 'offpeak'] as const).map((k) => [`${PERIOD_META[k].label} ${t[k]}c (${t.hours.filter((x) => x === k).length}h)`, PERIOD_META[k].color]))}</div>`;
}

function hourly(steps: Step[]) {
  return Array.from({ length: 24 }, (_, h) => {
    const ss = steps.filter((s) => Math.floor(s.hour) === h);
    const sum = (f: (s: Step) => number) => ss.reduce((a, s) => a + f(s) * DT, 0);
    const last = ss[ss.length - 1];
    return { h, pv: sum((s) => s.pv), load: sum((s) => s.load), batt: sum((s) => s.battSun + s.battOld + s.battGrid), grid: sum((s) => s.gridHome + s.chargeGrid), exp: sum((s) => s.exportKw), soc: last.socOld + last.socSun + last.socGrid, price: last.price };
  });
}

const srcParts = (t: Totals) => [
  { v: t.sunHome, color: C.sun, label: 'Solar, direct' },
  { v: t.battSun + t.battOld + t.battGrid, color: C.green, label: 'Battery' },
  { v: t.gridHome, color: C.slate, label: 'Grid' },
];

const BNE: Record<string, { months: string; temp: string; cloudy: number; note: string; bg: string; edge: string; ink: string }> = {
  summer: { months: 'Dec–Feb', temp: '21–30°C', cloudy: 0.4, note: 'Longest days and strongest sun, but afternoon storms and heavy air-con use.', bg: '#fff1e6', edge: '#fdc9a4', ink: '#c2410c' },
  autumn: { months: 'Mar–May', temp: '15–27°C', cloudy: 0.35, note: 'Days shorten and humidity eases; moderate output and usage.', bg: '#fef9e7', edge: '#f6dd8c', ink: '#a16207' },
  winter: { months: 'Jun–Aug', temp: '10–21°C', cloudy: 0.2, note: 'Clear, dry skies but a low sun — the leanest solar season; heating evenings.', bg: '#eaf3ff', edge: '#b4d2fb', ink: '#1d4ed8' },
  spring: { months: 'Sep–Nov', temp: '15–27°C', cloudy: 0.3, note: 'Bright, mild and dry — often the best balance of output and low usage.', bg: '#ecfbf3', edge: '#a7e8c5', ink: '#047857' },
};

type Ctx = { bill: Bill; calib: Calibration; home: Home; prices: Prices };

/** Everything the report needs to know about one system. */
function analyse(ctx: Ctx, tag: 'A' | 'B', s0: Settings) {
  const { home, prices, calib } = ctx;
  const s: Settings = { ...s0, cloud: 0 };
  const sHome = { ...home, existingPv: s.existingPv };
  const R = evaluate(sHome, prices, cfg(s), s.tariff);
  const o = R.o;
  const steps = simulate(s);
  const day = totalsUpTo(steps, STEPS - 1, s.tariff);

  // seasons: a sunny and an overcast day for this system, blended by Brisbane's share of cloudy days
  const seasons = SEASONS.map((x) => {
    const sunny = totalsUpTo(simulate({ ...s, cloud: 0, sunHours: x.sun }), STEPS - 1, s.tariff);
    const dull = totalsUpTo(simulate({ ...s, cloud: 75, sunHours: x.sun }), STEPS - 1, s.tariff);
    const self = (z: Totals) => (z.load > 0 ? ((z.load - z.gridHome) / z.load) * 100 : 0);
    const cloudy = BNE[x.key].cloudy;
    const blendCost = netCost(sunny) * (1 - cloudy) + netCost(dull) * cloudy;
    const blendSelf = self(sunny) * (1 - cloudy) + self(dull) * cloudy;
    const before = sunny.noSolarCost;
    return { key: x.key, label: x.label, pv: sunny.pv, dullPv: dull.pv, before, sunnyCost: netCost(sunny), dullCost: netCost(dull), blendCost, blendSelf,
      quarterBefore: before * 91, quarterAfter: blendCost * 91, quarterSave: (before - blendCost) * 91 };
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
    ...(lower !== undefined ? [{ label: `Smaller battery (${fmtKw(lower)} kWh)`, why: 'Cheaper, but less evening cover and faster wear', c: withCap(lower) }] : []),
    ...(higher !== undefined ? [{ label: `Larger battery (${fmtKw(higher)} kWh)`, why: 'More headroom, slower fade, higher cost', c: withCap(higher) }] : []),
    ...(s.existingPv + s.newPv + pvStep <= pvLimit(s.cap > 0) + 1e-6 ? [{ label: `Solar +${fmtKw(pvStep)} kW (${fmtKw(s.newPv + pvStep)} kW)`, why: 'More daytime cover and winter output', c: { ...cfg(s), newPv: r3(s.newPv + pvStep) } }] : []),
    ...(s.newPv - pvStep >= MIN_NEW_PV - 1e-6 ? [{ label: `Solar −${fmtKw(pvStep)} kW (${fmtKw(s.newPv - pvStep)} kW)`, why: 'Lower outlay, less winter cover', c: { ...cfg(s), newPv: r3(s.newPv - pvStep) } }] : []),
    { label: 'Solar only, no battery', why: 'Lowest cost; evenings stay on the grid', c: { ...cfg(s), cap: 0, inverter: 5, newPv: s.newPv <= keepNoBatt + 1e-6 ? s.newPv : keepNoBatt >= MIN_NEW_PV ? r3(keepNoBatt) : 0 } },
  ];
  const whatIf = variants.map((v) => ({ ...v, o: evaluate(sHome, prices, v.c, s.tariff).o }));

  const sens = [
    { label: 'No electricity price rises (0%/yr)', p: { ...prices, escalation: 0 } },
    { label: `Faster price rises (${prices.escalation + 3}%/yr)`, p: { ...prices, escalation: prices.escalation + 3 } },
    { label: 'Usage stays flat (0%/yr growth)', p: { ...prices, usageGrowth: 0 } },
    { label: 'Install costs 15% higher', p: { ...prices, solarPerKw: prices.solarPerKw * 1.15, battPerKwh: prices.battPerKwh * 1.15 } },
  ].map((x) => ({ ...x, o: evaluate(sHome, x.p, cfg(s), s.tariff).o }));

  // environmental: grid kWh avoided × Queensland emissions factor
  const pc = calib.totals;
  const co2 = Math.max(0, (pc.gridHome * 365 - (day.gridHome + day.chargeGrid) * 365 + day.exportE * 365 - pc.exportE * 365) * 0.73) / 1000;

  return {
    tag, s, o, baseline: R.baseline, steps, day, hrs: hourly(steps), ms: milestones(steps, s.cap), seasons, whatIf, sens, co2,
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
.keep { break-inside: avoid; page-break-inside: avoid; }
.wm { font-weight: 800; letter-spacing: -.01em; color: ${C.navy}; font-size: 11pt; margin-left: 6px; } .wm b { color: ${C.orange}; }
.cover { background: ${C.navy}; background-image: linear-gradient(135deg, ${C.navy} 0%, #2b3170 62%, #6b3a0a 100%); color: #fff; border-radius: 14px; padding: 20px 24px 22px; border-bottom: 6px solid ${C.orange}; }
.cover .wm { color: #fff; font-size: 16pt; margin-left: 10px; } .cover .wm b { color: ${C.yellow}; }
.cover .tag { float: right; font-size: 8.5pt; letter-spacing: .12em; text-transform: uppercase; color: #cbd5e1; margin-top: 9px; }
.cover h1 { font-size: 27pt; margin: 20px 0 4px; letter-spacing: -0.02em; line-height: 1.1; }
.cover .muted { color: #cbd5e1; }
.chip { display: block; margin-top: 8px; padding: 6px 12px; border-radius: 8px; background: rgba(255,255,255,.12); border-left: 5px solid ${C.orange}; font-weight: 600; font-size: 9.5pt; }
.chip.b { border-left-color: #60a5fa; } .chip b { color: ${C.yellow}; margin-right: 6px; }
h2 { font-size: 15pt; margin: 4px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #fde4c4; letter-spacing: -.01em; color: ${C.navy}; break-after: avoid; page-break-after: avoid; }
h2 .bar { display: inline-block; width: 6px; height: 15px; border-radius: 3px; margin-right: 8px; vertical-align: -2px; }
h3 { font-size: 11pt; margin: 14px 0 4px; color: #334155; break-after: avoid; page-break-after: avoid; }
p { margin: 4px 0 8px; } .muted { color: #64748b; } .small { font-size: 8.5pt; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; margin: 6px 0 10px; }
thead { display: table-header-group; } tr { break-inside: avoid; page-break-inside: avoid; }
th { text-align: left; font-size: 7.8pt; text-transform: uppercase; letter-spacing: .04em; color: #475569; background: #f1f5f9; border-bottom: 1.5px solid #cbd5e1; padding: 5px 6px; }
td { padding: 4px 6px; border-bottom: 1px solid #eef2f7; vertical-align: top; } .num { text-align: right; white-space: nowrap; }
tr.tot td { font-weight: 700; border-top: 1.5px solid #cbd5e1; background: #fff7ed; } tr.hl td { background: #fff7ed; font-weight: 600; }
table.cols { table-layout: fixed; margin: 0; } table.cols > tbody > tr > td, table.cols > tr > td { border: 0; padding: 0; vertical-align: top; }
table.cols td.l { padding-right: 3.5mm; } table.cols td.r { padding-left: 3.5mm; }
table.tiles { table-layout: fixed; margin: 8px -1.5mm 4px; width: calc(100% + 3mm); border-collapse: separate; border-spacing: 1.5mm 0; }
table.tiles td { border: 0; padding: 0; }
.tile { background: #fff; border-radius: 8px; padding: 7px 9px; border: 1px solid #e2e8f0; margin-bottom: 1.5mm; }
.mk { font-size: 7pt; text-transform: uppercase; letter-spacing: .06em; color: #64748b; } .mv { font-size: 14pt; font-weight: 800; letter-spacing: -.01em; } .ms { font-size: 7.5pt; color: #64748b; }
.callout { border-left: 4px solid; border-radius: 6px; padding: 8px 12px; margin: 9px 0; break-inside: avoid; page-break-inside: avoid; }
.card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 12px; break-inside: avoid; page-break-inside: avoid; }
.card h3 { margin-top: 0; }
.stack { display: flex; height: 22px; border-radius: 6px; overflow: hidden; margin: 4px 0; } .stack.thin { height: 16px; }
.stack div { color: #fff; font-size: 8pt; font-weight: 700; text-align: center; line-height: 22px; white-space: nowrap; } .stack.thin div { line-height: 16px; }
table.ticks { margin: 0; font-size: 7.5pt; color: #64748b; } table.ticks td { border: 0; padding: 0; } table.ticks td.c { text-align: center; } table.ticks td.r { text-align: right; }
.legend { font-size: 8.3pt; margin: 4px 0 8px; } .legend span { display: inline-block; margin-right: 14px; } .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.good { color: #047857; font-weight: 700; } .bad { color: #be123c; font-weight: 700; }
.pill { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 8pt; font-weight: 700; }
.banner { border-radius: 10px; padding: 9px 14px; margin: 0 0 10px; color: #fff; font-weight: 700; font-size: 10.5pt; break-after: avoid; page-break-after: avoid; }
.banner small { display: block; font-weight: 500; opacity: .92; font-size: 8.8pt; margin-top: 1px; }
.cta { margin: 12px 0; padding: 13px 16px; border-radius: 12px; background: ${C.navy}; color: #fff; break-inside: avoid; page-break-inside: avoid; border-bottom: 5px solid ${C.orange}; }
.cta .h { font-size: 14pt; font-weight: 800; } .cta .h span { color: ${C.orange}; } .cta ul { margin: 6px 0 0 16px; padding: 0; font-size: 9.5pt; line-height: 1.5; } .cta .s { font-size: 9.5pt; opacity: .92; margin-top: 3px; }
.cta .why { font-size: 9.5pt; margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: rgba(255,255,255,.1); } .cta .why b { color: ${C.yellow}; } .cta .go { font-size: 9.5pt; margin-top: 6px; color: ${C.yellow}; font-weight: 700; }
.season td { border: 0 !important; }
.sbox { border-radius: 10px; padding: 8px 10px; }
ul { margin: 4px 0 8px; padding-left: 18px; } li { margin: 3px 0; }
ol.steps { counter-reset: s; list-style: none; padding: 0; } ol.steps li { counter-increment: s; padding-left: 30px; position: relative; margin: 6px 0; }
ol.steps li:before { content: counter(s); position: absolute; left: 0; top: 0; width: 20px; height: 20px; border-radius: 50%; background: ${C.orange}; color: #fff; font-size: 8.5pt; font-weight: 700; text-align: center; line-height: 20px; }
.foot { margin-top: 14px; padding-top: 8px; border-top: 2px solid #fed7aa; font-size: 8pt; color: #64748b; }
.toolbar { display: none; }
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
  .part { margin-top: 26px; }
}
@media screen and (max-width: 680px) {
  body { font-size: 10pt; }
  .toolbar { padding: 8px 12px; } .toolbar .sub { display: none; } .toolbar button { padding: 8px 14px; }
  .sheet { margin: 0; border-radius: 0; padding: 14px 13px 40px; box-shadow: none; }
  .cover { padding: 16px 16px 18px; } .cover h1 { font-size: 21pt; } .cover .tag { display: none; }
  table.cols, table.cols > tbody, table.cols > tbody > tr, table.cols > tbody > tr > td { display: block; width: 100% !important; padding: 0 !important; }
  table.cols td.l { margin-bottom: 8px; }
  table.tiles { margin: 8px 0 4px; width: 100%; border-spacing: 0; } table.tiles > tbody { display: block; } table.tiles tr { display: flex; flex-wrap: wrap; }
  table.tiles td { display: block; width: 50% !important; padding: 0 3px; }
  table.wide { display: block; overflow-x: auto; }
  td, th { padding: 4px 5px; }
}
`;

export function buildReport(p: { bill: Bill; calib: Calibration; home: Home; prices: Prices; rec: Settings; cur: Settings }, mode: 'pdf' | 'web' = 'pdf') {
  const { bill, calib, home, prices, rec, cur } = p;
  const ctx: Ctx = { bill, calib, home, prices };
  const b = billLines(bill);
  const t = bill.tariff;
  const days = Math.max(1, bill.days);
  const pc = calib.totals;
  const night = nightUse(home);
  const peakRate = t.mode === 'flat' ? t.flat : t.peak;
  const date = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  const tweaked = JSON.stringify(cfg(rec)) !== JSON.stringify(cfg(cur)) || rec.existingPv !== cur.existingPv || JSON.stringify(rec.tariff) !== JSON.stringify(cur.tariff);

  const A = analyse(ctx, 'A', rec);
  const B = tweaked ? analyse(ctx, 'B', cur) : null;
  const systems: Sys[] = B ? [A, B] : [A];
  const both = !!B;
  const nameOf = (S: Sys) => (both ? (S.tag === 'A' ? 'Option A · Recommended system' : 'Option B · Your system') : 'Recommended system');
  const shortName = (S: Sys) => (both ? (S.tag === 'A' ? 'Option A' : 'Option B') : 'Your system');
  const accent = (S: Sys) => (S.tag === 'B' ? C.blue : C.orange);
  const solarValue = (prices.solarPerKw / (solarPerDay({ ...bill, existingPv: 1 }) * 365 * 10 * 0.975)) * 100;

  // ---------- building blocks ----------
  const cols = (l: string, r: string) => `<table class="cols"><tr><td class="l" style="width:50%">${l}</td><td class="r" style="width:50%">${r}</td></tr></table>`;
  const kv = (rows: [string, string][]) => `<table class="keep">${rows.map(([k, v]) => `<tr><td>${k}</td><td class="num">${v}</td></tr>`).join('')}</table>`;
  const tile = (k: string, v: string, c: string, sub = '') => `<div class="tile" style="border-top:4px solid ${c}"><div class="mk">${k}</div><div class="mv" style="color:${c}">${v}</div><div class="ms">${sub || '&nbsp;'}</div></div>`;
  const tiles = (items: string[]) => {
    const rows: string[] = [];
    for (let i = 0; i < items.length; i += 4) rows.push(`<tr>${items.slice(i, i + 4).map((x) => `<td style="width:25%">${x}</td>`).join('')}</tr>`);
    return `<table class="tiles keep">${rows.join('')}</table>`;
  };
  const callout = (color: string, title: string, body: string) => `<div class="callout" style="border-left-color:${color};background:${color}14"><b style="color:${color}">${title}</b><div>${body}</div></div>`;
  // sections flow one after another so pages fill; only the cover forces a new page
  const page = (_title: string, body: string) => `<section class="part">${body}</section>`;
  const stackCards = (a: string, b: string) => `${a}<div style="height:8px"></div>${b}`;
  const h2 = (title: string, color: string) => `<h2><span class="bar" style="background:${color}"></span>${title}</h2>`;
  const banner = (S: Sys, sub: string) => `<div class="banner" style="background:${accent(S)}">${nameOf(S)}<small>${sysLine(S.o)} — ${sub}</small></div>`;

  const cta = (full = false) => `<div class="cta">
<div class="h"><span>Next step –</span> Schedule a 15-min Chat</div>
<div class="s">These figures are a starting point. A free 15-minute chat turns them into a recommendation you can act on:</div>
<ul><li>Specific pricing from the Watts Better installer network</li><li>Battery brands and pricing for each option</li>${full ? '<li>Meter box and switchboard requirements</li><li>A specific energy plan recommendation — including which plans work with which batteries</li><li>Time for your questions and discussion</li>' : ''}</ul>
${full ? '<div class="why"><b>Why Watts Better?</b> We are the only business in Queensland that arranges independent inspections of every install through the Watts Better network, at no cost to you — plus expert guidance on solution and brand selection, and quality, compliant installations.</div>' : ''}
<div class="go">Book from the “Schedule my chat” button in the planner.</div></div>`;

  const sysTiles = (S: Sys) => tiles([
    tile('Upfront (after rebates)', dollars(S.o.upfront), C.navy),
    tile('Saving, year 1', dollars(S.o.yearlySaving), C.green, `${dollars(S.o.yearlySaving / 12)} a month`),
    tile('Payback', yrs(S.o.payback), C.orange),
    tile('10-year ROI', pct(S.o.roi), C.violet, `${dollars(S.o.tenYear)} net`),
    tile('Bill today', dollars(S.baseline.cost), C.slate, 'per year'),
    tile('Bill after upgrade', dollars(S.o.cost), C.teal, `${pct((1 - S.o.cost / Math.max(1, S.baseline.cost)) * 100)} lower`),
    tile('Self-powered', pct(S.o.selfPct), C.sun, 'of your home’s energy'),
    tile('CO<sub>2</sub> avoided', `${n1(S.co2)} t/yr`, C.green, `about ${Math.round(S.co2 * 45)} trees`),
  ]);

  const nutshell = (S: Sys) => callout(accent(S), both ? `In a nutshell — ${shortName(S)}` : 'In a nutshell', `Your home currently spends about <b>${dollars(S.baseline.cost)} a year</b> on electricity, most of it in the evening when the sun has gone. ${both ? 'This system' : 'The recommended system'} captures daytime sun for the home and stores the surplus to power your evenings and nights. Over ten years — allowing for ${prices.escalation}%/yr price rises, ${prices.usageGrowth}%/yr usage growth, panel wear and battery fade — it is expected to save <b>${dollars(S.o.tenYear + S.o.upfront)}</b> in total, paying for itself in about <b>${yrs(S.o.payback)}</b> and leaving you <b>${dollars(S.o.tenYear)}</b> ahead.`);

  const cmpRows: [string, (o: Option) => string, (o: Option) => number, boolean][] = [
    ['Upfront cost', (o) => dollars(o.upfront), (o) => o.upfront, false],
    ['Saving, year 1', (o) => dollars(o.yearlySaving), (o) => o.yearlySaving, true],
    ['Saving, year 10 (today’s prices)', (o) => dollars(o.saving10), (o) => o.saving10, true],
    ['Total 10-year savings', (o) => dollars(o.tenYear + o.upfront), (o) => o.tenYear + o.upfront, true],
    ['10-year net return', (o) => dollars(o.tenYear), (o) => o.tenYear, true],
    ['10-year ROI', (o) => pct(o.roi), (o) => o.roi, true],
    ['Payback', (o) => yrs(o.payback), (o) => o.payback, false],
    ['Self-powered', (o) => pct(o.selfPct), (o) => o.selfPct, true],
    ['Battery cycles / year', (o) => `${Math.round(o.cyclesYr)}`, (o) => o.cyclesYr, false],
    ['Battery capacity at year 10', (o) => pct(o.health10 * 100), (o) => o.health10, true],
  ];
  const diffPill = (a: number, c: number, up: boolean) => {
    const d = c - a;
    const same = Math.abs(d) < Math.max(0.005, Math.abs(a) * 0.005);
    const good = (d > 0) === up;
    return `<span class="pill" style="background:${same ? '#f1f5f9' : good ? '#d1fae5' : '#ffe4e6'};color:${same ? '#64748b' : good ? '#047857' : '#be123c'}">${same ? 'same' : good ? 'better' : 'worse'}</span>`;
  };
  const cmpTable = (withSystemRow: boolean) => B ? `<table class="keep"><thead><tr><th></th><th class="num" style="color:${C.orange}">Option A · Recommended</th><th class="num" style="color:${C.blue}">Option B · Your system</th><th class="num">B vs A</th></tr></thead><tbody>
${withSystemRow ? `<tr><td>System</td><td class="num small" style="white-space:normal">${sysLine(A.o)}</td><td class="num small" style="white-space:normal">${sysLine(B.o)}</td><td></td></tr>` : ''}
${cmpRows.map(([l, f, v, up]) => `<tr><td>${l}</td><td class="num">${f(A.o)}</td><td class="num">${f(B.o)}</td><td class="num">${diffPill(v(A.o), v(B.o), up)}</td></tr>`).join('')}
</tbody></table>` : '';
  const verdict = () => B ? callout(B.o.tenYear >= A.o.tenYear ? C.green : C.rose, 'Verdict', `Option B returns <b>${dollars(Math.abs(B.o.tenYear - A.o.tenYear))} ${B.o.tenYear >= A.o.tenYear ? 'more' : 'less'}</b> than the recommendation over 10 years. It costs ${dollars(Math.abs(B.o.upfront - A.o.upfront))} ${B.o.upfront >= A.o.upfront ? 'more' : 'less'} up front and saves ${dollars(Math.abs(B.o.tenYear + B.o.upfront - A.o.tenYear - A.o.upfront))} ${B.o.tenYear + B.o.upfront >= A.o.tenYear + A.o.upfront ? 'more' : 'less'} in total.${B.o.cap !== A.o.cap && B.o.cap > 0 ? ` The ${B.o.cap > A.o.cap ? 'larger' : 'smaller'} battery in Option B cycles ${Math.round(B.o.cyclesYr)} vs ${Math.round(A.o.cyclesYr)} times a year, holding about ${pct(B.o.health10 * 100)} vs ${pct(A.o.health10 * 100)} capacity at year 10.` : ''}`) : '';

  // ---------- pages ----------
  const pages: string[] = [];

  // cover + at a glance
  pages.push(`<section class="page">
<div class="cover">
  <div class="tag">Solar &amp; battery planner</div>
  <div>${logo(34, C.orange, C.navy)}<span class="wm">Watts <b>Better</b></span></div>
  <h1>Your solar &amp; battery report</h1>
  <div class="muted">Brisbane household · prepared ${date} · based on your ${days}-day ${bill.season} bill</div>
  ${systems.map((S) => `<div class="chip${S.tag === 'B' ? ' b' : ''}"><b>${both ? `Option ${S.tag}` : 'Recommended'}</b>${both ? (S.tag === 'A' ? 'Recommended system: ' : 'Your system: ') : ''}${sysLine(S.o)}</div>`).join('')}
</div>
${B ? `<h3>The two systems at a glance</h3>${cmpTable(false)}${verdict()}` : `${sysTiles(A)}${nutshell(A)}
<h3>Where your home’s power comes from</h3>
${cols(`<div class="card"><b>Today</b>${stack(srcParts(pc))}<span class="small muted">${n1(pc.gridHome)} kWh/day from the grid</span></div>`, `<div class="card"><b>After upgrade</b> <span class="small muted">(sunny day)</span>${stack(srcParts(A.day))}<span class="small muted">${n1(A.day.gridHome)} kWh/day from the grid</span></div>`)}
${legend(SRC.map((s) => [s.label, s.color]))}`}
${cta()}
</section>`);

  // current bill
  pages.push(page('Your current bill', `${h2('Your current bill', C.rose)}
<p>We start from your most recent ${days}-day bill. Your figures are laid out line by line so the costs match what you actually paid.</p>
<h3>Your time-of-use bands</h3>
${touBar(t)}
<table class="keep"><thead><tr><th>Item</th><th class="num">Usage</th><th class="num">Per day</th><th class="num">Rate</th><th class="num">Cost</th></tr></thead><tbody>
${b.lines.map((l) => `<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${PERIOD_META[l.key].color};margin-right:6px"></i>${PERIOD_META[l.key].label}</td><td class="num">${Math.round(l.kWh)} kWh</td><td class="num">${n1(l.kWh / days)} kWh</td><td class="num">${l.rate}c/kWh</td><td class="num">$${l.cost.toFixed(2)}</td></tr>`).join('')}
<tr><td>Daily supply charge</td><td class="num">${days} days</td><td></td><td class="num">${t.supply}c/day</td><td class="num">$${b.supply.toFixed(2)}</td></tr>
${b.credit > 0 ? `<tr><td>Solar feed-in credit</td><td class="num">${Math.round(bill.exported)} kWh</td><td class="num">${n1(bill.exported / days)} kWh</td><td class="num">${t.feedIn}c/kWh</td><td class="num">−$${b.credit.toFixed(2)}</td></tr>` : ''}
<tr class="tot"><td>Total</td><td class="num">${Math.round(b.kWh)} kWh</td><td class="num">${n1(b.kWh / days)} kWh</td><td></td><td class="num">$${b.total.toFixed(2)}</td></tr></tbody></table>
<h3>Where your money goes</h3>
<div class="keep">${stack([...b.lines.map((l) => ({ v: l.cost, color: PERIOD_META[l.key].color, label: PERIOD_META[l.key].label })), { v: b.supply, color: C.violet, label: 'Supply' }])}
${legend([...b.lines.map((l) => [`${PERIOD_META[l.key].label} $${l.cost.toFixed(0)}`, PERIOD_META[l.key].color] as [string, string]), [`Supply $${b.supply.toFixed(0)}`, C.violet]])}</div>
<p>That is about <b>$${(b.total / days).toFixed(2)} a day</b> or roughly <b>${dollars((b.total / days) * 365)} a year</b>.${bill.invoiceTotal ? ` Your invoice total was $${bill.invoiceTotal.toFixed(2)}.` : ''} ${t.mode === 'tou' ? `Peak power at ${t.peak}c costs ${n1(t.peak / Math.max(0.1, t.feedIn))}× what you earn exporting (${t.feedIn}c) — this gap is exactly what a battery exploits.` : ''}</p>
${bill.existingPv > 0 ? callout(C.sun, 'Your existing solar', `A ${n1(bill.existingPv)} kW system makes about ${n1(solarPerDay(bill))} kWh a day in ${bill.season}. You exported ${n1(bill.exported / days)} kWh/day, so the other ${n1(Math.max(0, solarPerDay(bill) - bill.exported / days))} kWh/day is used in your home as it’s produced. Exports earn just ${t.feedIn}c — storing them instead saves up to ${peakRate}c each.`) : ''}`));

  // energy profile
  pages.push(page('Your energy profile', `${h2('Your energy profile', C.sky)}
<p>Replicated from the electricity bill figures you entered and shown as an hour-by-hour average day — the same kWh in each time bracket${bill.existingPv > 0 ? ' and the same solar exports' : ''}, at the same cost. Every recommendation is tested against this profile.</p>
${lineChart([{ values: calib.steps.map((s) => s.load), color: C.ink, label: 'Home use', fill: true }, { values: calib.steps.map((s) => s.pv), color: C.sun, label: 'Existing solar', fill: true }], calib.steps.map((s) => (s.hour % 6 === 0 ? fmtTime(s.hour).replace(':00', '') : '')), 'kW')}
${cols(kv([['Total home use', `${n1(pc.load)} kWh/day`], ['Bought from the grid', `${n1(pc.gridHome)} kWh/day`], ['From your own solar', `${n1(pc.sunHome)} kWh/day`], ['Exported', `${n1(pc.exportE)} kWh/day`], ['Used 3pm–7am', `${n1(night)} kWh/day`]]),
`<table class="keep"><thead><tr><th>Bracket</th><th class="num">Per day</th><th class="num">Cost/day</th></tr></thead><tbody>
${useKeys(t).map((k) => `<tr><td>${PERIOD_META[k].label}</td><td class="num">${n1(calib.model[k])} kWh</td><td class="num">$${((calib.model[k] * t[k]) / 100).toFixed(2)}</td></tr>`).join('')}
<tr class="tot"><td>Total / day</td><td></td><td class="num">$${netCost(pc).toFixed(2)}</td></tr></tbody></table>`)}
${callout(C.sky, 'What this tells us', `${pct((night / Math.max(0.1, pc.load)) * 100)} of your daily use happens between 3pm and 7am, when panels produce little or nothing. That evening and overnight load (${n1(night)} kWh) is the main target for a battery, while daytime use is best met directly by solar.`)}`));

  // ---------- one set of pages per system ----------
  const diffs = (): string[] => {
    if (!B) return [];
    const out: string[] = [];
    const pk = panelKw(prices);
    if (Math.abs(A.o.newPv - B.o.newPv) > 1e-6) out.push(`Solar: <b>${fmtKw(B.o.newPv)} kW</b> (${Math.round(B.o.newPv / pk)} panels) instead of ${fmtKw(A.o.newPv)} kW (${Math.round(A.o.newPv / pk)} panels)`);
    if (Math.abs(A.o.cap - B.o.cap) > 1e-6) out.push(`Battery: <b>${fmtKw(B.o.cap)} kWh</b> instead of ${fmtKw(A.o.cap)} kWh`);
    if (A.o.inverter !== B.o.inverter && (A.o.cap > 0 || B.o.cap > 0)) out.push(`Inverter: <b>${B.o.inverter} kW</b> instead of ${A.o.inverter} kW`);
    if (A.o.gridCharge !== B.o.gridCharge) out.push(B.o.gridCharge ? `Bi-directional charging <b>switched on</b> (${windowLabel(B.s.tariff)})` : 'Bi-directional charging <b>switched off</b>');
    if (A.s.existingPv !== B.s.existingPv) out.push(`Existing solar assumed at <b>${n1(B.s.existingPv)} kW</b> instead of ${n1(A.s.existingPv)} kW`);
    if (JSON.stringify(A.s.tariff) !== JSON.stringify(B.s.tariff)) out.push('Tariff assumptions changed (rates, hours or grid-charging window)');
    return out;
  };

  const systemPages = (S: Sys) => {
    const o = S.o;
    const isA = S.tag === 'A';
    const pt = (x: string) => `${both ? shortName(S) + ' · ' : ''}${x}`;
    const rec0 = both ? (isA ? 'the recommended system' : 'your system') : 'the recommended system';
    const out: string[] = [];

    // overview
    out.push(page(pt('System overview'), `${both ? banner(S, isA ? 'the combination with the best 10-year return' : 'the system you built in the planner') : ''}${h2(isA ? (both ? 'Option A — the recommended system' : 'Why this system was recommended') : 'Option B — your system', accent(S))}
${both ? sysTiles(S) + nutshell(S) : ''}
${isA ? `<p>Hundreds of combinations of solar size, battery size and inverter were tested on runs of sunny and cloudy days in every season, then projected ten years ahead. The recommendation is the combination with the best 10-year return; where several are within 2%, the cheapest is chosen.</p>
<div class="callout" style="border-left-color:${C.orange};background:#fff7ed"><b style="color:${C.orange}">Recommended:</b> ${sysLine(o)}<br/>Upfront ${dollars(o.upfront)} · saves ${dollars(o.yearlySaving)} in year 1 · pays back in ${yrs(o.payback)} · 10-year net ${dollars(o.tenYear)} (ROI ${pct(o.roi)})</div>`
      : `<p>You started from the recommended system and made changes in the day explorer. Here is how Option B differs, and then the same full breakdown as Option A.</p>
<div class="callout" style="border-left-color:${C.blue};background:#eff6ff"><b style="color:${C.blue}">What you changed</b><ul style="margin:4px 0 0 16px">${diffs().map((d) => `<li>${d}</li>`).join('') || '<li>Settings were adjusted but the system is effectively the same.</li>'}</ul></div>`}
${stackCards(`<div class="card"><h3 style="color:${C.sun}">Solar — ${fmtKw(o.newPv)} kW</h3><ul>
<li>New systems start at ${MIN_NEW_PV} kW; smaller installs rarely pay once fixed costs are included.</li>
<li>Each new kW makes about ${n1(solarPerDay({ ...bill, existingPv: 1 }))} kWh/day in ${bill.season}, costing roughly ${n1(solarValue)}c/kWh over 10 years — far below your ${peakRate}c peak rate.</li>
<li>Total array ${n1(S.totalPv)} kW makes ${n1((S.totalPv * 4.2) / Math.max(0.1, pc.load))}× your daily use on average, leaving surplus to fill the battery even in winter.</li>
<li>Exports are limited to ${S.s.threePhase ? 'a higher limit on 3-phase homes' : '5 kW at any one time on single-phase homes'} and earn only ${t.feedIn}c, so going bigger mainly adds low-value exports.</li></ul></div>`,
`<div class="card"><h3 style="color:${C.green}">Battery — ${fmtKw(o.cap)} kWh</h3><ul>
<li>Your evening and overnight use is ${n1(night)} kWh. A battery is sized at least ${Math.round(BATT_HEADROOM * 100 - 100)}% larger (≥ ${Math.ceil(night * BATT_HEADROOM)} kWh) — not just to cover the night.</li>
<li>That headroom covers cloudy days, winter, usage that grows ${prices.usageGrowth}%/yr and the battery’s gradual fade.</li>
<li>${o.cap > 0 ? `About ${Math.round(o.cyclesYr)} full cycles a year → ~${pct(o.health10 * 100)} capacity at year 10 (warranty floor ${WARRANTY_HEALTH * 100}%). Bigger batteries cycle less and fade slower.` : 'This option has no battery, so evenings stay on the grid.'}</li>
<li>${o.gridCharge ? `Tops up from the grid ${windowLabel(S.s.tariff)} at ${chargeRate(S.s.tariff)}c/kWh so it fills reliably on dull days.` : 'Charged only from your own panels.'}</li></ul></div>`)}
${both ? '' : `<h3>Where your home’s power comes from</h3>`}
${both ? '' : cols(`<div class="card"><b>Today</b>${stack(srcParts(pc))}<span class="small muted">${n1(pc.gridHome)} kWh/day from the grid</span></div>`, `<div class="card"><b>After upgrade</b> <span class="small muted">(sunny day)</span>${stack(srcParts(S.day))}<span class="small muted">${n1(S.day.gridHome)} kWh/day from the grid</span></div>`)}`));

    // what-if + sensitivity
    out.push(page(pt('What if you changed it?'), `${h2(pt('What if you changed it?'), accent(S))}
<p>Each row changes one thing from ${rec0} so you can see the trade-off.</p>
<table class="wide"><thead><tr><th>Option</th><th class="num">Upfront</th><th class="num">Saves yr 1</th><th class="num">Payback</th><th class="num">10-yr net</th><th class="num">ROI</th></tr></thead><tbody>
<tr class="hl"><td>${both ? shortName(S) : 'Recommended'}<div class="small muted">${sysLine(o)}</div></td><td class="num">${dollars(o.upfront)}</td><td class="num">${dollars(o.yearlySaving)}</td><td class="num">${yrs(o.payback)}</td><td class="num">${dollars(o.tenYear)}</td><td class="num">${pct(o.roi)}</td></tr>
${S.whatIf.map((w) => `<tr><td>${w.label}<div class="small muted">${w.why}</div></td><td class="num">${dollars(w.o.upfront)}</td><td class="num">${dollars(w.o.yearlySaving)}</td><td class="num">${yrs(w.o.payback)}</td><td class="num ${w.o.tenYear >= o.tenYear ? 'good' : 'bad'}">${dollars(w.o.tenYear)}</td><td class="num">${pct(w.o.roi)}</td></tr>`).join('')}
</tbody></table>
<h3>How sensitive is the return?</h3>
<table class="keep"><thead><tr><th>Scenario</th><th class="num">Saves yr 1</th><th class="num">Payback</th><th class="num">10-yr net</th></tr></thead><tbody>
<tr class="hl"><td>Base case</td><td class="num">${dollars(o.yearlySaving)}</td><td class="num">${yrs(o.payback)}</td><td class="num">${dollars(o.tenYear)}</td></tr>
${S.sens.map((x) => `<tr><td>${x.label}</td><td class="num">${dollars(x.o.yearlySaving)}</td><td class="num">${yrs(x.o.payback)}</td><td class="num ${x.o.tenYear >= 0 ? 'good' : 'bad'}">${dollars(x.o.tenYear)}</td></tr>`).join('')}
</tbody></table>`));

    // ten-year outlook
    out.push(page(pt('Ten-year outlook'), `${h2(pt('Ten-year outlook'), accent(S))}
<p>Savings grow each year as electricity prices rise and your usage increases, partly offset by panels and battery slowly losing output.</p>
${bars(o.years.map((v, i) => ({ label: `Yr ${i + 1}`, a: v })), 'Yearly saving')}
<table><thead><tr><th>Year</th><th class="num">Saving</th><th class="num">Running total (after upfront cost)</th></tr></thead><tbody>
${o.years.map((v, i) => { const c = o.years.slice(0, i + 1).reduce((x, y) => x + y, 0) - o.upfront; return `<tr><td>Year ${i + 1}</td><td class="num">${dollars(v)}</td><td class="num ${c >= 0 ? 'good' : 'bad'}">${dollars(c)}</td></tr>`; }).join('')}
</tbody></table>
<p class="small muted">Running total = savings to date minus the upfront cost; it turns green in the year the system has paid for itself.</p>`));

    // seasons
    out.push(page(pt('Through the seasons'), `${h2(pt('Through the seasons in Brisbane'), C.teal)}
<p>Brisbane (27.5°S) gets plenty of sun year-round, but output still swings by roughly a third between the long, bright days of summer and short winter days. Each season below blends Brisbane’s typical share of sunny and overcast days.</p>
<table class="cols keep" style="margin:8px 0"><tr>${S.seasons.map((x, i) => `<td style="width:25%;${i < 3 ? 'padding-right:2mm' : ''}"><div class="sbox" style="background:${BNE[x.key].bg};border:1px solid ${BNE[x.key].edge}">
<div style="font-weight:800;color:${BNE[x.key].ink}">${x.label}</div>
<div class="small muted">${BNE[x.key].months} · ~${BNE[x.key].temp}</div>
<div class="small" style="margin-top:5px">${BNE[x.key].note}</div>
<div style="margin-top:7px;font-size:15pt;font-weight:800;color:${BNE[x.key].ink}">${dollars(x.quarterSave)}</div>
<div class="small muted">saved this quarter</div></div></td>`).join('')}</tr></table>
<h3>Quarterly bill: before vs after</h3>
<div class="keep">${S.seasons.map((x) => `<table style="margin:3px 0"><tr><td style="width:15mm;border:0;padding:0;font-weight:700;color:${BNE[x.key].ink}" class="small">${x.label}</td><td style="border:0;padding:0">
<div style="height:9px;border-radius:5px;background:#cbd5e1;width:${(x.quarterBefore / S.maxQ) * 100}%"></div>
<div style="height:9px;border-radius:5px;margin-top:2px;background:${BNE[x.key].ink};width:${Math.max(1, (Math.max(0, x.quarterAfter) / S.maxQ) * 100)}%"></div></td>
<td class="num small" style="width:38mm;border:0;padding:0">${dollars(x.quarterBefore)} to <b>${dollars(x.quarterAfter)}</b></td></tr></table>`).join('')}
<p class="small muted">Grey = current bill for a 91-day quarter; coloured = with the system (blended sunny/overcast).</p></div>
<h3>Season-by-season detail</h3>
<table class="keep wide"><thead><tr><th>Season</th><th class="num">Cloudy days</th><th class="num">Solar (sunny / dull)</th><th class="num">Daily cost before</th><th class="num">Sunny day</th><th class="num">Overcast day</th><th class="num">Typical day</th><th class="num">Self-powered</th></tr></thead><tbody>
${S.seasons.map((x) => `<tr><td style="font-weight:700;color:${BNE[x.key].ink}">${x.label}</td><td class="num">${pct(BNE[x.key].cloudy * 100)}</td><td class="num">${n1(x.pv)} / ${n1(x.dullPv)} kWh</td><td class="num">$${x.before.toFixed(2)}</td><td class="num">$${x.sunnyCost.toFixed(2)}</td><td class="num">$${x.dullCost.toFixed(2)}</td><td class="num"><b>$${x.blendCost.toFixed(2)}</b></td><td class="num">${pct(x.blendSelf)}</td></tr>`).join('')}
</tbody></table>
${callout(C.teal, 'What the seasonal swing means', `Savings peak in <b>${S.bestS.label}</b> (${dollars(S.bestS.quarterSave)} a quarter) and are lowest in <b>${S.worstS.label}</b> (${dollars(S.worstS.quarterSave)}) — a spread of ${dollars(S.bestS.quarterSave - S.worstS.quarterSave)}. ${S.worstS.blendSelf < 60 ? `In ${S.worstS.label.toLowerCase()} the home leans on the grid more on overcast days; extra panels help most then.` : 'Even the weakest season stays largely self-powered.'} Your yearly figures already average all four seasons.`)}`));

    // a day with this system
    out.push(page(pt('A day with the system'), `${h2(`${both ? (isA ? 'Option A' : 'Option B') + ' · a' : 'A'} day with ${both ? 'the system' : 'the recommended system'}`, C.green)}
<p>An average sunny day with the system installed. Solar powers the home first, any surplus charges the battery, then the rest is exported. In the evening the battery takes over until it runs low.</p>
${lineChart([{ values: S.steps.map((s) => s.load), color: C.ink, label: 'Home use' }, { values: S.steps.map((s) => s.pv), color: C.sun, label: 'Solar', fill: true }, { values: S.steps.map((s) => s.socOld + s.socSun + s.socGrid), color: C.green, label: 'Battery stored (kWh)', fill: true }], S.steps.map((s) => (s.hour % 6 === 0 ? fmtTime(s.hour).replace(':00', '') : '')), 'kW / kWh')}
${cols(`<h3 style="margin-top:0">Daily cost</h3>${kv([['Your current daily cost (bill)', `$${(b.total / days).toFixed(2)}`], ['Energy bought from grid', `$${(S.day.importCost - S.day.gridChargeCost).toFixed(2)}`], ...(S.day.gridChargeCost > 0.005 ? [['Midday battery top-up', `$${S.day.gridChargeCost.toFixed(2)}`] as [string, string]] : []), ['Daily supply charge', `$${S.day.supplyCost.toFixed(2)}`], ['Export credit', `−$${S.day.exportCredit.toFixed(2)}`], ['Net cost for the day', `$${netCost(S.day).toFixed(2)}`]])}`,
`<h3 style="margin-top:0">System health check</h3><table class="keep"><tbody>
<tr><td>Solar headroom</td><td class="num"><span class="pill" style="background:${S.day.pv / S.day.load >= 1.3 ? '#d1fae5' : '#fef3c7'}">${n1(S.day.pv / Math.max(0.1, S.day.load))}× use</span></td></tr>
<tr><td>Battery depth per day</td><td class="num"><span class="pill" style="background:${S.dodPct <= 75 ? '#d1fae5' : '#fef3c7'}">${pct(S.dodPct)}</span></td></tr>
<tr><td>Self-sufficiency</td><td class="num"><span class="pill" style="background:#e0f2fe">${pct(((S.day.sunHome + S.day.battSun + S.day.battOld) / Math.max(0.1, S.day.load)) * 100)}</span></td></tr>
<tr><td>Total solar</td><td class="num">${n1(S.totalPv)} kW</td></tr></tbody></table>
<p class="small muted">Aim for about 1.3× solar headroom and under 75% daily battery depth for long life.</p>`)}
<h3>Key moments</h3>
<table class="keep"><tbody>${S.ms.map((m) => `<tr><td>${m.label}</td><td class="num">${m.hour >= 0 ? fmtTime(m.hour) : '—'}</td></tr>`).join('')}</tbody></table>`));
    return out;
  };
  for (const S of systems) pages.push(...systemPages(S));

  // ---------- head to head ----------
  if (B) {
    pages.push(page('Head to head', `${h2('Option A vs Option B', C.violet)}
<p>The recommended system against the system you built, using exactly the same bill, energy profile and assumptions.</p>
${cmpTable(true)}
${verdict()}
<h3>Where your home’s power comes from</h3>
<div class="keep"><table class="cols"><tr><td class="l" style="width:34%"><div class="card"><b>Today</b>${stack(srcParts(pc))}<span class="small muted">${n1(pc.gridHome)} kWh/day grid</span></div></td>
<td style="width:33%;padding:0 1.5mm"><div class="card"><b style="color:${C.orange}">Option A</b>${stack(srcParts(A.day))}<span class="small muted">${n1(A.day.gridHome)} kWh/day grid</span></div></td>
<td class="r" style="width:33%;padding-left:1.5mm"><div class="card"><b style="color:${C.blue}">Option B</b>${stack(srcParts(B.day))}<span class="small muted">${n1(B.day.gridHome)} kWh/day grid</span></div></td></tr></table>
${legend(SRC.map((s) => [s.label, s.color]))}</div>`));

    pages.push(page('Head to head — ten years and seasons', `${h2('Ten-year outlook, side by side', C.violet)}
${bars(A.o.years.map((v, i) => ({ label: `Yr ${i + 1}`, a: v, b: B.o.years[i] })), 'Option A', 'Option B')}
<table><thead><tr><th>Year</th><th class="num" style="color:${C.orange}">A saving</th><th class="num" style="color:${C.orange}">A running total</th><th class="num" style="color:${C.blue}">B saving</th><th class="num" style="color:${C.blue}">B running total</th></tr></thead><tbody>
${A.o.years.map((v, i) => { const ca = A.o.years.slice(0, i + 1).reduce((x, y) => x + y, 0) - A.o.upfront; const cb = B.o.years.slice(0, i + 1).reduce((x, y) => x + y, 0) - B.o.upfront; return `<tr><td>Year ${i + 1}</td><td class="num">${dollars(v)}</td><td class="num ${ca >= 0 ? 'good' : 'bad'}">${dollars(ca)}</td><td class="num">${dollars(B.o.years[i])}</td><td class="num ${cb >= 0 ? 'good' : 'bad'}">${dollars(cb)}</td></tr>`; }).join('')}
</tbody></table>
<h3>Saved each quarter, by season</h3>
<table class="keep"><thead><tr><th>Season</th><th class="num">Option A</th><th class="num">Option B</th><th class="num">B vs A</th></tr></thead><tbody>
${A.seasons.map((x, i) => `<tr><td style="font-weight:700;color:${BNE[x.key].ink}">${x.label}</td><td class="num">${dollars(x.quarterSave)}</td><td class="num">${dollars(B.seasons[i].quarterSave)}</td><td class="num">${diffPill(x.quarterSave, B.seasons[i].quarterSave, true)}</td></tr>`).join('')}
</tbody></table>`));
  }

  // ---------- next steps ----------
  const quote = (S: Sys) => `<li><b>${both ? shortName(S) + ': ' : ''}around ${fmtKw(S.o.newPv)} kW of panels</b> and a ${fmtKw(S.o.cap)} kWh usable battery${S.o.cap > 0 ? ` with a ${S.o.inverter} kW (or larger) hybrid inverter` : ''}.</li>`;
  pages.push(page('Next steps', `${h2('Next steps', C.orange)}
<ol class="steps">
<li><b>Get 2–3 quotes</b> for ${both ? 'both options' : 'this system'}:<ul style="margin:3px 0">${systems.map(quote).join('')}</ul>Compare prices after STCs and any battery rebates against the assumptions in this report.</li>
<li><b>Ask about usable capacity</b> — battery sizes are often quoted as total, not usable. This report uses usable kWh.</li>
<li><b>Check the warranty</b>: at least ${WARRANTY_HEALTH * 100}% capacity after 10 years, and whether it limits total throughput (MWh).</li>
<li><b>Confirm export limits</b> with your network (Energex) and whether your inverter will be export-limited to 5 kW.</li>
<li><b>Review your tariff</b> once installed — a time-of-use plan${t.mode === 'flat' ? ' (you’re currently on a single rate)' : ''} or one with a free or cheap midday window can lift savings further.</li>
<li><b>Shift flexible loads</b> (dishwasher, pool pump, hot water, EV charging) into the middle of the day to use more of your own solar.</li>
</ol>
<h3>Questions to ask your installer</h3>
<ul>
<li>What panel and battery brands are you quoting, and what are their warranties?</li>
<li>Is the inverter battery-ready and can it charge from the grid if my plan offers cheap midday power?</li>
<li>How will the system behave in a blackout — is backup power included?</li>
<li>Does the roof orientation or shading reduce output compared with a north-facing roof?</li>
</ul>
${cta(true)}`));

  // ---------- assumptions + glossary ----------
  pages.push(page('Assumptions & glossary', `${h2('Assumptions', C.slate)}
${kv([['Solar installed (after rebates)', `$${prices.solarPerKw}/kW`], ['Panel size', `${prices.panelW} W`], ['Battery installed (after rebates)', `$${prices.battPerKwh}/kWh`], ['Inverter above 10 kW', `$${prices.inverterPerKw}/kW`], ['Electricity price rises', `${prices.escalation}%/yr`], ['Household usage growth', `${prices.usageGrowth}%/yr`], ['Panel wear', '0.5%/yr'], ['Battery round-trip efficiency', '92%'], ['Battery warranty floor', `${WARRANTY_HEALTH * 100}% at 10 years`]])}
<p class="small muted">Prices are after rebates. New solar is built from whole panels, starting at ${MIN_NEW_PV} kW; the whole array, existing plus new, is limited to 13.3 kW, or 15 kW when a battery is part of the system. A battery needs solar, so homes with no existing solar are only offered batteries together with at least the minimum new system. Single-phase homes use a 10 kW inverter; 3-phase homes step up to 20 kW above 24 kWh.</p>
${h2('Glossary', C.slate)}
${cols(`<ul>
<li><b>kW</b> — the size or power of a system at a moment.</li>
<li><b>kWh</b> — energy over time; what your bill charges for.</li>
<li><b>Payback</b> — years until savings equal the upfront cost.</li>
<li><b>ROI</b> — 10-year net return as a % of upfront cost.</li></ul>`, `<ul>
<li><b>Self-powered</b> — share of your energy from your own panels or battery.</li>
<li><b>Cycle</b> — one full charge and discharge of the battery.</li>
<li><b>Usable capacity</b> — energy the battery can actually deliver.</li>
<li><b>Feed-in tariff</b> — what you’re paid for exported solar.</li></ul>`)}
<div class="foot"><b>Watts Better</b> · Estimates only. Results blend sunny and overcast days in each Brisbane season using an energy profile replicated from the electricity bill figures you entered. CO<sub>2</sub> uses a Queensland grid factor of 0.73 kg/kWh. Actual results depend on roof orientation, shading, equipment, installation quality, tariff changes and how you use energy. Get several quotes and confirm rebates before buying.</div>`));

  // ---------- appendix: hour by hour ----------
  const hourRows = (S: Sys) => S.hrs.map((r) => `<tr><td>${fmtTime(r.h)}</td><td class="num" style="color:${r.pv > 0.05 ? '#b45309' : '#cbd5e1'}">${n1(r.pv)}</td><td class="num">${n1(r.load)}</td><td class="num" style="color:${r.batt > 0.05 ? '#047857' : '#cbd5e1'}">${n1(r.batt)}</td><td class="num" style="color:${r.grid > 0.05 ? '#475569' : '#cbd5e1'}">${n1(r.grid)}</td><td class="num">${n1(r.exp)}</td><td class="num">${S.s.cap > 0 ? pct((r.soc / S.s.cap) * 100) : '—'}</td><td class="num">${r.price}c</td></tr>`).join('');
  const hourTable = (S: Sys) => `<table class="small"><thead><tr><th>Hour</th><th class="num">Solar</th><th class="num">Home</th><th class="num">Batt. to home</th><th class="num">Grid</th><th class="num">Export</th><th class="num">Battery</th><th class="num">Price</th></tr></thead><tbody>${hourRows(S)}</tbody></table>`;
  const hourCompact = (S: Sys) => `<table class="small" style="font-size:7.8pt"><thead><tr><th>Hour</th><th class="num">Solar</th><th class="num">Home</th><th class="num">Grid</th><th class="num">Batt.</th></tr></thead><tbody>${S.hrs.map((r) => `<tr><td style="padding:2px 5px">${fmtTime(r.h)}</td><td class="num" style="padding:2px 5px;color:${r.pv > 0.05 ? '#b45309' : '#cbd5e1'}">${n1(r.pv)}</td><td class="num" style="padding:2px 5px">${n1(r.load)}</td><td class="num" style="padding:2px 5px;color:${r.grid > 0.05 ? '#475569' : '#cbd5e1'}">${n1(r.grid)}</td><td class="num" style="padding:2px 5px">${S.s.cap > 0 ? pct((r.soc / S.s.cap) * 100) : '—'}</td></tr>`).join('')}</tbody></table>`;
  pages.push(page('Appendix · hour by hour', `${h2('Appendix: hour by hour (kWh)', C.slate)}
${B ? `<p class="small muted">A typical sunny day for each system. Battery = state of charge at the end of the hour.</p>${cols(`<h3 style="margin-top:0;color:${C.orange}">Option A</h3>${hourCompact(A)}`, `<h3 style="margin-top:0;color:${C.blue}">Option B</h3>${hourCompact(B)}`)}` : `<p class="small muted">A typical sunny day with the system installed.</p>${hourTable(A)}`}`));

  const body = mode === 'web'
    ? `<div class="toolbar">${logo(24, C.orange, C.navy)}<span class="wm">Watts <b>Better</b></span><span class="sub">Solar &amp; battery report</span><span class="sp"></span><button type="button" onclick="window.print()">Print / Save as PDF</button></div><main class="sheet">${pages.join('\n')}</main>`
    : pages.join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Watts Better — Solar &amp; battery report</title><style>${CSS}${mode === 'web' ? WEB_CSS : ''}</style></head><body>
${body}
</body></html>`;
}
