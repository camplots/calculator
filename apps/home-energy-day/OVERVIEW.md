# Watts Better

Watts Better is a public planning tool for Brisbane households considering solar and battery upgrades. It assumes homes have no battery already installed; visitors may have existing solar. They enter electricity-bill figures, see a calibrated daily household energy profile, compare recommended systems, and explore a day with their chosen setup.

Billed kWh totals are apportioned into a 480-sample, three-minute household-demand profile. Time-of-use bracket imports and exports are preserved where the entered figures fit the modeled solar and export limits; within-bracket timing is an explicit smooth estimate, not measured interval data. The optimizer evaluates every eligible solar-and-battery combination against that profile at the bill's season and across four Brisbane seasonal solar profiles for whole-year comparisons. Invalid or disallowed system sizes are excluded by the app's equipment and panel-sizing rules.

All candidate simulations use 480 three-minute steps per day. Comparison cards lead with Year 1 and Year 10 annual-average profiles, each the average of the four seasons run as separate days, so they add up to the card's headline figures; the exact visitor bill-season profile is shown separately. Cards break main-meter imports into peak, shoulder and off-peak kWh and interval-priced costs, alongside source flows and bill reconciliation. Annual savings use the entered tariff rates across four seasonal solar profiles. Modelled solar-supplied shares count battery output as solar when the energy went in from solar, on the day or on an earlier day, and leave out grid-origin battery output; they are estimates, not off-grid or year-round guarantees. The ten-year financial projection interpolates savings between modeled endpoints and applies the configured electricity-price escalation. 

## The four recommendation categories

Every valid combination is tested: solar in whole panels (solar-only starts at 12 panels, 5.7 kW; with a battery from 3.8 kW), at most 13.3 kW in total without a battery and 15 kW with one, and every battery size in the list. This includes extra panels alone on a home that already exports. "Keep the current system" is never a candidate.

Each category is the best of all of those on its own measure, and nothing else:

- **Best overall**: the highest 10-year result, being savings over 10 years less the cost today. Usage growth (2% a year), panel wear and battery fade are all in that result. Battery fade follows the cycles the battery does: a full cycle a day loses 30% over 10 years, half a cycle a day 15%, within the 70% warranty floor. So a larger battery that cycles less keeps more capacity and covers growing use.
- **Fastest break even**: the shortest time to earn back the cost today.
- **Strongest ROI**: total 10-year savings against the cost today.
- **Most energy independent**: the lowest-cost system that supplies 99% or more of household use from solar and battery (the lower of Year 1 and Year 10). A modelled 100% is never stated, because there is always some loss or grid draw; it shows as `>99%`. If no system reaches 99%, the one with the highest share is shown, and where several supply exactly the same share (the solar is the limit, so a bigger battery adds nothing) the cheapest of them.

Savings are always measured against today's bill; electricity price rises apply to the savings only. There are no hidden tie-break rules, tolerance bands or step-up rules. A system that is best on more than one measure is shown once with each name. `tests/calculatorAudit.test.ts` re-checks every category against the full set of tested systems.

The day explorer lets visitors adjust a selected system and see its modeled energy flows. Compatible browser agents can also request a single-day simulation through a WebMCP tool while visiting the site. Reports and Portal views reuse the same household inputs and system assumptions. Results are estimates: actual generation and savings depend on weather, roof conditions, equipment, tariffs and household behavior.

The public site also includes campaign landing pages and a bill-first solar and battery sizing guide. The guide explains daily usage, tariff structures, feed-in credits and indicative battery sizing, with links into the calculator; its ranges are clearly presented as illustrative starting points rather than recommendations or guarantees.

Pricing, recommendations, profile calibration, financial projections, plan comparisons, reports and CRM handover run on the server. The interactive day simulation runs in the browser so its controls respond immediately.
