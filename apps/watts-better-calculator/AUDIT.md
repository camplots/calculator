# Home Energy Day calculator: audit and repair status

Historical snapshot: 2026-11-17. The findings and source-path conclusions below describe that earlier code state and are **superseded** where they conflict with the current implementation.

Current implementation update (2026-12-06): the bill profile is rebuilt as 480 explicit three-minute samples. It preserves billed kWh per tariff bracket and exports without stretching individual hours to force a curve fit; flat-rate bills use the selected pattern, and TOU bills use a smooth reference curve. All eligible system combinations are evaluated at full resolution. A zero-cost “keep current system” candidate can beat an unprofitable upgrade. The calculator assumes no home has an existing battery; existing solar remains supported. Solar panel-side potential is total array kW × seasonal kWh/kW/day; the four seasonal yields average exactly 4.2, or 42 kWh/day for 10 kW before inverter/export limits. Calculated-system cards now lead with Year 1/Year 10 annual-average solar profiles at 4.2 kWh/kW/day, with the exact visitor bill-season profiles shown separately. They expose panel potential and system losses, each source supplying household demand, and interval-priced peak/shoulder/off-peak import kWh, costs and effective rates; annual bills and savings use the entered TOU rates across all four seasonal runs. Solar-supplied shares exclude grid-origin discharge and battery carry-in of unknown origin, display as `>99%` at the ceiling, and are explicitly not an off-grid or year-round guarantee. The EnergyAustralia fixture now treats $83.66 as the full-period supply charge, not a cents-per-day value. Regression tests cover candidate coverage, selected-season profile metrics, energy-source accounting, the 4.2 annual average, and both resolutions.

The historical sections below are retained as an audit record; they are not a statement of current behavior.

## Full calculator rebuild (2026-12-06)

**Scope:** bill reconstruction → 480-point household profile → energy simulation → all eligible system combinations → 10-year comparison. The rebuild follows the owner's instruction that TOU totals are trusted, but demand must not be concentrated into arbitrary hours to make the modeled export figure fit.

- **Bill arithmetic:** rate and supply units are explicit. The EnergyAustralia regression case uses 526 kWh peak, 413 kWh off-peak, 66 kWh export, and $83.66 supply over 94 days. That supply input is `83.66 × 100 / 94` cents/day; bill reconstruction returns $83.66 supply for the period and $253.855 total from the supplied lines. The previous fixture divided the $83.66 by 94 without converting dollars to cents, then divided by 100 again in its expected value.
- **Profile:** `calibrate()` creates 480 three-minute samples directly. It apportions each measured grid-import total over the matching tariff intervals using the smooth reference shape; flat-rate bills retain the selected household pattern. Solar output follows the seasonal curve, and measured exports are spread across a broader high-output solar window. Each step balances household use against solar and grid energy. The resulting profile reproduces this example's 5.5957 kWh/day peak imports, 4.3936 kWh/day off-peak imports, and 0.7021 kWh/day exports without per-hour stretching.
- **Every downstream run uses the same profile:** the new 480-value load profile is passed through recommendation, full seasonal/year-10 candidate scoring, the day explorer, and the Portal/report calculations. The app still retains a 24-value compatibility profile for older saved planner inputs.
- **Candidate search:** no coarse shortlist is used. The supplied 8 kW existing-solar case has **80** eligible equipment combinations under the current panel/battery-size rules, and all 80 are evaluated. A no-existing-solar case at the configured 475 W panel size evaluates **257** candidates. A zero-cost current-system candidate is included; upgrades that lose money over the 10-year model cannot be labelled “Best overall,” “Fastest break even,” or “Best return on investment.” ROI is net 10-year profit divided by upfront cost.
- **Verification:** the full test suite covers exact bill arithmetic, interval conservation, 480-point profile size, import/export matching, bounded profile changes, every-candidate seasonal and year-10 results, and no-upgrade selection. **77 tests pass; production build passes.**

**Limits that remain visible rather than guessed:** billed bracket totals do not reveal actual three-minute household timing, so within-bracket samples are an explicitly modelled allocation, not meter readings. The solar curve is a Brisbane seasonal estimate. Existing batteries are outside the calculator's scope; it assumes none are installed. Where exports cannot fit the modeled solar/export capacity, the calibration reports the mismatch. Pricing uses the existing configured project defaults; the search does not invent new product prices or unlisted equipment sizes.

---

## 1. Source and version

| Item | Value |
|---|---|
| Workspace / app | "Calculator" workspace (`eca4b599b2854179`), app `home-energy-day` (Zite app id `hqmfh7ywn6`) |
| Base commit | `3a81c2e6e310967460ca29616acc086c7c19a8b5` on `main`, 2026-11-14 23:03 UTC, "Fix time display jumping during playback" |
| Patch 1 changes | `src/server/sim.ts` modified (+4 / −2); `tests/totalsUpTo.test.ts` new; `AUDIT.md` new |
| Not examined | The "Energy Assess" app in the other workspace; the version that produced any sample report |
| Not checked | Whether the published (live) snapshot matches `3a81c2e` |

## 2. Approved scope

Approved: audit (read only); Patch 1 only (the fixed-charge scaling defect in `totalsUpTo`), with a regression test first, before/after comparisons, a production build, smoke tests of the report, Explorer and CRM-payload paths, this record, and a scoped commit if all checks pass.
Not approved and not done: deploying, repairing `totalsSeries`, changing the tie-break rule, any seasonal/average-day change (Patch 2), candidate eligibility, best-overall policy or thresholds, prices, tariffs, efficiency, degradation, equipment limits, report wording, UI, portal data contracts, dependencies, customer records.

