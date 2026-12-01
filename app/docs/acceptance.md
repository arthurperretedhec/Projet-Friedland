# Acceptance criteria

## Main user journey

| Id | Feature | Given | When | Then | Status |
|---|---|---|---|---|---|
| AC1 | F1 | the data files with 100 strategies | the banker opens the home page | the table lists 100 rows and the cards show "100 strategies" and the counts per segment (target 35 / 40 / 25) | open |
| AC2 | F1 | the data files | the banker selects segment "mid" and sector "healthcare" | only mid-cap strategies whose `sectors` include `healthcare` are listed, and the count card shows their number | open |
| AC3 | F1 | the data files | the banker types a name that matches nothing (e.g. `zzzz`) | the page shows "No strategy matches these filters" and a "Clear filters" button | open |
| AC4 | F2 | a strategy with deals and portfolio rows | the banker clicks its row | the detail page shows its criteria, `other_criteria` verbatim, last fund, partner name, and the tables of its deals and portfolio companies | open |
| AC5 | F2 | an unknown id in the URL (`/strategies/does-not-exist`) | the page loads | it shows "Strategy not found" and a link back to the list; no stack trace | open |
| AC6 | F3 | any strategy | the detail page is open | each block shows a working source link and its `collected_on` date; an empty field shows "not published", never 0 | open |
| AC7 | F4 | a strategy row without `source_url` or `collected_on` | `npm run verify` runs | the data check fails and names the file, the row id and the missing field | open |
| AC9 | F5 | segment "mid" selected | the banker clicks "Export CSV" | a file `strategies-<date>.csv` downloads with exactly the rows shown, the source columns included, and accents displayed correctly in Excel | open |
| AC8 | F4 | a row with `ticket_min_eur_m` > `ticket_max_eur_m`, or a value outside the reference lists | `npm run verify` runs | the data check fails and names the row and the rule broken | open |

## Data quality rules (checked by automated tests on the real CSV files)

| Id | Rule | Status |
|---|---|---|
| DQ1 | every row has `source_url` (http/https) and `collected_on` (valid date, not in the future) | open |
| DQ2 | `strategy_id` and `deal_id` are unique; every `strategy_id` in `deals.csv` and `portfolio.csv` exists in `strategies.csv` | passed on import |
| DQ3 | when both are present: `ticket_min ≤ ticket_max`, `ev_min ≤ ev_max`; all amounts > 0 | passed on import |
| DQ4 | `segment`, `stake`, `deal_types`, `sectors`, `deal_type`, `direction` only use reference-list values | partly covered (2026-11-25): every `deal_types`, `stake`, sector code, `sector_scope` and `polarity` value of the snapshot has a translation in `reference.py` (`test_every_value_of_the_base_has_a_translation`, `test_sector_scope_and_polarity_values_are_all_known`); `segment` and `direction` not covered |
| DQ5 | `last_fund_year` between 2018 and the current year (selection rule) | open |
| DQ6 | `deal_date` within the last 3 years before `collected_on` | open |
| DQ7 | `segment` agrees with the segment rule (CALC1) when the EV range is present | open |
| DQ8 | NAF codes, when present, match the format `NN.NNL` (e.g. `62.01Z`) | open |
| DQ9 | no column holds an email address or phone number | open |

## Investor import checks

- The startup integration test loads 112 funds, 153 strategies, 8 buckets and 10 sectors and checks
  original IDs and names, bucket membership, subsectors, source-preserved exclusions and null bounds.
- Negative cases cover orphaned sector links, inconsistent membership and fund links, zero amounts and
  reversed ranges. Buyer-list tests confirm that excluded strategies cannot displace an eligible strategy
  and the first eligible result per fund survives in the supplied ranking order. Adapter regressions
  cover generalist sector preferences and explicit exclusions.
