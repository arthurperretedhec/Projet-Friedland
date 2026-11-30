# NAF codes for the target and the holdings (pilot, 2026-12-01)

Status: idea from Antoine, pilot run by Claude Code for Alexandre Robin, **Arthur agreed on
2026-12-01 to try it**. Nothing is in the app yet.

## Why

The score should reward a fund that already invested in a company like the target ("it has
looked at this kind of company before"). Our 10 sector codes are too broad (62 of 99 funds hold 2+
"industrials" companies). The French NAF code (public, from INSEE's Sirene base) gives a finer,
official activity code for both the target and the holdings:

- same NAF class (4 digits, e.g. 11.05 "manufacture of beer") = similar company;
- same NAF division (2 digits, e.g. 11 "beverages") = same field.

Planned use: a new graded criterion G9 "proven experience" (proposal, weights to agree: 15 points,
taken from G1 sector 40 → 30 and G8 speciality 10 → 5). See `scoring.md` once written.

## Source

`https://recherche-entreprises.api.gouv.fr/search?q=<SIREN or name>`: free, no key, open data
(Sirene). Returns `siren`, `nom_complet`, `activite_principale` (NAF code). French companies only.
The column `company_naf_code` already exists in `portfolio_extended.csv` (empty).

## Pilot: 50 random French holdings with a website (32 funds, seed 42)

Method: open the company site, find the legal-notice page ("mentions légales", required by law for
French company sites), extract the SIREN (9 digits, checked with the Luhn key), look it up in the
API; compare with a search by name only.

| Method | Right NAF | Flagged automatically | Silent errors |
|---|---|---|---|
| SIREN from the site's legal notice | 24 / 50 | 5 holding / fund codes (64.20Z, 66.30Z): Groupe Ginger, Santé Cie, Big Mamma, Reunimer, Arlettie | 2: CO2 Winery (site published by another company), Eclairion (administrative code) |
| No SIREN found on the site | 19 / 50 | | |
| Name only | about 25 / 50 | | many: Isnard → a butcher (47.22Z), Sulo → a bar (56.30Z), Deprat → another Deprat |

Findings:

1. The SIREN route is reliable when it finds a number; the name route gives plausible but wrong codes.
2. Holding companies are a real trap: an LBO target's top company often has 64.20Z / 70.10Z, not
   its trade. These codes must be flagged, never used as the activity.
3. Coverage is the main limit: only 609 of 2,281 French holdings have a website in our file.
   Foreign holdings (about 550) have no NAF.
4. Possible gains: try `/mentions-legales` directly, read the VAT number (FR + key + SIREN).

## Recommended design (to confirm)

- **Target:** the user gives the website (or name); the app proposes the company with its NAF and
  town; the user confirms in one click and replaces a holding code by the real activity. This is a
  runtime call to an external service: architecture decision needed (`product.md` says the app
  never calls the web at runtime), with manual NAF entry as fallback.
- **Holdings:** one-off offline batch: NAF via SIREN where found; otherwise a NAF division
  (2 digits) estimated by AI from the description and flagged as estimated; ambiguous rows checked
  by hand. Store `company_siren`, `company_naf_code` and how it was found.
- **Score:** "similar company" (4 digits) only with a verified NAF; division match with an
  estimated one.

## Next steps

1. Write the G9 proposal in `scoring.md` (rules, weights, hand-worked examples) for Arthur.
2. Improve the SIREN search and rerun on the same 50 to measure the gain.
3. Decide the runtime lookup for the target (architecture).

Pilot files (not in git): `.cache/naf-pilot/` (`sample.tsv`, `legal.mjs`, `siren.py`,
`result.json`). Python calls the API through `curl` because the python.org Python on this Mac has no
root certificates (do not install anything globally to fix it).