## 3. Source-path map (`apps/home-energy-day/src`)

- **Inputs:** BillForm / BillUpload → `api/calibrateBill` → `server/calibrate.ts` (fits 24 hourly load multipliers to the bill's bracket kWh and exports).
- **Engine:** `server/sim.ts` (`runDay`, `simulate`, `totalsUpTo`, `totalsSeries`; 480 three-minute steps, or 48 when `coarse`) and `lib/sunShape.ts` (Brisbane seasonal curves). `lib/sim.ts` is types and constants only.
- **Candidates, finance, ranking:** `api/recommend.ts` → `optimise()` in `server/optimise.ts` → `annual()` → `project()` → `winner()` → picks and goals.
- **Customer exploration:** Explorer → `api/calculateDay` → `server/replay.ts` (one average day). Compare report: `api/compareSystems` → `evaluate()`.
- **Report:** `buildReport` in `server/report.ts` via `evaluate()`.
- **Portal handover and CRM:** `stagePortal`, `completeStagedPortal`, `createLead` → `server/leadPayload.ts` → `server/crm.ts` → `server/lead.ts` posts to the separate "Watts Better CRM" app (`/api/ingestLead`, `/api/savePlannerReplay`). Portal then calls `api/portalFigures` and `api/portalReport`.
- **Not source:** `.edit/*` (leftover one-off patch scripts from earlier AI sessions), `.zite/`, `zite.lock`. `OVERVIEW.md` is stale: it describes a bi-directional choice that has no UI in this export (`recommend.ts` hard-codes `gridCharge=false`) and a `renderReport` endpoint that is not present.

## 4. Findings

Legend: **MEASURED** = produced by running code. **READ** = confirmed by reading the code, not executed. **UNCONFIRMED** = hypothesis or missing information.

| # | Finding | Status |
|---|---|---|
| F1 | Fixed daily charges were scaled by 48/480 in the optimiser's 30-minute quick pass (`totalsUpTo`). Fixed by Patch 1 (section 5). | MEASURED + fixed |
| F2 | The recommendation stage evaluates on one average day; reports, compare and CRM use four seasons. `annual`, `baselines`, `project` default to seasonal; `optimise()` forces average-day (`optimise.ts` lines ~174, 195–196, 206). Average-day callers: `recommend.ts`, `planUplift.ts`, `portalFigures.ts` (the picks), `portalReport.ts` (the picks). Seasonal callers: `evaluate()` → `compareSystems.ts`, `crm.ts`, `portalReport.ts`, `report.ts`, `timerValue`; plus `portalFigures.ts` calls `baselines`, `annual`, `project` directly. Effect: the same system shows different savings, payback and 10-year figures on the card, compare report, PDF and Portal; `portalFigures` returns `billYear` on the average-day basis but row savings on the seasonal basis; `portalReport` labels picks on average-day figures but shows seasonal figures. The size of the gap has not been measured. | READ |
| F3 | UI copy says "across four seasons" (`Recommend.tsx` ~172) while the recommendation run is average-day. In average-day mode `fillSeasons` can only be 0 or 4, yet text reads "X of 4 seasons". | READ |
| F4 | The report's seasons table uses `typical.noSolarCost` as "Bill today", which ignores existing panels, while the yearly "Today" figure includes them (`report.ts` ~155–157). Seasons table also warms up with 4 passes (`simulate`) against `annual`'s 20. | READ (impact unmeasured) |
| F5 | "Self-powered" is defined differently: `annual()` excludes grid-charged battery energy; the report seasons and LiveStats include it. Differs only on grid-charging plans. | READ |
| F6 | Load input is 24 hourly multipliers fitted to bill totals, with no interval-data intake; the same load is used in all four seasons although it is fitted using the bill season's solar. Solar is a parametric seasonal Brisbane curve scaled to 4.2 kWh/kW/day, not a weather series. The engine steps at 3 minutes but its inputs are hourly knots. | READ |
| F7 | `compareSystems` and the lead/stage endpoints accept `prices`, `home`, `rec` from the browser unvalidated (`z.custom`). | READ |
| F8 | `clKwAt(t, hour)` is called without a step length inside `totalsUpTo` and `totalsSeries` (the `noSolarCost` term), so it uses the 3-minute default even for 30-minute steps. Affects `noSolarCost` only, and only for timer windows not aligned to step edges. | READ (impact unverified) |
| F9 | The "Greatest bill reduction" goal has near-exact ties. In the 8 comparison households the year-1 saving of the old and new winner differed by at most 4.55e-13, yet the systems differ (up to 32 kWh of battery and about $6,000 of upfront cost). Which tied system wins is arbitrary and moved when Patch 1 shifted rounding noise. Pre-existing, exposed rather than caused by Patch 1. A tie rule is a business decision and is **not** changed here. The synthetic test lead shows the same tie directly: 14.725 kW of solar with a 16 kWh or a 32 kWh battery both give a year-1 saving of $3,001, at upfront $25,000 and $31,080. | MEASURED |
| F10 | On the average-day basis many large systems report 100% self-powered (see comparison output and the CRM solution samples). Possibly a symptom of the single-day model. | UNCONFIRMED |
| F11 | Battery undersizing is **not** an established fault. Mechanisms that could produce it are policy questions (see below), to be raised separately. | UNCONFIRMED |

**Superseded (7 Dec 2026).** The candidate eligibility, "Best overall" and labels paragraphs below describe the code at the time of this audit. They no longer apply: the exporting filter, the quick pass, the 2% and 30% step-up rules and the "assigned to an earlier goal" logic have all been removed. See "The four recommendation categories" in `OVERVIEW.md`.

**Candidate eligibility (as coded; not changed):** battery sizes from a fixed list (9.6–48 kWh); solar in whole panels from 3.8 kW (solar-only starts 4 panels higher); total array capped at 13.3 kW without a battery and 15 kW with one; the "do nothing" candidate is skipped; solar-only is dropped when the existing array exports more than 0.5 kWh on an average day; the payback pool admits only systems with positive savings; only the top 12 per goal by the quick pass reach the 3-minute pass; payback is capped at 99 years.

**Best overall (as coded; not changed):** starts at the ROI winner and steps up the battery only if that winner already has a new battery, while 10-year return stays within 2% and added throughput is at least 30% of added capacity, stopping at the first failure. A separate overnight rule applies only when solar is at maximum and grid charging is off. Policy questions for the owner: whether the 30% throughput test and the solar-at-maximum gate express the intended rule.

**Labels:** server `raw[]` in `optimise.ts` (sentence case, joined with " · "); client re-maps in `Recommend.tsx` and `SolutionAlternatives.tsx` (Title Case); `OptimisePanel` adds "Greatest bill reduction"; `portalFigures` adds two labels of its own.
**Report baselines:** `baselines()` in `optimise.ts` (existing system, no new equipment, controlled load on its own tariff).

## 5. Patch 1: fixed-charge scaling in `totalsUpTo`

**Root cause.** `totalsUpTo` computed `supplyCost` and the controlled-load day cost as `charge * (n / STEPS)`, where `STEPS` is the module constant 480. In the optimiser's quick pass the array has 48 steps, so `n` tops out at 48 and both charges came out at 10% of the right value. The baseline is computed at full resolution, so every quick-pass candidate received a phantom saving of about 0.9 × daily fixed charges × 365. Affected function: `totalsUpTo` (`server/sim.ts`). Affected call path: `optimise.ts` → `annual()` (`coarse: true`).

**Contract verified before editing.** All production callers pass a complete modelled day with `idx` as its last index: `optimise.ts:58` (`steps.length - 1`), `calibrate.ts:127`, `replay.ts:13,32`, `report.ts:149,154,156` (`STEPS - 1` on full 480-step days). No caller passes a sliced array. `idx` is inclusive (`n = min(idx + 1, steps.length)`).

**Change** (`apps/home-energy-day/src/server/sim.ts`, inside `totalsUpTo` only):

```diff
   r.importCost += r.gridChargeCost;
-  r.supplyCost = (t.supply / 100) * (n / STEPS);
+  // daily fixed charges accrue with the elapsed fraction of the modelled day, whatever its resolution (480 steps, or 48 in the quick pass)
+  const elapsedDayFraction = steps.length > 0 ? n / steps.length : 0;
+  r.supplyCost = (t.supply / 100) * elapsedDayFraction;
   r.noSolarCost += r.supplyCost;
-  const clToday = clTariffDay(t) * (n / STEPS);
+  const clToday = clTariffDay(t) * elapsedDayFraction;
```

Empty-array behaviour is preserved (every numeric field stays 0, no NaN). `idx` handling is unchanged; negative or invalid `idx` is neither defined nor tested.

**Tests** (`tests/totalsUpTo.test.ts`, Bun's built-in runner, no dependency added). Command: `cd apps/home-energy-day && bun test tests/totalsUpTo.test.ts`

| Run | Result |
|---|---|
| Unpatched, first version (55 tests) | 32 pass, 23 fail |
| Unpatched, with empty-array tests added (61 tests) | 38 pass, 23 fail; the six empty-array tests pass (they pin existing behaviour) |
| Patched (61 tests) | 61 pass, 0 fail |

All 23 pre-patch failures were in the 48-step / 30-minute family, and every one matches the fixed-charge scaling. Measured examples (expected, derived by hand from tariff inputs, vs received on unpatched code):

| Test | Expected | Received |
|---|---|---|
| Supply, 48 steps, idx 47 (full day), 110 c/day | 1.10 | 0.11 |
| Supply, 48 steps, idx 23 (24 of 48 steps; half the day) | 0.55 | 0.055 |
| Supply, 48 steps, idx 0 (1 of 48 steps) | 0.0229167 | 0.00229167 |
| Controlled load, 48 steps, full day (8 kWh × 20 c + 90 c) | 2.50 | 0.25 |
| 1 kW from grid all day at 30 c + supply | 8.30 | 7.31 (7.20 energy + 0.11 supply) |
| Annual supply charge, 30-minute pass (365 × 1.10) | 401.50 | 40.15 |
| Annual controlled-load charge, 30-minute pass (365 × 2.50) | 912.50 | 91.25 |

The passing 480-step tests support only the cases they cover; they are not proof that the whole model is correct. Some tests stop at their first failing assertion, so later assertions in those tests were not observed pre-patch; related cases are covered by other tests.

**Typecheck and build**

| Check | Pre-patch | Post-patch |
|---|---|---|
| Project typecheck `tsc --noEmit -p tsconfig.app.json` | exit 0, 0 errors | exit 0, 0 errors |
| Test-file typecheck (explicit flags; `tests/` is outside `tsconfig.app.json`'s `include`, so the project never typechecks or bundles it) | not run (file did not exist) | exit 0 |
| Production build `npm run build` (`tsc -b && vite build`) | not run | exit 0; 3,162 modules; `dist/` produced; only generic warnings (outdated browser data; chunks over 500 kB) that do not mention the changed files. No baseline build was run for comparison. |

**Fixed-system comparison** (8 illustrative households × 3 fixed systems; `evaluate()` seasonal, `annual()` average-day and seasonal, full-day `totalsUpTo` totals, and both baselines; all full-resolution paths): **0 differing values out of ~2,304 numbers compared** (exact equality).

**Recommendation comparison** (same 8 households; 40 category winners): 4 of 5 categories (independence, payback, ROI, overall) unchanged in all 8 households, with identical figures. **7 of 40 winners changed, all in "Greatest bill reduction"**, and the old and new systems have the same year-1 saving (see F9). Same PV size in each case; battery and upfront differ:

| Household | Old battery, upfront, payback, 10-yr net | New battery, upfront, payback, 10-yr net | Saving/yr (both) |
|---|---|---|---|
| typical-tou | 16 kWh, $25,000, 6.0 yr, $19,828 | 32 kWh, $31,080, 7.1 yr, $16,188 | $3,818 |
| heavy-overnight-tou | 32 kWh, $31,080, 4.6 yr, $42,143 | 48 kWh, $37,140, 5.2 yr, $42,860 | $6,419 |
| heavy-tou-3phase | 48 kWh, $37,140, 5.2 yr, $43,353 | 40 kWh, $34,120, 4.8 yr, $44,261 | $6,496 |
| existing-solar-tou | 32 kWh, $18,920, 7.3 yr, $8,854 | 40 kWh, $21,960, 8.3 yr, $5,814 | $2,171 |
| controlled-load-flat | 16 kWh, $25,000, 7.3 yr, $10,573 | 32 kWh, $31,080, 8.5 yr, $6,934 | $3,086 |
| controlled-timer-tou | 32 kWh, $31,080, 5.9 yr, $26,440 | 16 kWh, $25,000, 4.9 yr, $30,172 | $4,725 |
| heavy-gridcharge | 40 kWh, $34,120, 5.0 yr, $41,099 | 32 kWh, $31,080, 4.7 yr, $39,415 | $6,206 |

Four changed to a larger battery and three to a smaller one, so there is no directional bias. These seven are effectively tied systems (identical year-1 saving to within 4.55e-13) and the choice among them was already arbitrary before the patch; the tie rule is a business decision and was deliberately left unchanged. The households are illustrative, not customer data and not business pricing.

**Smoke test of the report, Explorer and CRM-payload paths.** Test environment: a throwaway harness in `/tmp` (source in Appendix B; not part of the repo) that writes to no database or CRM. It ran the unpatched `3a81c2e` source (extracted read-only with `git archive`) and the patched tree on the same inputs and compared every output.

- **Test households:** three SYNTHETIC "Claude test lead" variants, built on the app's own `DEFAULT_BILL` (91-day time-of-use bill) and processed exactly as `App.tsx` does it (`solidBill` → `calibrate` → `home` → `settingsFor`): plain; with 6.6 kW existing solar and 480 kWh exported; with a controlled load. All three pass `billErrors`.
- **Systems:** 23 (the recommender's picks on both versions, which were identical for these leads, plus a sweep of 14.725 kW solar with 9.6 / 16 / 32 / 48 kWh batteries so that systems the patch flips between are exercised directly). Each was run with the current system unchanged and with a tweaked battery (+3.2 kWh) where the path takes one.
- **Result:** 276 path outputs per version, 0 errors. With only the `preparedAt` timestamp (stamped at call time) masked, all 276 are identical between versions:

| Path | Runs | Identical | Different | Errors |
|---|---|---|---|---|
| `buildReport` | 46 | 46 | 0 | 0 |
| `buildExplorerDay` (includes `totalsSeries`) | 23 | 23 | 0 | 0 |
| `buildPlannerReplay` | 23 | 23 | 0 | 0 |
| `buildLeadEnergy` | 46 | 46 | 0 | 0 |
| `buildLeadSolution` | 46 | 46 | 0 | 0 |
| `buildLeadNotes` | 46 | 46 | 0 | 0 |
| `buildLeadPayload` (report + replay + notes + solution) | 46 | 46 | 0 | 0 |

- **Selected-system pass-through:** the CRM solution carries the selected system's figures unchanged (for example 14.725 kW + 16 kWh: upfront $25,000, saving $3,001, payback 7.3 yr, 10-yr $11,500; with 32 kWh: upfront $31,080, saving $3,001, payback 8.7 yr, 10-yr $5,839).
- **Not covered:** the Portal endpoints (`portalFigures`, `portalReport`, `stagePortal`, `completeStagedPortal`; they need the database), the live HTTP endpoints, UI rendering, and the real CRM lead (below). The Explorer and report paths were exercised with 480-step days only. Because the leads were synthetic and the picks did not change, the "changed winner" case was tested by sweep rather than by an actual changed pick on these leads.

**Real test lead.** A "Claude test lead" was said to be in a CRM stage called "Follow up 1". It is not in this workspace's database ("Chat Requests" is empty; the 11 "Staged Portals" rows were not opened and none is test-labelled) nor in the Website Live workspace, and the Watts Better CRM app is not visible to this connection. Synthetic households were used instead. Running the same smoke test on the real lead's inputs remains open.

**Commands actually executed** (all in the sandbox; none against production data):
- `bun test tests/totalsUpTo.test.ts` (unpatched twice, patched once)
- `tsc --noEmit -p tsconfig.app.json` (pre- and post-patch); `tsc --noEmit …` on the test file with explicit flags
- `npm run build`
- `bun /tmp/cmp/compare.ts before | after | diff` (Appendix A)
- `bun /tmp/cmp/smoke.ts picks | union | run | diff` (Appendix B)
- `git archive 3a81c2e … | tar -x -C /tmp/base`, `git status`, `git diff`
- Read-only SQL: table names and counts only, plus a search for "claude" in names and emails

## 6. Separate follow-up: `totalsSeries` (NOT repaired)

- **Matching pattern.** Inside `totalsSeries` (`server/sim.ts`, from line ~350) each snapshot computes `r.supplyCost = (t.supply / 100) * (n / STEPS)` and `clTariffDay(t) * (n / STEPS)` with `n = i + 1` and `STEPS = 480`, while the function already derives `dt = 24 / steps.length`. For any array not exactly 480 steps long the fixed charges are scaled wrongly (a 48-step array reaches only 10% by the last snapshot). Status: READ; not executed.
- **Actual caller.** `server/replay.ts:10`: `totalsSeries(rotated, settings.tariff)`. That builder feeds the Explorer day through `api/calculateDay` (and replays on the CRM side; the CRM caller was not re-verified in this pass).
- **Browser-supplied coarse mode.** `api/calculateDay.ts` line 22 accepts `coarse: z.boolean().optional()`. No component in this export sends it (searching `src` for "coarse" finds only type definitions, `sim.ts` and `optimise.ts`), so it is reachable only by a direct API caller.
- **Impact under that condition (from reading).** The live running-cost series would understate the supply and controlled-load charges by 90%. In addition `replay.ts` computes `startIndex = Math.round(7 / DT)` from the module `DT` (= 140), so on a 48-step day the 7am rotation would be a no-op. Other 480-step assumptions in the playback path were not audited.
- **Proposed regression test.** Using the same fixtures as `totalsUpTo.test.ts`: for 48- and 480-step days, the snapshot at index `k` has `supplyCost = 1.10 × (k + 1) / steps.length` and `clCost = 2.50 × (k + 1) / steps.length` (timer off, 0 when on); the final snapshot is a full day's charge; an empty array yields no NaN. Also a test that `totalsSeries(day, t)[k]` equals `totalsUpTo(day, k, t)` for the fixed-charge fields.
- **Proposed repair (separate approval).** Use `n / steps.length` with the same empty-array guard. Separately decide whether `calculateDay` should reject `coarse` and whether `replay.ts` should be made resolution-independent.
- **Blocks release?** Not for Patch 1: the app's own front end does not send `coarse`, so this is a latent defect reachable only by direct API calls. I would classify it low severity. The release decision is yours, and nothing here was executed to confirm the user-visible effect.

## 7. Open decisions for the owner

1. Tie rule for "Greatest bill reduction" (for example, cheapest system, or smallest battery, among exact ties).
2. Approval to repair `totalsSeries` and to decide on `coarse` in `calculateDay`.
3. Battery-sizing policy questions: the 30% throughput step-up test, and the solar-at-maximum gate on the overnight rule.
4. Patch 2 basis (below).
5. Access to the real "Claude test lead" (or its household inputs) to repeat the smoke test.
6. Deployment of Patch 1 (not done).

## 8. Proposed next task: Patch 2 (NOT approved, not started)

Intended final basis: the seasonal model, applied consistently to baseline and proposed systems.

1. Build an all-eligible-candidate seasonal reference evaluation first; do not assume the average-day top-12 shortlist finds the seasonal winners.
2. Measure its runtime. For reference, current `optimise()` took about 22–110 ms per household on the comparison fixtures and test leads; the number of eligible candidates has not been counted.
3. Compare the current shortlist against the reference winners per goal and report any disagreement.
4. Only then propose a faster alternative, judged against the reference.

## 9. Rollback

Rollback is scoped to Patch 1 only; it does not delete the `tests/` directory.

**If Patch 1 has been committed (the normal case):** `git revert <Patch 1 commit sha>` reverses exactly this patch: the `sim.ts` change, the new test file and this record, and nothing else.

**Partial options (only if wanted):**
- Production code only: `git checkout 3a81c2e6e310967460ca29616acc086c7c19a8b5 -- apps/home-energy-day/src/server/sim.ts`. The 23 fixed-charge regression tests will then fail again, which is their purpose; remove or skip them as well if you want a clean suite.
- This patch's test file only: `git rm apps/home-energy-day/tests/totalsUpTo.test.ts` (it removes that single file, not the `tests/` directory).

**If not committed:** `git checkout -- apps/home-energy-day/src/server/sim.ts`, then `rm apps/home-energy-day/tests/totalsUpTo.test.ts apps/home-energy-day/AUDIT.md`.

---

## Appendix A: comparison harness (`/tmp/cmp/compare.ts`, outside the repo)

Run from `apps/home-energy-day`: `bun /tmp/cmp/compare.ts before` (unpatched), `after` (patched), then `diff`. It calls the real production functions on illustrative households only.

```ts
// Before/after harness for the totalsUpTo fixed-charge repair. Lives in /tmp (outside the repo). Calls REAL production functions.
//   bun /tmp/cmp/compare.ts before   |   bun /tmp/cmp/compare.ts after   |   bun /tmp/cmp/compare.ts diff
import { optimise, annual, baselines, evaluate, DEFAULT_PRICES } from '/workspace/apps/home-energy-day/src/server/optimise';
import { DEFAULT_HOURS, simulate, totalsUpTo } from '/workspace/apps/home-energy-day/src/server/sim';
import { writeFileSync, readFileSync } from 'fs';

const ones = Array(24).fill(1);
const heavy = Array.from({ length: 24 }, (_, h) => (h >= 18 || h < 7 ? 2.2 : 1.3));
const CL = (timer: boolean) => ({ kWhPerDay: 8, rate: 20, supply: 90, timer });
const tou = (o: any = {}): any => ({ mode: 'tou', flat: 0, peak: 55, shoulder: 32, offpeak: 24, hours: DEFAULT_HOURS, feedIn: 5, supply: 110, ...o });
const flatT = (o: any = {}): any => ({ mode: 'flat', flat: 32, peak: 32, shoulder: 32, offpeak: 32, hours: DEFAULT_HOURS, feedIn: 5, supply: 110, ...o });
const H = (existingPv: number, loadScale: number[], tariff: any) => ({ existingPv, existingBatt: 0, loadScale, tariff });

// ILLUSTRATIVE households and tariffs only: not customer data and not business pricing.
const FIXTURES: Record<string, { home: any; gridCharge: boolean; threePhase: boolean }> = {
  'typical-flat':         { home: H(0, ones, flatT()), gridCharge: false, threePhase: false },
  'typical-tou':          { home: H(0, ones, tou()), gridCharge: false, threePhase: false },
  'heavy-overnight-tou':  { home: H(0, heavy, tou()), gridCharge: false, threePhase: false },
  'heavy-tou-3phase':     { home: H(0, heavy, tou()), gridCharge: false, threePhase: true },
  'existing-solar-tou':   { home: H(6.65, ones, tou()), gridCharge: false, threePhase: false },
  'controlled-load-flat': { home: H(0, ones, flatT({ controlled: CL(false) })), gridCharge: false, threePhase: false },
  'controlled-timer-tou': { home: H(0, ones, tou({ controlled: CL(true) })), gridCharge: false, threePhase: false },
  'heavy-gridcharge':     { home: H(0, heavy, tou({ gridChargeRate: 0 })), gridCharge: true, threePhase: false },
};
const SYSTEMS = [
  { newPv: 6.65, cap: 0, inverter: 5 },
  { newPv: 6.65, cap: 12.8, inverter: 10 },
  { newPv: 9.5, cap: 25.6, inverter: 10 },
];
const r1 = (v: number) => Math.round(v * 10) / 10;

function collect() {
  const out: any = { fixed: {}, rec: {} };
  for (const [name, fx] of Object.entries(FIXTURES)) {
    const h = fx.home;
    // A. fixed systems, full resolution only (nothing here touches the 30-minute pass)
    out.fixed[name] = SYSTEMS.map((sys) => {
      const cfg = { ...sys, gridCharge: fx.gridCharge, exportLimit: fx.threePhase ? 15 : 5, threePhase: fx.threePhase };
      const s: any = { existingPv: h.existingPv, newPv: sys.newPv, cap: sys.cap, gridCharge: fx.gridCharge, inverter: sys.inverter, loadScale: h.loadScale, tariff: h.tariff, exportLimit: cfg.exportLimit, threePhase: fx.threePhase };
      const steps = simulate(s);
      return {
        sys,
        evaluateSeasonal: evaluate(h, DEFAULT_PRICES, cfg, h.tariff),
        annualAvgDay: annual(s, false),
        annualSeasonal: annual(s, true),
        dayTotals: totalsUpTo(steps, steps.length - 1, h.tariff),
        baselineAvgDay: baselines(h, DEFAULT_PRICES, h.tariff, fx.threePhase, false).y1,
        baselineSeasonal: baselines(h, DEFAULT_PRICES, h.tariff, fx.threePhase, true).y1,
      };
    });
    // B. recommendations (these use the 30-minute quick pass to shortlist)
    const t0 = Date.now();
    const rec = optimise(h, DEFAULT_PRICES, fx.gridCharge, fx.threePhase);
    out.rec[name] = { ms: Date.now() - t0, night: rec.night, baseline: rec.baseline, best: rec.best, goals: rec.goals, picks: rec.picks.map((p) => ({ key: p.key, keys: p.keys, label: p.label, o: p.o })) };
  }
  return out;
}
const cfgOf = (o: any) => `PV ${o.newPv} kW, batt ${o.cap} kWh, inv ${o.inverter} kW, gridCharge ${o.gridCharge}`;
const figs = (o: any) => `upfront $${Math.round(o.upfront)}, saves $${Math.round(o.yearlySaving)}/yr, payback ${r1(o.payback)} yr, 10-yr net $${Math.round(o.tenYear)}, self ${r1(o.selfPct)}%`;
const sameSys = (a: any, b: any) => Math.abs(a.newPv - b.newPv) < 1e-6 && Math.abs(a.cap - b.cap) < 1e-6 && a.inverter === b.inverter && a.gridCharge === b.gridCharge;

function leafDiffs(a: any, b: any, path = '', acc: string[] = []) {
  if (typeof a === 'number' && typeof b === 'number') { if (a !== b) acc.push(`${path}: ${a} -> ${b}`); }
  else if (a && b && typeof a === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) leafDiffs(a[k], b[k], `${path}.${k}`, acc); }
  else if (a !== b) acc.push(`${path}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
  return acc;
}

const mode = process.argv[2];
if (mode === 'before' || mode === 'after') {
  const out = collect();
  writeFileSync(`/tmp/cmp/${mode}.json`, JSON.stringify(out));
  console.log(`# ${mode}: recommendations (illustrative fixtures)`);
  for (const [name, r] of Object.entries<any>(out.rec)) {
    console.log(`\n[${name}]  optimise() ${r.ms} ms, night use ${r1(r.night)} kWh, baseline bill $${Math.round(r.baseline.cost)}/yr`);
    for (const g of ['savings', 'independence', 'payback', 'roi', 'overall']) console.log(`  ${g.padEnd(12)} ${cfgOf(r.goals[g])} | ${figs(r.goals[g])}`);
  }
} else if (mode === 'diff') {
  const A = JSON.parse(readFileSync('/tmp/cmp/before.json', 'utf8')), B = JSON.parse(readFileSync('/tmp/cmp/after.json', 'utf8'));
  const fixedDiffs = leafDiffs(A.fixed, B.fixed);
  const leaves = JSON.stringify(A.fixed).split(/[,:\[\]{}]/).filter((x) => x !== '' && !isNaN(Number(x))).length;
  console.log(`# A. FIXED-SYSTEM comparison (full-resolution paths): ${fixedDiffs.length} differing values out of ~${leaves} numbers compared`);
  fixedDiffs.slice(0, 20).forEach((d) => console.log('  ' + d));
  console.log('\n# B. RECOMMENDATION comparison (winner per goal; old -> new)');
  let changed = 0, total = 0;
  for (const name of Object.keys(A.rec)) {
    const a = A.rec[name], b = B.rec[name];
    console.log(`\n[${name}]  baseline bill $${Math.round(a.baseline.cost)} -> $${Math.round(b.baseline.cost)}`);
    for (const g of ['savings', 'independence', 'payback', 'roi', 'overall']) {
      total++;
      const same = sameSys(a.goals[g], b.goals[g]);
      if (!same) changed++;
      console.log(`  ${g.padEnd(12)} ${same ? 'unchanged' : 'CHANGED  '} ${same ? cfgOf(b.goals[g]) : ''}`);
      if (!same) { console.log(`      old: ${cfgOf(a.goals[g])} | ${figs(a.goals[g])}`); console.log(`      new: ${cfgOf(b.goals[g])} | ${figs(b.goals[g])}`); }
      else { const d = leafDiffs(a.goals[g], b.goals[g]); if (d.length) console.log(`      (same system, ${d.length} figure(s) differ: ${d.slice(0, 3).join('; ')})`); }
    }
  }
  console.log(`\n${changed} of ${total} goal winners changed`);
}
```

## Appendix B: smoke-test harness (`/tmp/cmp/smoke.ts`, outside the repo)

Setup: extract the unpatched source with `git archive 3a81c2e6e310967460ca29616acc086c7c19a8b5 -- apps/home-energy-day/src | tar -x -C /tmp/base` and `ln -s /workspace/node_modules /tmp/base/node_modules`. Then, from `/tmp/cmp`: `bun smoke.ts picks <root> picks_x.json` for each root (`/tmp/base/apps/home-energy-day/src` and `/workspace/apps/home-energy-day/src`), `bun smoke.ts union picks_base.json picks_patched.json systems.json`, add the battery sweep (14.725 kW solar with 9.6, 16, 32 and 48 kWh for each lead, inverter 10, export limit 5, single phase) to `systems.json`, `bun smoke.ts run <root> systems.json out_x.json` for each root, then compare the two output files ignoring only the `preparedAt` key.

```ts
// Smoke test of the report, Explorer and CRM-payload builders on SYNTHETIC test leads. Lives in /tmp (outside the repo). Writes nothing to any database or CRM.
//   bun smoke.ts picks <srcRoot> <out.json>          which systems the recommender picks on that version
//   bun smoke.ts union <picksA.json> <picksB.json> <out.json>
//   bun smoke.ts run   <srcRoot> <systems.json> <out.json>
//   bun smoke.ts diff  <outA.json> <outB.json>
import { readFileSync, writeFileSync } from 'fs';
const [mode, a1, a2, a3] = process.argv.slice(2);
const GOALS = ['savings', 'independence', 'payback', 'roi', 'overall'];

async function load(root: string) {
  const [bill, cal, opt, rep, rpl, crm, lp] = await Promise.all([
    import(`${root}/lib/bill`), import(`${root}/server/calibrate`), import(`${root}/server/optimise`),
    import(`${root}/server/report`), import(`${root}/server/replay`), import(`${root}/server/crm`), import(`${root}/server/leadPayload`),
  ]);
  return { ...bill, ...cal, ...opt, ...rep, ...rpl, ...crm, ...lp } as any;
}
function leadBills(M: any): Record<string, any> {
  const start = '2026-09-01';
  const base = { ...M.DEFAULT_BILL, startDate: start, endDate: M.endFrom(start, 91), hasSolar: false };
  return {
    'claude-test-lead': base,
    'claude-test-lead-solar': { ...base, hasSolar: true, existingPv: 6.6, exported: 480, tariff: { ...base.tariff, feedIn: 5 } },
    'claude-test-lead-controlled': { ...base, controlled: { kWh: 546, rate: 25, supply: 15 } },
  };
}
// exactly as App.tsx builds them
function prep(M: any, bill: any) {
  const solid = M.solidBill(bill);
  const errors = M.billErrors(solid);
  const calib = M.calibrate(solid);
  const home = { existingPv: solid.existingPv, existingBatt: solid.existingBatt, loadScale: calib.loadScale, tariff: M.tariffOf(solid, false) };
  const settingsFor = (o: any) => ({ existingPv: solid.existingPv, newPv: o.newPv, cap: o.cap, inverter: o.inverter, gridCharge: false, exportLimit: o.exportLimit, threePhase: o.threePhase, loadScale: calib.loadScale, sunHours: calib.settings.sunHours, season: calib.settings.season, tariff: home.tariff });
  return { solid, errors, calib, home, settingsFor };
}
const sysKey = (s: any) => `${s.lead}|${s.o.newPv}|${s.o.cap}|${s.o.inverter}`;
const leafDiffs = (a: any, b: any, path = '', acc: string[] = [], c = { n: 0 }): any => {
  if (typeof a === 'number' && typeof b === 'number') { c.n++; if (a !== b) acc.push(`${path}: ${a} -> ${b}`); }
  else if (a && b && typeof a === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) leafDiffs(a[k], b[k], `${path}.${k}`, acc, c); }
  else { c.n++; if (a !== b) acc.push(`${path}: ${JSON.stringify(a)?.slice(0, 60)} -> ${JSON.stringify(b)?.slice(0, 60)}`); }
  return { acc, n: c.n };
};

async function main() {
  if (mode === 'picks') {
    const M = await load(a1); const out: any = { systems: [], leads: {} };
    for (const [lead, bill] of Object.entries(leadBills(M))) {
      const P = prep(M, bill);
      out.leads[lead] = { billErrors: P.errors, stretched: P.calib.stretched, unmatched: P.calib.unmatched, kWhPerDay: Math.round((Object.values(P.calib.target) as number[]).reduce((x, y) => x + y, 0) * 10) / 10 };
      const t0 = Date.now(); const rec = M.optimise(P.home, M.DEFAULT_PRICES, false, false); out.leads[lead].ms = Date.now() - t0;
      for (const g of GOALS) { const o = rec.goals[g]; out.systems.push({ lead, goal: g, o: { newPv: o.newPv, cap: o.cap, inverter: o.inverter, exportLimit: o.exportLimit, threePhase: o.threePhase, yearlySaving: o.yearlySaving, upfront: o.upfront, payback: o.payback, tenYear: o.tenYear } }); }
    }
    writeFileSync(a2, JSON.stringify(out)); console.log('picks written', a2, JSON.stringify(out.leads));
  } else if (mode === 'union') {
    const A = JSON.parse(readFileSync(a1, 'utf8')), B = JSON.parse(readFileSync(a2, 'utf8')); const map = new Map<string, any>();
    for (const [tag, src] of [['base', A], ['patched', B]] as const) for (const s of src.systems) { const k = sysKey(s); const e = map.get(k) ?? { lead: s.lead, o: s.o, tags: [] }; e.tags.push(`${tag}:${s.goal}`); map.set(k, e); }
    const list = [...map.values()]; writeFileSync(a3, JSON.stringify(list));
    console.log(`distinct systems across both versions: ${list.length}; selected only by the patched version: ${list.filter((x) => !x.tags.some((t: string) => t.startsWith('base:'))).length}; only by the base version: ${list.filter((x) => !x.tags.some((t: string) => t.startsWith('patched:'))).length}`);
  } else if (mode === 'run') {
    const M = await load(a1); const systems = JSON.parse(readFileSync(a2, 'utf8')); const bills = leadBills(M); const out: any = {};
    for (const s of systems) {
      const P = prep(M, bills[s.lead]); const recS = P.settingsFor(s.o);
      for (const curName of ['same', 'tweaked']) {
        const curS = curName === 'same' ? recS : { ...recS, cap: recS.cap + 3.2 };
        const args = { bill: P.solid, calib: P.calib, home: P.home, prices: M.DEFAULT_PRICES, rec: recS, cur: curS, uplift: null };
        const paths: Record<string, () => any> = {
          report: () => M.buildReport(args),
          explorerDay: () => M.buildExplorerDay(recS),
          plannerReplay: () => M.buildPlannerReplay(recS),
          crmEnergy: () => M.buildLeadEnergy({ bill: P.solid, calib: P.calib, rec: recS, cur: curS }),
          crmSolution: () => M.buildLeadSolution({ bill: P.solid, home: P.home, prices: M.DEFAULT_PRICES, rec: recS, cur: curS, uplift: null }),
          crmNotes: () => M.buildLeadNotes(args),
          leadPayload: () => M.buildLeadPayload(args),
        };
        for (const [pname, fn] of Object.entries(paths)) {
          if ((pname === 'explorerDay' || pname === 'plannerReplay') && curName === 'tweaked') continue;
          let res: any; try { res = JSON.parse(JSON.stringify(await fn(), (_k, v) => (typeof v === 'number' && !Number.isFinite(v) ? `__${v}` : v))); } catch (e: any) { res = { __error: String(e?.message ?? e).slice(0, 200) }; }
          out[`${sysKey(s)}|cur:${curName}|${pname}`] = res;
        }
      }
    }
    writeFileSync(a3, JSON.stringify(out)); console.log(`ran ${Object.keys(out).length} path outputs ->`, a3);
  } else if (mode === 'diff') {
    const A = JSON.parse(readFileSync(a1, 'utf8')), B = JSON.parse(readFileSync(a2, 'utf8')); const by: Record<string, any> = {};
    for (const key of Object.keys(A)) {
      const p = key.split('|').pop()!; by[p] ??= { runs: 0, errBase: 0, errPatched: 0, identical: 0, different: 0, leaves: 0, examples: [] };
      const r = by[p]; r.runs++;
      if (A[key]?.__error) r.errBase++; if (B[key]?.__error) r.errPatched++;
      const { acc, n } = leafDiffs(A[key], B[key]); r.leaves += n;
      if (acc.length === 0) r.identical++; else { r.different++; if (r.examples.length < 3) r.examples.push(`${key}: ${acc.slice(0, 3).join(' ; ')}`); }
    }
    console.log('path            runs  errors(base/patched)  identical  different  numbers compared');
    for (const [p, r] of Object.entries<any>(by)) console.log(`${p.padEnd(15)} ${String(r.runs).padStart(4)}  ${`${r.errBase}/${r.errPatched}`.padStart(19)}  ${String(r.identical).padStart(9)}  ${String(r.different).padStart(9)}  ${r.leaves}`);
    for (const [p, r] of Object.entries<any>(by)) r.examples.forEach((e: string) => console.log(`  DIFF [${p}] ${e}`));
  }
}
main().catch((e) => { console.error('HARNESS FAILURE', e); process.exit(1); });
```