- Publication checks cover research lead separation, null bounds for withheld directory figures,
  attributed paraphrases, deal-specific sources, and Dangel's fund-level vehicle attribution.
  Verbatim quote fields are intentionally blank. Four public deal dates remain unknown, and older
  historical deals are retained with their original dates. Source-by-source permission and
  factual verification are separate from this structural check.

## Screens (how each was checked)

| Id | Screen / state | Expected | Test | Browser check | Looked at by |
|---|---|---|---|---|---|
| V1 | strategies list, 1366 px | cards on one line, table readable | – | Playwright smoke | pending |
| V2 | strategies list, 390 px | cards stack, table scrolls inside its box, no sideways page scroll | – | Playwright smoke | pending |
| V3 | strategy detail, 1366 px and 390 px | blocks stack, source links visible | – | Playwright | pending |
| V4 | screening form and ranking, 1366 px | form left, results right; Abenex Capital found at 90 (SC5) with its criteria detail and ticket 5–20 M€ | `lib/score.test.ts` | `e2e/screening.spec.ts` | assistant 2026-11-26; owner pending |
| V6 | fund side panel with banner preview, 1440 px and 390 px | the banner shows the columns of the discussion materials; Abenex: ticket €[5-20]m, Tethys (2026) first in latest investments in France; on a phone the banner scrolls sideways inside its box | `lib/selection.test.ts` | `e2e/screening.spec.ts` | assistant 2026-11-26; owner pending |
| V5 | screening form and ranking, 390 px | form then results stacked; ticket column hidden, detail still shows the ticket; no sideways page scroll | – | `e2e/screening.spec.ts` | assistant 2026-11-26; owner pending |

## Calculations (known answers)

Segment rule: midpoint = (`ev_min_eur_m` + `ev_max_eur_m`) ÷ 2; small if midpoint < 50, mid if 50 ≤ midpoint ≤ 500,
large if midpoint > 500.

| Id | Number | Inputs (example) | Hand working | Expected result | Tolerance | Status |
|---|---|---|---|---|---|---|
| CALC1 | segment | EV 20 to 150 (EUR m) | (20 + 150) ÷ 2 = 170 ÷ 2 = 85; 50 ≤ 85 ≤ 500 | mid | exact | open |
| CALC2 | segment, boundary | EV 10 to 90 | (10 + 90) ÷ 2 = 50; 50 is not < 50 | mid | exact | open |
| CALC3 | segment, only one bound published | EV min 300, max empty | no midpoint | segment taken from the fund's own published wording, with quote; if none, left empty and listed as a gap in the data README | – | open |
| CALC4 | segment, EV range missing | no EV range | no midpoint | same as CALC3 | – | open |
| CALC5 | count cards | 3 test rows: small, mid, mid | 1 small, 2 mid, 0 large; total 1 + 2 + 0 = 3 | total 3, small 1, mid 2, large 0 | exact | open |

## Scoring (F6, known answers)

**Two configurations.** Criteria v2 are the default since 2026-11-25 (section "Criteria v2" below). The v1 cases (SC1–SC7 with weights 35/35/20/10) are kept: the v1 rules still exist in the code and their tests now run with `SCORING_CONFIG_V1`; their expected values are unchanged.

### Criteria v1 (2026-11-20, `SCORING_CONFIG_V1`)

Rules, weights and thresholds: `app/docs/scoring.md` (agreed by Arthur Perret on 2026-11-20, to be
submitted to the group). Weights: sector 35, enterprise value fit 35, fund size 20, investment period
10. Synthetic operation A: `primary_lbo`, equity ticket 15, EV 60 (EUR m), `software_it`, majority,
analysis date 2026-11-20. Fund data is fictitious (`app/backend/tests/fixtures/synthetic_scoring_data.py`).

