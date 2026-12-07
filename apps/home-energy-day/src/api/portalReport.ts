import { z } from 'zod';
import { createEndpoint, ZiteError } from 'zitejs/backend';
import { Bill, billErrors } from '../lib/bill';
import { calibrate } from '../server/calibrate';
import { DEFAULT_PRICES, Home, Option, Prices, battDiscount, battLinePrice, evaluate, inverterFor, optimise } from '../server/optimise';
import { Settings, Tariff } from '../lib/sim';
import { previewTariff } from '../server/plans';
import { PortalPart, buildReport } from '../server/report';

/**
 * The customer's Complete Report, built from their Portal choices (the Watts Better CRM calls this). It is the planner's own report,
 * the same pages and the same engine, filled in with what they have chosen so far: the system, the electricity plan and the battery
 * shortlist (priced at each battery's real upper-end price). Anything not chosen yet shows as "to be chosen", so there is one report
 * that grows as they go. Nothing is read or stored here; the CRM renders the returned HTML to a PDF.
 */

const batterySchema = z.object({ name: z.string().max(200), kwh: z.number().min(0).max(200), price: z.number().min(0), priceMin: z.number().nullable().optional(), priceMax: z.number().nullable().optional() });

const savedSchema = z.object({
  bill: z.unknown(),
  home: z.object({ existingPv: z.number(), loadScale: z.array(z.number()).length(24), tariff: z.unknown() }),
  prices: z.object({ solarPerKw: z.number(), battPerKwh: z.number(), escalation: z.number(), usageGrowth: z.number(), panelW: z.number() }).partial().optional(),
  rec: z.object({ existingPv: z.number(), newPv: z.number(), cap: z.number(), inverter: z.number(), gridCharge: z.boolean(), exportLimit: z.number().optional(), threePhase: z.boolean().optional(), tariff: z.unknown() }),
});

const PLAN_TITLES = {
  current: { title: 'Your current plan', note: 'The plan on your bill today. Savings come from your own solar and battery.' },
  tou: { title: 'Battery-friendly time-of-use', note: 'Free or very cheap midday power, so the battery fills from the grid as well as your panels.' },
  vpp: { title: 'Virtual power plant (VPP)', note: 'The retailer pays you to share your battery at busy times.' },
  wholesale: { title: 'Wholesale-price plan', note: 'Prices follow the market every half hour; a battery buys low and avoids the spikes.' },
} as const;

// The report greets the customer by first name only (from firstName, else the first word of name); blank falls back to "Your home"
const customerName = (first?: string, _last?: string, name?: string) =>
  (first ?? '').trim().split(/\s+/)[0] || (name ?? '').trim().split(/\s+/)[0] || undefined;
const money = (v: number) => `$${Math.round(v).toLocaleString('en-AU')}`;
// no brand price entered yet (price 0): no price is shown for the specific battery
// no brand price yet: the typical installed price for the size, off the planner's battery price line
const priceText = (b: z.infer<typeof batterySchema>) => (b.price <= 0 ? money(Math.round(battLinePrice(b.kwh))) : b.priceMin && b.priceMax && b.priceMax > b.priceMin ? `${money(b.priceMin)}–${money(b.priceMax).slice(1)}` : money(b.price));

