import type { Config } from './optimise';
import { Settings, Tariff, clTariffDay, clWindow, dollars, fmtTime } from './sim';

/** The system part of some settings, which is what a saving is worked out for. */
export const configOf = (s: Settings): Config => ({ newPv: s.newPv, cap: s.cap, inverter: s.inverter, gridCharge: s.gridCharge, exportLimit: s.exportLimit, threePhase: s.threePhase });

/** The plain-language explanation of a controlled load and of moving it to a daytime timer. The page and the report both use it, so the customer reads the same thing everywhere. */
export function controlledWords(t: Tariff) {
  const c = t.controlled;
  if (!c) return null;
  const w = clWindow(t)!;
  const perYear = clTariffDay(t) * 365;
  return {
    kWh: c.kWhPerDay,
    perYear,
    what: `Your bill has a controlled load: usually hot water on its own circuit, which the network switches on at set times (often overnight) at a cheaper rate, with its own daily supply charge. It uses about ${c.kWhPerDay.toFixed(1)} kWh a day and costs about ${dollars(perYear)} a year (${c.rate.toFixed(1)}c/kWh plus ${c.supply.toFixed(1)}c a day). On its own circuit it can’t use your solar or battery.`,
    timer: `On a daytime timer, an electrician moves that circuit onto your main supply and sets a timer so it can run across the middle of the day — about ${fmtTime(w.from)} to ${fmtTime(w.to)} (${Math.round((w.to - w.from) * 10) / 10} hours) for your ${c.kWhPerDay.toFixed(1)} kWh, drawing about ${w.kw.toFixed(1)} kW on average. Your hot water is then heated by your own solar instead of overnight grid power.`,
    changes: `The controlled load rate (${c.rate.toFixed(1)}c/kWh) and its separate daily supply charge (${c.supply.toFixed(1)}c a day) stop. The energy becomes part of your normal use: solar first, then the battery or the grid at your normal rate when the sun isn’t enough.`,
    caveats: 'It helps most when you have solar. With little or no solar the energy is bought at your normal rate, which is dearer than the controlled load rate, so it can cost more. Whether you can do it depends on your meter, hot water system and network, and it needs a licensed electrician (and your retailer or network) to change. We don’t change anything: your installer confirms whether it’s possible before you decide.',
  };
}