| Id | Fund (synthetic) | Hand working | Expected score | Tolerance | Test | Status |
|---|---|---|---|---|---|---|
| SC1 | Bravo: primary_lbo + build_up, ticket 5–20, EV 20–100, stake both, `generalist`, last fund 100 in 2021 | kept (5 ≤ 15 ≤ 20, both); sector generalist 35 × 0.5 = 17.5; EV 20 ≤ 60 ≤ 100 → 35; 15 / 100 = 15 % → 20 × 0.5 = 10; 2026 − 2021 = 5 years → 10 × 0.5 = 5; 17.5 + 35 + 10 + 5 | 67.5 | exact | `test_hand_case_1_bravo_for_operation_a_is_67_5` | passing |
| SC2 | Foxtrot: primary_lbo, ticket 10–15, EV 70–150, stake both, `industrials`, last fund 75 in 2019 | kept (ticket = maximum 15 is accepted); sector 0; EV 60 < 70 but 0.75 × 70 = 52.5 ≤ 60 → 35 × 0.5 = 17.5; 15 / 75 = 20 % → 20 × 0.5 = 10; 2026 − 2019 = 7 years → 0; 0 + 17.5 + 10 + 0 | 27.5 | exact | `test_hand_case_2_foxtrot_for_operation_a_is_27_5` | passing |
| SC3 | Alpha with EV range 80.4–200 (other fields as Alpha: primary_lbo, ticket 5–20, majority, `software_it`, last fund 200 in 2023); operation A with EV 60.3 | kept; sector 35; EV 60.3 < 80.4 but 0.75 × 80.4 = 60.3 exactly (bound included) → 35 × 0.5 = 17.5; 15 / 200 = 7.5 % → 20; 2026 − 2023 = 3 years → 10; 35 + 17.5 + 20 + 10. Decimal boundary: without the tolerance the computer gives 60.300000000000004 and the fund would get 0 | 82.5 | exact | `test_full_score_with_a_decimal_near_boundary` | passing |
| SC4 | Bravo (SC1) with a modified configuration: sector weight 33 with generalist ratio 0.25, EV weight 37 (fund size 20, period 10) | sector 33 × 0.25 = 8.25; EV 37 × 1 = 37; fund size 20 × 0.5 = 10; period 10 × 0.5 = 5; total 8.25 + 37 + 10 + 5 = 60.25, rounded to 0.1 half up | 60.3 (not 60.2) | exact | `test_total_is_rounded_half_up` | passing |

Real funds (`app/backend/data/strategies.csv`, snapshot of 2026-11-24, checked 2026-11-25), current criteria (35/35/20/10). Operation LBO small: `primary_lbo`, ticket 15, EV 40 (EUR m), `industrials`, majority, 2026-11-25. Operation build-up mid: `build_up`, ticket 40, EV 150, `business_services`, majority, 2026-11-25.

| Id | Real strategy (CSV values) | Hand working | Expected score | Tolerance | Test | Status |
|---|---|---|---|---|---|---|
| SC5 | `str-abenex-industries-90`, LBO small: deal_types `buyout;growth`, stake `majority;controlling_minority`, sector `INDUSTRIALS` (themes), ticket 5–20, EV min empty, EV max 60; source abenex.com (first closing) | kept: buyout covers primary LBO, 5 ≤ 15 ≤ 20, stake both; sector 35; EV 40 ≤ 60 (one bound) 35; fund size missing 20 × 0.5 = 10; fund year missing 10 × 0.5 = 5; 35 + 35 + 10 + 5 | 85 | exact | `test_real_fund_1_abenex_industries_for_lbo_small_is_85` | passing |
| SC6 | `str-argos-midmarket`, build-up mid: deal_types `buyout;build_up`, stake `majority`, sectors `BUSINESS_SERVICES;INDUSTRIALS` (generalist plus preferences), ticket 30–100, EV 50–250; source argos.fund | kept: build_up covered, 22.5 ≤ 40 ≤ 125 with tolerance, majority; sector 35; 50 ≤ 150 ≤ 250 35; 10; 5; 35 + 35 + 10 + 5 | 85 | exact | `test_real_fund_2_argos_midmarket_for_buildup_mid_is_85` | passing |
| SC7 | `str-antin-flagship`, LBO small: deal_types `infrastructure_equity` (non-PE), ticket min 400, stake empty | excluded: no PE deal type (E1) and 15 < 400 (E2); score 0 | excluded, 0 | exact | `test_real_fund_3_antin_flagship_is_excluded_from_lbo_small` | passing |