export default createEndpoint({
  description: 'The customer\'s Complete Report (HTML) from their planner results and Portal choices',
  inputSchema: z.object({
    inputs: z.unknown(),
    choice: z.object({
      /** The Portal system: new solar kW and new battery kWh */
      newPv: z.number().min(0).max(40),
      batteryKwh: z.number().min(0).max(200),
      plan: z.enum(['current', 'tou', 'vpp', 'wholesale']),
      confirmed: z.object({ system: z.boolean(), plan: z.boolean() }),
      favourite: batterySchema.nullable(),
      /** The rest of the shortlist */
      others: z.array(batterySchema).max(4),
    }),
    name: z.string().max(200).optional(),
    /** The customer's first and last name (preferred over `name`) */
    firstName: z.string().max(100).optional(),
    lastName: z.string().max(100).optional(),
    chatTime: z.string().nullable().optional(),
    portalUrl: z.string().max(500).optional(),
    bookingUrl: z.string().max(1000).optional(),
    progress: z.object({ portal: z.boolean(), batteries: z.boolean(), plans: z.boolean(), chat: z.boolean(), fullReport: z.boolean(), intro: z.boolean(), photos: z.boolean(), introduced: z.boolean() }).partial().optional(),
  }),
  outputSchema: z.object({ html: z.string() }),
  execute: async ({ input }) => {
    const saved = savedSchema.safeParse(input.inputs);
    const bill = saved.success ? (saved.data.bill as Bill | undefined) : undefined;
    if (!saved.success || !bill || typeof bill !== 'object' || billErrors(bill).length) {
      throw new ZiteError({ code: 'BAD_REQUEST', message: 'Planner inputs have no usable bill', userFacingMessage: 'This report needs a newer planner result.' });
    }
    const { choice } = input;
    const calib = calibrate(bill);
    const r = saved.data.rec;
    const today = r.tariff as Tariff;
    const home: Home = { existingPv: r.existingPv, loadScale: calib.loadScale, loadProfileKw: calib.loadProfileKw, sunHours: calib.settings.sunHours, season: calib.settings.season, tariff: today };
    const tp = r.threePhase === true;
    const exportLimit = r.exportLimit ?? (tp ? 15 : 5);
    const base0: Prices = { ...DEFAULT_PRICES, ...(saved.data.prices ?? {}) };

    // the plan the figures run on: the battery-friendly plan is modelled; VPP and wholesale are priced in the chat, so today's plan
    const modelled = choice.plan === 'current' || choice.plan === 'tou';
    const runTou = choice.confirmed.plan && choice.plan === 'tou';
    const tariff: Tariff = runTou ? previewTariff(today) : today;
    const sys = (newPv: number, newKwh: number, t: Tariff = tariff): Settings => {
      const cap = newKwh;
      return {
        existingPv: r.existingPv, newPv, cap, inverter: inverterFor(cap, tp), gridCharge: t !== today && cap > 0, exportLimit, threePhase: tp,
        loadScale: calib.loadScale, loadProfileKw: calib.loadProfileKw, sunHours: calib.settings.sunHours, season: calib.settings.season, tariff: t,
      };
    };
    const cfg = (s: Settings) => ({ newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase });

    // A real battery quote scales the planner's straight-line total-price curve to match that size and price.
    const pricedAt = (b: { kwh: number; price: number } | null): Prices => {
      if (!b || b.kwh <= 0 || b.price <= 0) return base0;
      return { ...base0, battPerKwh: Math.max(100, b.price / (b.kwh * battDiscount(b.kwh))) };
    };
    const prices = pricedAt(choice.favourite);
    const ev = (s: Settings, pr: Prices = prices): Option => evaluate({ ...home, existingPv: s.existingPv }, pr, cfg(s), s.tariff, today).o;

    // Option A: the planner's recommendation; Option B: what they have in the Portal (system, and their favourite's size)
    const recNew = r.cap;
    const A = sys(r.newPv, recNew);
    const portalKwh = choice.batteryKwh > 0 ? (choice.favourite?.kwh ?? choice.batteryKwh) : 0;
    const B = sys(choice.newPv, portalKwh);
    // The Portal only lets the customer pick one of the planner's recommended systems — a preference, not a tweak — so it never turns
    // the report into an A-versus-B comparison. A confirmed pick (or the same system with a real battery size) simply replaces the
    // recommendation; a different system they haven't confirmed yet stays the recommendation. Side-by-side comparisons are only for
    // systems the visitor actually tweaked in the calculator, and that report is built by the planner itself.
    const sameSystem = Math.abs(choice.newPv - r.newPv) < 1e-6 && Math.abs(choice.batteryKwh - recNew) < 1e-6;
    const mine = choice.confirmed.system || sameSystem ? B : A;
    const recSys = mine;

    // the options, side by side
    const all = [choice.favourite ? { ...choice.favourite, fav: true } : null, ...choice.others.map(b => ({ ...b, fav: false }))].filter((b): b is NonNullable<typeof b> => !!b);
    const shortlist = mine.cap > 0 || all.length
      ? all.map(b => ({ name: b.name, kwh: b.kwh, priceText: priceText(b), priced: b.price > 0, fav: b.fav, o: ev(sys(mine.newPv, b.kwh), pricedAt(b)) }))
      : [];
    const myNew = mine.cap;
    const plans = (['current', 'tou', 'vpp', 'wholesale'] as const).map(k => {
      const o = k === 'current' ? ev(sys(mine.newPv, myNew, today)) : k === 'tou' ? ev(sys(mine.newPv, myNew, previewTariff(today))) : null;
      return { title: PLAN_TITLES[k].title, note: PLAN_TITLES[k].note, o, chosen: choice.confirmed.plan && choice.plan === k, best: false };
    });
    const bestPlan = plans.filter((x): x is typeof x & { o: Option } => !!x.o)
      .sort((a, b) => b.o.tenYear - a.o.tenYear || b.o.roi - a.o.roi || a.o.upfront - b.o.upfront || a.o.cap - b.o.cap || a.o.newPv - b.o.newPv)[0];
    for (const x of plans) x.best = x === bestPlan;

    const mineO = ev(mine);
    const picks = optimise({ ...home, tariff }, prices, runTou, tp).picks;
    const seen: { newPv: number; cap: number }[] = [];
    // a system that wins more than one category is listed once, under each category's name
    const names = new Map<number, string[]>();
    const found = picks.flatMap(pk => {
      const again = seen.findIndex(x => Math.abs(x.newPv - pk.o.newPv) < 1e-6 && Math.abs(x.cap - pk.o.cap) < 1e-6);
      if (again >= 0) { names.set(again, [...(names.get(again) ?? []), pk.label]); return []; }
      names.set(seen.length, [pk.label]);
      seen.push({ newPv: pk.o.newPv, cap: pk.o.cap });
      const s = sys(pk.o.newPv, pk.o.cap);
      // the customer's own system reuses the exact same calculation as every other page (no separately rounded copy)
      const isMine = Math.abs(s.newPv - mine.newPv) < 0.05 && Math.abs(s.cap - mine.cap) < 0.05;
      return [{ label: pk.label, blurb: pk.blurb, o: isMine ? mineO : ev(s), chosen: isMine }];
    });
    const systems = found.map((x, i) => ({ ...x, label: (names.get(i) ?? [x.label]).join(' · ') }));

    const portal: PortalPart = {
      name: customerName(input.firstName, input.lastName, input.name),
      confirmed: choice.confirmed,
      planTitle: PLAN_TITLES[choice.plan].title,
      planModelled: modelled,
      favourite: choice.favourite && choice.favourite.price > 0 ? { name: choice.favourite.name, kwh: choice.favourite.kwh, price: choice.favourite.price, priceText: priceText(choice.favourite) } : null,
      shortlist,
      plans,
      systems,
      bookingUrl: input.bookingUrl,
      chatTime: input.chatTime ?? null,
    };
    const html = buildReport({
      bill, calib, home, prices, rec: recSys, cur: mine, baseTariff: today,
      chatUrl: input.bookingUrl, portalUrl: input.portalUrl, progress: input.progress ?? { portal: true }, portal,
    });
    return { html };
  },
});
