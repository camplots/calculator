# Watts Better

Watts Better is a public planning tool for Brisbane households considering solar and battery upgrades. Visitors enter electricity-bill figures, see a calibrated daily household energy profile, compare recommended systems, and explore a day with their chosen setup.

The bill figures are fitted to a 24-hour load profile. That profile is interpolated at three-minute intervals for simulation; it is an estimate derived from bill totals, not interval-meter data. The optimizer evaluates every eligible solar-and-battery candidate against that calibrated profile at the bill's season, and also evaluates candidates across the four Brisbane seasonal solar profiles for whole-year comparisons. Invalid or disallowed system sizes are excluded by the app's equipment and panel-sizing rules.

All candidate simulations use 480 three-minute steps per day. Year-one and year-ten energy results are simulated at that resolution; the ten-year financial projection interpolates savings between those endpoints and applies the configured electricity-price escalation. Candidate rankings include return on investment, payback, energy independence and projected ten-year household spend.

The day explorer lets visitors adjust a selected system and see its modeled energy flows. Compatible browser agents can also request a single-day simulation through a WebMCP tool while visiting the site. Reports and Portal views reuse the same household inputs and system assumptions. Results are estimates: actual generation and savings depend on weather, roof conditions, equipment, tariffs and household behavior.

Pricing, recommendations, profile calibration, financial projections, plan comparisons, reports and CRM handover run on the server. The interactive day simulation runs in the browser so its controls respond immediately.