### Criteria v2 (default since 2026-11-25, `SCORING_CONFIG`)

Weights: sector 40, fund type 25, lead capacity 15, geography 10, transaction speciality 10; EV, fund size and
fund age disabled. Eliminatory criteria unchanged. Tie-break: fewer missing data, then source quality
(`classification_basis`: SOURCE_DESCRIPTION > INTERPRETED_DESCRIPTION > BROAD_MAPPING > HISTORICAL_DIRECTORY_LABEL),
then `strategy_id`. Confidence: missing data over the 9 active criteria (eliminatory included): 0–1 high, 2–3 medium, 4+ low. Synthetic operation A and funds as above, with the v2 columns added to the fixtures on
2026-11-25 (`app/backend/tests/fixtures/synthetic_scoring_data.py`). Real operations as in SC5–SC7.

| Id | Case | v1 value | Hand working (v2) | v2 value | Test | Status |
|---|---|---|---|---|---|---|
| SC1 | Bravo, operation A: generalist; GROWTH_EQUITY with BUYOUT secondary; CONTROL_NOT_VERIFIED; Europe; `thematic_sector_focus` | 67.5 | sector 40 × 0.5 = 20; fund type BUYOUT secondary 25 × 0.5 = 12.5; lead 15 × 0.5 = 7.5; Europe 10 × 0.5 = 5; no `transmission` 0; 20 + 12.5 + 7.5 + 5 + 0 | 45 | `test_sc1_v2_bravo_is_45` | passing |
| SC2 | Foxtrot, operation A: `industrials`; SPECIAL_SITUATIONS; CONTROL_NOT_VERIFIED; Nouvelle_Aquitaine; `carve_out` | 27.5 | 0 + 0 + 7.5 + French region 5 + 0 | 12.5 | `test_sc2_v2_foxtrot_is_12_5` | passing |
| SC3 | Alpha with EV 80.4–200, operation A with EV 60.3 | 82.5 | EV no longer scored; 40 + 25 + 15 + France 10 + `transmission` 10 | 100 | `test_sc3_v2_decimal_ev_no_longer_counts_and_alpha_is_100` | passing |
| SC4 | Half-up rounding with a modified v1 configuration | 60.3 | rounding mechanism, unchanged in v2 (same `_round`); kept as a v1 configuration test | – | `test_total_is_rounded_half_up` (v1) | passing |
| SC5 | `str-abenex-industries-90`, LBO small (strategies.csv line 2): BUYOUT; CONTROL_POSSIBLE; France;Italy;Benelux; `thematic_sector_focus` | 85 | `industrials` 40 + BUYOUT 25 + CONTROL_POSSIBLE 15 + France 10 + no `transmission` 0; confidence 9/9 (0 missing) high | 90 | `test_sc5_v2_abenex_industries_for_lbo_small_is_90` | passing |
| SC6 | `str-argos-midmarket`, build-up mid (line 46): BUYOUT; CONTROL_POSSIBLE; France;...;Europe; `buy_and_build`; ticket 30–100 | 85 | 40 + 25 + 15 + 10 + `buy_and_build` 10; confidence 9/9 high with the direct ticket | 100 | `test_sc6_v2_argos_midmarket_for_buildup_mid_is_100` | passing |
| SC7 | `str-antin-flagship`, LBO small | excluded | unchanged: E1 (non-PE) and E2 (15 < 400; since 2026-11-29: 15 < 0.75 × 400 = 300) | excluded | `test_sc7_v2_antin_flagship_still_excluded` | passing |
| SC8 | `str-aldebaran-transform`, LBO small: `family_succession` now covers primary LBO; SPECIAL_SITUATIONS with BUYOUT secondary; CONTROL_POSSIBLE; France; no `transmission` | excluded (E1) before 2026-11-25; 67.5 under `SCORING_CONFIG_V1` since then, because the `family_succession` translation is shared by both configurations (sector 35 + EV both bounds missing 17.5 + 10 + 5) | 40 + 12.5 + 15 + 10 + 0 | 77.5 | `test_aldebaran_now_eligible_thanks_to_family_succession` | passing |

### Tickets from the workbook (2026-11-29)

Rule (scoring.md, "Tickets (E2, E3)"): `strategies.csv`, else the workbook ticket with the same (or
approximate) label, else the company's general ticket, else missing; tolerance 0.75 × min to 1.25 × max.
Values with the workbook. "Full base" = the 153 strategies (`score_operation_on_base` with
`tickets`, same ticket path as the route); "screen" = the route `POST /api/score`, which also leaves
out the 8 strategies of `screening_exclusions.csv` (145 strategies). The tolerance also applies when
the workbook is not given; in the v2 table above, SC5 and SC8 are verified on the base only (their
tickets come from `strategies.csv`, so the workbook does not change them; see SC5 and SC8 below).

| Id | Case | Before (2026-11-25) | Hand working (2026-11-29) | After | Test | Status |
|---|---|---|---|---|---|---|
| SC5 | Abenex Industries 9.0, LBO small | 90, confidence 9/9 high | ticket from the base 5–20 → 3.75–25 ∋ 15; points unchanged | 90, 9/9 high; E2/E3 explanations now show "published minimum €5m × 0.75" and "source: Friedland base" | `test_sc5_abenex_score_and_confidence_with_the_workbook`, `test_source_is_shown_for_each_case` | passing |
| SC6 | Argos Mid-Market, build-up mid | 100, confidence 7/9 medium (2 tickets missing) | `strategies.csv` direct Argos Mid-Market ticket 30–100 → 22.5–125 ∋ 40 → E2 and E3 pass | **100, confidence 9/9 high** | `test_sc6_argos_now_has_a_ticket_and_high_confidence`, `test_sc6_v2_argos_midmarket_for_buildup_mid_is_100` | passing |
| SC7 | Antin Flagship, LBO small | excluded (E1, E2: "below the fund minimum (€400m)") | base minimum 400 → 0.75 × 400 = 300 > 15 | still excluded; E2 reason now "below published minimum €400m × 0.75 = €300m (tolerance); source: Friedland base" | `test_exclusion_below_the_published_minimum_is_rewritten` | passing |
| SC8 | Aldebaran Transform, LBO small | 77.5 | base 10–50 → 7.5–62.5 ∋ 15 | 77.5 (unchanged) | `test_sc8_aldebaran_unchanged_with_the_workbook` | passing |
| SC9 | Common test case, F&B primary LBO, majority: VE 60 / ticket 25 vs VE 200 / ticket 80 | Tier 1 (≥ 80) at 25: 9 companies (before the workbook, 8 of the 9 had both tickets missing; Amethis Europe had only a base minimum of 10) | at 80: ARLANE 5–20 (1.25 × 20 = 25), I&F PME 3–20 (25), MBO+ Buyout 10–45 (56.25), Pleiade 8–25 (31.25) all < 80 → excluded by E3; each of these 4 scores 20 + 25 + 15 + 10 + 10 = 80 at €25m (sector 40 × 0.5, BUYOUT, CONTROL_POSSIBLE, France, transmission); since #49 (2026-11-30) DEMEA Agro Food Buyout has a ticket of €10–25m (1.25 × 25 = 31.25 < 80) → also excluded at 80; since 2026-12-01 Capelia has a ticket of €3–12m (capelia.net; 1.25 × 12 = 15 < 25) → excluded at both amounts | Tier 1: **8 at €25m, 3 at €80m** (at 80: Amethis, Sodero, CAPZA; same on the screen and on the full base; 9 / 4 before the Capelia ticket, 5 at €80m before #49) | `test_tier1_differs_between_a_25m_and_an_80m_ticket` | passing |
| SC10 | Sodero Capital Développement, growth minority, ticket 80 | – | line 102: 0.5–10 → 1.25 × 10 = 12.5 < 80 → E3 fails | excluded; reason shows "published maximum €10m", not "€12.5m" | `test_exclusion_reason_shows_the_published_maximum_not_the_widened_one` | passing |
| SC11 | Confidence spread, LBO small (industrials, VE 40, ticket 15), with the workbook | main: full base 13 / 77 / 5 (95 ranked); screen 13 / 74 / 4 (91 ranked) | engine output (regression snapshot, not hand-worked) | full base **47 / 26 / 4** (77 ranked, 76 excluded); screen **73 ranked, 72 excluded** (145 total) | `test_confidence_spread_snapshot`, `test_screen_counts_through_the_route` | passing |
| SC12 | Lead capacity (G6) on a minority deal, through `POST /api/score`: growth, software_it, minority, VE 30, ticket 8 (added 2026-11-30) | never sent through the route | rule of scoring.md « Capacité à mener (G6) », minority: MINORITY_CAPITAL_PARTNER 15 / 15 (full); CONTROL_POSSIBLE and CONTROL_NOT_VERIFIED 7.5 / 15 (partial); other roles 0; the same CONTROL_POSSIBLE funds get 15 / 15 on the majority version of the deal | every ranked company matches its role; the three levels occur | `test_minority_deal_applies_the_minority_lead_capacity_rule` | passing |
| SC13 | G9 « expérience prouvée » en bonus (+15 au plus, score plafonné à 100), points par participation comparable selon le niveau : même code complet 7,5, même classe autre lettre 5, même groupe 3, même division 1,5 (vérifié sauf division) ; cible LBO primaire majoritaire food & beverage NAF 11.05Z (added 2026-11-30, depth rule 2026-12-01) | – | scoring.md « G9 » : A spécialiste + brasserie 11.05Z 100 + 7,5 → 100 ; B spécialiste + sodas 11.07A (groupe 11.0) 100 + 3 → 100 ; C spécialiste + boulangerie 10.71C → 100 ; E généraliste + brasserie 80 + 7,5 = 87,5 ; D généraliste sans NAF 80 ; rang A, B, C (départage par G9), E, D ; cible 10.71C, généralistes : 2 × 10.71C → 95, 3 × → 95 (plafond), 10.71A + 10.73A + 10.11Z → 89,5, 1 × → 87,5 | 100 / 100 / 100 / 87.5 / 80, order A B C E D; depth 95 / 95 / 89.5 / 87.5 | `test_hand_worked_examples_with_a_naf_code`, `test_more_and_closer_holdings_give_more_points`, `test_estimated_naf_counts_only_for_the_field`, `test_bonus_weight_is_outside_the_100_points` | passing |
| SC14 | Score distribution histogram (screen), common F&B test case, primary LBO, majority, through `POST /api/score` on main 4eed3be (added 2026-12-01) | – | bands of 10 points counted by hand on the score lists returned by the API: VE 60 / ticket 25, 60 companies: 90–100: 92.5, 90 (2); 80–89: 80 × 6 (6); 70–79: 77.5, 75 × 6, 72.5, 70 × 10 (18); 60–69: 67.5, 65, 62.5 × 2, 60 × 3 (7); below 60: 27. VE 200 / ticket 80, 46 companies: 1 / 2 / 15 / 3 / 25; bars always add up to the companies ranked; band = band of its lower bound (79.5 → 70–79) | **2 / 6 / 18 / 7 / 27** ("8 of 60 firms reach Tier 1") and **1 / 2 / 15 / 3 / 25** (3 of 46); on screen the bars add up to "Compatible companies" and the two top bands to the "Tier 1" card | `lib/scoreHistogram.test.ts`, `e2e/score-histogram.spec.ts` | passing |
| SC15 | Screening form ergonomics (screen), audit points 1–4 of 2026-12-01, at 1440x900 and 390x844 (added 2026-12-01) | – | measured before the change on `main` 6dcf880: Find buyers button top at 1116 px (1440x900) and 1233 px (390x844), below the fold; Company name field at 427 / 497 px; mobile header 104 px and sticky; ticket > EV and negative EV reported only on submit; the ranking for Software & IT, primary LBO, majority, EV 40, ticket 15 is 64 companies, 37 excluded, ranks 1–3 fund-003, fund-071, fund-076 at 100 | Find buyers on screen without scrolling and Enter submits; no element reached with Tab hidden under the sticky bar; below 1024 px the results heading is brought on screen and focused; Company name field ≤ 380 px (1440) and ≤ 420 px (390), intro folded once results are shown, header sticky only from 1024 px; EV and ticket errors (same messages as `validateForm`) shown when the field is left, not while typing, cleared as soon as fixed; four mandatory fields marked with * and `aria-required`; ranking identical to the measurement before (API and on-screen table, 64 rows) | `e2e/screening-ux.spec.ts`, `lib/liveFieldErrors.test.ts` | passing |

## Edge cases and errors

| Id | Situation | Expected behaviour | Status |
|---|---|---|---|
| E1 | backend not running | list page shows "Could not load data. Is the backend running?" and a "Try again" button | open |
| E2 | a value is not published | shown as "not published", never 0 or a guess | open |
| E3 | a CSV file is missing or has a wrong header | backend refuses to start with a message naming the file and the column; `npm run verify` fails | open |
| E5 | screening form sent empty, with text, 0, a value in euros instead of M€ or a ticket above the EV | nothing is sent; a French message appears under each wrong field and disappears when the field is edited | passing (`validateForm` tests, screening journey) |
| E6 | backend not running when the banker asks for the ranking | "Le serveur ne répond pas…" with the command to start it | passing (`interpretScore` tests) |
| E7 | a fund has no collected holdings, or a value of the banner is not in the base | the banner shows "n.d." or "Portefeuille pas encore collecté pour ce fonds", never an invented value; an AI-written description is labelled as such | passing (`selection.test.ts`, `test_portfolio_extended.py`) |
| E8 | target lookup by website when it is off, when the site has no SIREN, when the code is a holding, when the address is private | off: the button says how to switch it on; no SIREN: companies with a similar name, with a warning, or "enter the sector by hand"; holding code: warning and no suggested sector; private or local address: refused (422) | passing (`test_company_lookup.py`, `companyLookup.test.ts`, `e2e/company-lookup.spec.ts`) |
| E9 | a website resolves to a mixture of public and private IPs or redirects to a private address | refuse it; connect only to a validated IP and keep the original Host and TLS name | passing (`test_company_lookup.py`; live network not exercised) |
| E10 | a fund or source text begins with a spreadsheet formula | CSV treats the value as text, while ordinary data remains unchanged | passing (`selection.test.ts`) |
| E11 | a remote logo exceeds the maximum size | stop reading the response and return `logo_unavailable` | passing (`test_api_logo.py`) |
| E12 | the latest vehicle differs from the older strategy name | profile, CSV and PowerPoint preview show the same latest vehicle, with the older name as fallback | passing (`FundDrawer.test.tsx`, `selection.test.ts`) |
| E4 | a strategy has no deals or no portfolio rows | the block shows "No deal recorded in the base" / "No portfolio company recorded" | open |

### Financial coverage v3

Argos Climate Action publishes a ticket of 15–100 M€. Applying the PR #18 tolerance gives
11.25–125 M€. For a compatible operation, 11.24 and 125.01 are excluded, whereas both
boundary values pass. The API profile test verifies that the displayed bounds come from
the same selection and that a ticket for an unrelated strategy cannot be shown.

Astorg Flagship keeps its EUR 500m EV minimum and an open maximum. A EUR 2,000m EV meets
the known minimum and earns 35 points on G2 in v1. The missing upper bound remains flagged.
