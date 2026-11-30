# Fund holdings collection: handoff (batch 2 not finished)

Status on 2026-11-27 (Alexandre Robin, with Claude). Batch 1 (10 funds, 174 holdings) is merged (PR #8).
Batch 2 was researched but **nothing from batch 2 is in `app/backend/data/portfolio_extended.csv` yet**.
This note says what is left and how to finish it.

## Format of the holdings file (since 2026-11-30)

Every batch must follow one format, checked by `tests/test_normalize_portfolio.py` (it runs in
`npm run verify` and CI). After adding rows, run from `app/backend`:

    .venv/bin/python scripts/normalize_portfolio.py --write --report /tmp/report.md

The script fixes the format by itself: countries in English (`France; United States`), the 18 French
regions only, `investment_type` from the short list (Buyout, Growth, Venture, Minority, Turnaround,
Infrastructure, Debt) with the site's wording in `investment_type_published`, dates as `YYYY`,
`YYYY-MM` or `YYYY-MM-DD`, names not in capitals. A value it does not know is listed in the report:
add it to the lists in the script (and a test) rather than leaving the test red.
What the clean-up changed: `holdings-cleanup-report.md`.

**Where a description comes from (since 2026-12-01).** `company_description` is the text the fund
publishes (`source_url`). When the fund publishes no text (DEMEA, Butler, Verdoso, IRD, Socadif,
a few others), the description was taken from the company's own website and that page is recorded
in `company_description_url`; empty means the fund's page. The short summary and sector are written
by AI from that text only (`ai_summary`, `ai_classified`). Nine holdings stay without a summary:
no reachable website, or the address on file points to another company (DEMEA: Altitude, ProNoïa,
BePaper, Repakt, E.CF, Synext Group; Butler: Andia; Verdoso: AURYS Industries; NextStage: Inova
Software).

## How a batch is done

1. For each fund, open its portfolio page (URLs below) and keep only the companies **still held**
   (leave out exits / "realised" / "cédée").
2. Add one row per company to `app/backend/data/portfolio_extended.csv` (same columns as the existing rows):
   `fund_id`, `management_company` exactly as in `data/funds.csv`, `company_name`, `entry_year`, `country`,
   `company_description` (text published by the fund), `description_short` (one English line written for the
   slide, then `description_short_by = ai_summary`), `sector` (one of the codes below, then
   `sector_by = ai_classified`), `sector_published` (the fund's own label, if any), `source_url`,
   `status = held`, `instrument = equity`, `collected_on`.
3. Rules:
   - `country`: only if the fund publishes it, otherwise the region, otherwise blank. Blank means
     "not published" and the company **can appear under "Latest in France"**, so prefer a region when known.
   - Never add a company whose name is on the owner's confidential list (ask Alexandre).
4. Add the new `fund_id`s to the `collected` list in
   `app/backend/tests/test_portfolio_extended.py::test_shipped_file_loads_and_every_ai_summary_is_flagged`.
5. Run the checks (backend `pytest` + `ruff check`, frontend `vitest`, `eslint`, `tsc`, Playwright), restart
   `npm run dev` (the backend reads the CSV at start-up), look at a few banners, update `plan.md` and
   `AI-USAGE.md`, commit, one PR per batch.

Sector codes: `TECH_SOFTWARE`, `HEALTHCARE`, `BUSINESS_SERVICES`, `INDUSTRIALS`, `CONSUMER`, `FOOD_AGRI`,
`FINANCIAL_SERVICES`, `ENERGY_ENV`, `INFRA_TRANSPORT`, `REAL_ESTATE_HOSPITALITY` (building works and real estate
go here: the app's "Construction & real estate" maps to it).

## Batch 2: what is left

### Data found, rows still to write (step 2 above)

| fund_id | Fund | Held | Where the data is | Notes |
|---|---|---|---|---|
| fund-016 | AREV Partners | 4 | https://arevpartners.com/fr/investissements/ (one page per company: date, description) | NexInlife 2026, Laboratoire Ysonut 2024, Groupe Pinard 2024, Komposite 2024; all France. Mozaik was sold in Nov 2026: leave out. |
| fund-022 | B & Capital | 12 | https://b-and-capital.com/en/investments/ ("Held" block: name, year, sector, activity) | EDS Emballage 2026 … Galaed 2020. Country not published. |
| fund-021 | Azulis Capital | 12 | https://www.azuliscapital.fr/participations/ (one page per company: acquisition date, country, sector, status) | All "Actif", mostly France. |
| fund-019 | Artemis | 11 | https://www.groupeartemis.com/en/our-investments | Family holding (Kering, Christie's, Ponant, CAA…). Entry years are in the texts, not in a field. |
| fund-020 | Astorg | 35 | https://www.astorg.com/our-portfolio (click "Load more" until the end; each page says IN PORTFOLIO + "YYYY ENTRY INTO PORTFOLIO" + head office) | 77 companies in total, 36 in portfolio; Normec appears twice (keep one). |
| fund-025 | BTP Capital Investissement | 33 | https://www.btpki.fr/nos-participations (each "Voir plus" opens a pop-up: sector, entry year, French département, description) | All France. Building works → `REAL_ESTATE_HOSPITALITY`; materials makers → `INDUSTRIALS`; software (Keepeo, Teamoty, Atline) → `TECH_SOFTWARE`. |
| fund-041 | Ekkio Capital | 17 | https://ekkio.com/investissements, filter "Entreprise en portefeuille" (17 companies); one page per company | Do **not** trust the pages alone: Ivalis and Paris Experience Group have no exit date but are not in the filter. |
| fund-035 | Chevrillon & Associés | 7 | https://www.groupechevrillon.com/investissements/ ("Participations actuelles") | **Done 2026-11-30** (see "Chevrillon" below): the owner checked the current list against the confidential list and cleared all 14 holdings. |

### Data still to fetch

| fund_id | Fund | Where | What is missing |
|---|---|---|---|
| fund-044 | EMZ Partners | https://emzpartners.com/portfolio/ | 47 companies marked "Portfolio" with an activity; entry year and country are on each company page (`emzpartners.com/emz/<name>/`), not fetched yet. Without them the rows have no year. |
| fund-034 | Chequers Capital | https://www.chequerscapital.com/portefeuille/ | 19 companies with sector, year and country on the list; a one-line description is on each company page (`/projetsportefeuilles/<name>/`), not fetched yet. |

### Funds checked and skipped (no usable list on the website)

Access Capital Partners (names hidden), Alba Infra (infrastructure assets, not companies), Argos and Adaxtra
(sites down or empty), BlackFin (logos only), Capital Croissance (only 11 of its companies have a page, not the
latest ones), Capital Grand Est (logos only), Elaia (12 featured start-ups only), Cathay (page in Chinese, no
list), Aquiti (names hidden). They need another source (press, CFNews, annual reports) or can stay empty.

## After batch 2

The other funds with a website are still to do, in `fund_id` order from fund-045 (and fund-024 Bpifrance, fund-026 Butler,
fund-028 to fund-033, fund-036 to fund-040 that were not looked at in detail).

## Batch 7, lot 1 (2026-11-30, Antoine Rossignol with Claude Code)

Branch `antoine/holdings-batch-7`. Only the fund's own website, read with a real browser (Playwright). Only
holdings shown as current; `collected_on = 2026-11-30`.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-017 | Argos | 28 | https://argos.fund/portfolio/ (current) vs `/previous-portfolio-companies/` (exits, left out); one page per company: sector, city and country, entry year | Country from the page, else the list's zone (Benelux for Schenk). |
| fund-028 | Capital Croissance | 63 | https://capitalcroissance.fr/nos-realisations/ : each card says "Participation en portefeuille" or "Participation cédée" (27 sold, left out); one page per company: date, operation type, website | Name only in the logo: taken from the page title. Country only when the text says "français(e)"; Dune Health = United States (text). |
| fund-029 | Capital Export | 17 | https://www.capital-export.fr/portefeuille : 8 cards marked "CÉDÉE" left out; one page per company: entry year, description | Hydro Armor: region Bretagne. |
| fund-036 | Ciclad | 38 | https://www.ciclad.com/participations/ ; one page per company: sector, operation (MBO, OBO…), year | No status on the site: the page lists 39 companies while Ciclad says it has backed 190+ SMEs, so the list is read as the current portfolio (owner to confirm). iBASIS left out (international group, country not published). Precimetal = Belgium (text). |
| fund-037 | Crédit Mutuel Equity | 241 | https://www.creditmutuel-equity.eu/fr/portefeuille.html (13 pages, 258 companies) ; one page per company: year, description | No status on the site: "actionnaire de plus de 350 entreprises", list read as current (owner to confirm). The site's country filter is unreliable, so country comes from the text ("canadienne", "suisse", "française"…); 17 foreign companies whose country is not written were left out (e-peas, Arbutus Medical, Polenghi Food, HiringBranch, Serto, CE+T, Boost, Expondo, Aventron, eleven-x, Hiya, Icentia, BlueLight Analytics, Acquisio, W.AG, Panthera Dental, Tricares). |

Skipped in lot 1: fund-005 Adaxtra (site in maintenance), fund-024 Bpifrance (1,100+ holdings, no list on the
website), fund-031 CAPZA (site in maintenance, portfolio pages time out).

Still to do (batch 7 order): fund-040 Dentressangle, 049 Extendam, 052 Galia, 060 Initiative & Finance, 062 IRDI
SORIDEC, 063 Isatis, 064 IXO, 068 LFPI, 070 M Capital, 071 MBO & Co, 072 Meanings, 091 Picardie Investissement,
095 Sagard, 097 Seven2, 102 Tethys, 106 Turenne, 109 Vivalto, 111 Wendel, 103 Tikehau, 013 Aquiti, 023 BlackFin,
030 Capital Grand Est, 033 Cathay, 042 Elaia, 006 Alba Infra, 059 InfraVia, 073 Meridiam; without a website in the
base: 043 Elaïs, 078 Moringa, 083 Nord Croissance, 090 Phillimore, 112 Yotta. fund-035 Chevrillon: done
2026-11-30 (see "Chevrillon" below).

## Batch 8, lot 1 (2026-11-30, Alexandre Robin with Claude Code)

Branch `alexandre/holdings-batch-8`. Only the fund's own website, read with a headless browser (Playwright),
using each site's own "current / held" filter; `collected_on = 2026-11-30`. 246 rows.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-097 | Seven2 | 29 | https://www.seven2.eu/stories/portefeuille/ ; one page per company (`/en/entrepreneur/<name>/`): sector, country, stake, investment year | The page lists the current portfolio only. Five pages exist only in French (Hirsch, ILLUIN, InfoVista, Mental Care Group): summary translated. |
| fund-111 | Wendel | 6 | https://www.wendelgroup.com/societes/<name>/ : stake held, acquisition year, description | ACAMS, Bureau Veritas, CPI, Globeducate, Scalian, Tarkett. Stahl and IHS sold (left out). Asset managers owned by Wendel (IK Partners, Monroe Capital, Committed Advisors) left out: not portfolio companies. Country not on the pages: ACAMS and CPI = United States, Globeducate = International, from the sources in `other_source_urls`. The site shows an anti-bot check when pages are loaded quickly; one page at a time works. |
| fund-041 | Ekkio | 17 | https://ekkio.com/investissements with the site's filter "Entreprise en portefeuille" (17); one page per company: year, operation type | Ivalis and Paris Experience Group are not in the filter (left out), as noted for batch 2. |
| fund-042 | Elaia | 100 | https://elaia.com/portfolio : full table (135 companies) under the 12 featured ones; status filter ACTIVE = 100, EXIT = 35 (no overlap); description in each row's drop-down; country from the site's geography filter | No investment year on the site (left blank). |
| fund-095 | Sagard | 27 | https://www.sagard.com/portfolio/ : cards tagged with fund and status; pop-up with description, first investment year | Only Sagard MidCap and Sagard NewGen (the French private equity arm, Sagard SAS), status Current. Portage Ventures, Sagard Credit, Healthcare and Canada left out (other entities). |
| fund-103 | Tikehau Capital | 67 | https://www.tikehaucapital.com/en/the-company/portfolio-companies , filters Expertise = Private Equity and Status = Owned (68, read through the page's own list address `?async=1&...&page=N`) | Credit and real assets left out. Angelmar left out (vehicle owning six tankers, not an operating company). |

Countries: from the site when published, otherwise from the description text ("French", "Swiss", "Italian"),
otherwise blank (counts as France in the banners).

## Batch 8, lot 2 (2026-11-30, Alexandre Robin with Claude Code)

Branch `alexandre/holdings-batch-8-lot2`. Same method as lot 1 (fund's own website, headless browser, each
site's own current/held filter); `collected_on = 2026-11-30`. 261 rows.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-030 | Capital Grand Est | 39 | https://www.capitalgrandest.eu/participations/ : cards tagged "Développement / Transmission" (13) and "Innovation / Création" (26); one page per company (`/participations/<slug>/`): name, description, "Implantation" | "Participations cédées" (24) left out. Region from the département (Grand Est, or Bourgogne-Franche-Comté for 21 and 25). Find Therapeutics = Canada. No year. |
| fund-023 | BlackFin | 46 | https://blackfin.com/buyout/ (16) and `/tech-venture/` (30), tab Current; one page per company: fund, date, industry, location | Current and Exited tabs checked, no overlap. Year = first year given ("2019 & 2020" → 2019). |
| fund-013 | Aquiti | 65 | https://www.aquiti.fr/en/portefeuille : each card carries name, status (Active / Sold), vehicle, stage and an English description in its attributes | Status Active only (66; "Technima Holding" and "Technima" kept once). Published sector kept as is even when odd (Maison Mitteault is tagged "Financial Services"); our sector code follows the description. No country or year. |
| fund-059 | InfraVia | 31 | https://infraviacapital.com/portfolio/ , the site's Current / Exit tags; one page per company: acquisition date, sector, localization, fund | 23 infrastructure, 6 growth, 2 critical metals. Real estate left out (single Paris buildings, not companies). Some cards without "(Exited)" text are tagged Exit by the site (Celeste, Alkion, GIP…): the tag was followed. Country from the page ("Country" or "Localization"; "Europe" → International). |
| fund-073 | Meridiam | 10 | https://www.meridiam.com/assets/?_sft_impact_area=4-sustainable-smes ; one page per company | Only the "Sustainable SMEs" filter (operating companies of the Green Impact Growth Fund). Concessions, PPPs and other project assets left out. The site has no current / exited flag. |
| fund-112 | Yotta | 15 | https://yottacapital.fr/portfolio/ (site found: yottacapital.fr) | "We have supported…" section (Recif Technologies) left out. Country only for SAX Power (German, from Yotta's press release title). |
| fund-033 | Cathay Capital | 55 | https://www.cathaycapital.com/portfolio/ , filter Private Equity, read through the page's own list address (`admin-ajax.php?action=get_filtered_portfolio`, `portfolio_type=private-equity`) | Status "In Portfolio" only (54 exited left out). Cathay Innovation (venture) and Cathay Health left out: other entities. Country when the description says it ("Chinese", "based in Paris"…); otherwise "International" when the site's region is Asia or North America (22 rows), so they do not count as France in the banners. Six European ones stay blank (Avelia, Onventis, EasyVista, FuturMaster, WST, Le Wagon). |

## Batch 8, lot 3 (2026-11-30, Alexandre Robin with Claude Code): second search for the last 5 funds

Branch `alexandre/holdings-batch-8-lot3`. 47 rows.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-006 | Alba Infra | 27 | https://alba-ip.com/en/portfolio/ (the site is alba-ip.com, not alba-infra.com), cards tagged current / exit; project pages `/en/investment/<name>/` | The 27 current holdings are infrastructure projects (PPP hospitals, prisons, motorways, offshore transmission links, a train lease, NEoT Green Mobility), not operating companies; `investment_type` = Greenfield / Brownfield as published. About 100 exited projects left out. |
| fund-005 | Adaxtra | 14 | Live site in maintenance; last copy of its own portfolio page on archive.org (https://web.archive.org/web/20241126075659/https://adaxtra.com/portefeuille-2/) | **Copy of 26 Nov 2024**: the page says "entreprises accompagnées" with no current / sold flag, so some may have been sold since. To check when the site is back. |
| fund-031 | CAPZA | 6 | Live site in maintenance; archive.org copy of 19 March 2026 of `capza.co/fr/investissements/` | **Partial**: the archived page shows only the 6 latest deals (2025-2026); the rest loaded on "Voir plus", which archive.org did not keep, and the archived company pages are empty. Two are senior loans (`instrument=debt`). To complete when the site is back. |

### Still not collected after lot 3

| fund_id | Fund | Why |
|---|---|---|
| fund-024 | Bpifrance | bpifrance.fr / bpifrance.com publish no list of portfolio companies (only the investor area and the funds-of-funds portal). |

## Chevrillon (2026-11-30, Alexandre Robin with Claude Code)

Branch `alexandre/holdings-chevrillon`. 14 rows, added after the owner checked them against the confidential list
(none of them is on it).

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-035 | Chevrillon | 14 | https://www.groupechevrillon.com/investissements/ : sections "Participations actuelles" (8) and "Capital Venture" (6); one page per company: year of investment, location, activity | "Participations historiques" (sold) and the 1992 minority stakes (Ubisoft, Vilmorin…) left out. Descriptions translated from French. Country only when the page states it (BCI = United States, ISG = International). |

## Batch 7, lot 2 (2026-11-30, Antoine Rossignol with Claude Code)

Branch `antoine/holdings-batch-7-lot2` (stacked on lot 1). Same method: official websites only, current holdings only.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-040 | Dentressangle Initiatives | 11 | https://www.dentressangle.com/fr/dentressanglecapital/ : "Nos participations majoritaires" vs "Nos participations cédées" (6, left out); one page per company: head office, year | Teklynx has no page yet (404): name and activity from the list, no year. |
| fund-052 | Galia Gestion | 38 | https://galia-gestion.com/nos-participations-actuelles with the "Portefeuille = Active" filter (99 "Cédée" left out); each card opens a panel: website, operation, sector, entry year, activity | Country only when the text says "français(e)". |
| fund-060 | Initiative & Finance | 42 | https://www.initiative-finance.com/investissements/ with the "Actifs" filter (50 "Cédés" left out); one page per company: date, operation, region, sector | CSD Ingénieurs = Switzerland, Distec = "Benelux; France" (from the text). |

Skipped in lot 2: fund-049 Extendam (hotel assets, and the page says "liste non exhaustive, certains actifs peuvent
avoir été cédés" without saying which), fund-062 IRDI SORIDEC (199 companies "accompagnées depuis sa création",
current and exited mixed with no status).

## Batch 7, lot 3 (2026-11-30, Antoine Rossignol with Claude Code)

Branch `antoine/holdings-batch-7-lot3`. Same method: official websites only, current holdings only.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-063 | Isatis Capital SAS | 32 | https://isatis-capital.fr/nos-participations, "en portefeuille" view (the "cédées" view left out); each card opens a panel: investment date, activity, location | Location is a French region or city, so country = France and region from it. Sector label = Isatis theme (Digital, Ingénierie, Santé). |
| fund-064 | IXO Private Equity | 48 | https://www.ixope.fr/portefeuille/ (9 pages): each card carries a status, "actif" kept, 28 "cédé" left out; one page per company: activity, revenue, minority or majority stake | No entry year or country published: left blank (all are regional French SMEs, none manifestly foreign). Gate Finance and La Barrière Automatique are both listed by IXO (holding and operating company, different IXO funds): both kept as published. |
| fund-068 | LFPI | 21 | https://private-equity.lfpi.fr/participations/ with the "En portefeuille" filter (11 "Cédée" left out); each card: expertise, acquisition date, revenue, website | 6 holdings are "Dette Privée" (Saal Digital, Marle, Krongaard, Crouzet, Agora Technologies, Vertbaudet): instrument = `debt`, so they do not appear in the banner columns. Saal Digital and Krongaard = Germany, Wilink = Belgium (text). Snadec has only a name, revenue and website: no description, no sector. |
| fund-071 | MBO & Co | 22 | https://mbo.plus/fr/community-fr/ ("Nos sociétés en portefeuille", grouped Buyout / Flex / Buy&Build); one page per company | No entry year published. Country only when the text places the company in France; BHD = "France; Netherlands". |

Skipped in lot 3: fund-070 M Capital Partners SAS (the site gives only "200 entreprises accompagnées" and a few
testimonials, no portfolio list).

## Batch 7, lot 4 (2026-11-30, Antoine Rossignol with Claude Code)

Branch `antoine/holdings-batch-7-lot4`. Same method: official websites only, current holdings only.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-072 | Meanings Capital Partners | 18 | https://www.meanings.com/investissements?filter=all ; one page per company: segment (Mid Cap, Small Cap, Infrastructure), activity, description | No status published. The 12 Real Estate lines are buildings (addresses), not companies: left out. Gaïana (ID Systèmes), My Mobility and Sterimed have logo files named "…_cedee" but are still listed: kept at the owner's request (all listed holdings). Airon = Sweden, Emresa = Luxembourg (text). No entry year. |
| fund-106 | Turenne Capital Partenaires SASU | 164 | https://www.turennecapital.com/portefeuille/, "Participations" view (the "Cessions" view left out), 169 companies; each company popin: sector, métier, region, investment year, website | Region "Belgique", "Italie", "Luxembourg" read as the country. Left out: Minlay (region "Étranger", no country), Matrixx ("originaire de la Silicon Valley", no country), one entry with no name, a second "Rabot Dutilleul" entry (same name) and "I-TEN" 2017 (same company as "ITEN" 2022, kept). Hotels are hotel businesses held by Turenne Hôtellerie. |
| fund-109 | Vivalto Partners | 6 | https://www.vivaltopartners.com/participations/ ; one page per company says "Statut : En portefeuille", geography, vertical, entry date | Country as published ("Europe" for Vivalto Santé, "France; Switzerland" for OnO). |

Skipped in lot 4: fund-091 Picardie Investissement (only "quelques unes de nos opérations" since 1992, no status),
fund-102 Tethys SAS (the Téthys Invest page publishes no holdings).

## Batch 7, lot 5 (2026-11-30, Antoine Rossignol with Claude Code)

Branch `antoine/holdings-batch-7-lot5`. Same method: official websites only, current holdings only.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-019 | Artemis SAS | 11 | https://www.groupeartemis.com/fr/ ("Nos participations"); one page per company | Pinault Collection, Stade Rennais and the "Investissements Tech" page (no names) left out. Entry year when the text gives it. CAA = United States, Christie's = United Kingdom, Artémis Domaines = "France; United States" (text). |
| fund-069 | LMBO | 2 | https://www.lmbo.com/Nos-participations | Groupe Caillé (since 1996, La Réunion) and Technocer (created in 2000). |
| fund-075 | MFGI | 7 | https://www.mfgi.fr/nos-poles-dactivite/ ("2 pôles d'activité, 8 holdings en France") | The page shows 2016 headcounts, so it may be dated; the eighth holding ("Solutions d'intérieurs design") has no name. |
| fund-039 | Demea Sustainable Investment SA | 102 | https://www.demea-si.com/fr/portfolio (ex-Demeter); one page per company with MÉTIER, STATUT, PAYS, ACTIVITÉ, SITE WEB | 170 companies listed: 105 "En portefeuille" kept, 65 "Cédé" left out. `investment_type` = MÉTIER (Capital risque, Capital développement, Infrastructure), `sector_published` = ACTIVITÉ or the tagline. Country from PAYS, else from the company text (e.g. "entreprise de construction espagnole", "basée à Berlin", "usine dans le nord de la Suède"); 61 rows without a published country. No entry year is published. |

Not added in lot 5:
- Insolight, iSTAR Medical and Quanturi (fund-039, "En portefeuille"): manifestly foreign companies whose page gives no country.
- The 72 current holdings of demea-agro.com: they belong to fund-038 Demea Agro (ex-Cerea Partners, already collected), not to fund-039; they were first added to fund-039 by mistake and removed before any commit.
- fund-096 Samfi Invest: its "réalisations" are real estate projects and buildings, not companies.


## Batch 7, lot 6 (2026-11-30, Antoine Rossignol with Claude Code)

Branch `antoine/holdings-batch-7-lot6` (stacked on lot 5). Same method: official websites only, current holdings only.

| fund_id | Fund | Added | Where the data is | Notes |
|---|---|---|---|---|
| fund-083 | Nord Croissance SAS | 29 | https://ird-invest.fr/portefeuille-references-investissement/ (IRD Invest, the fund's manager; filter "Nord Croissance") | The page lists 128 companies across IRD Invest's funds with no exited status; the 29 Nord Croissance cards are kept. Names from the logo `alt` text, or from the linked IRD news page for the 4 cards without one (Archimed, Audice, Concept Alu PVC, Decade). Entry year, published date, region, sector and investment type from the card; description from the IRD news page when there is one (12 rows have no description and no summary). Rabot Dutilleul = debt (6 M€ bond issue). |
| fund-084 | Ocean Peak Capital | 5 | https://www.oceanpeak-group.com/fr/investments (status filter, "En savoir plus" panels) | "En portefeuille" only. Fapmo, Maguin Promill, VetterTec and TCEM are held through Moret Industries Group (`reported_vehicle`), Opeo Consulting through Ocean Peak Capital Partners. Countries as published ("Présence"). |
| fund-002 | Access Capital Partners Group SA | 3 | https://www.access-capital-partners.com/en/expertise/selected-investments | "In portfolio" only (3 infrastructure investments, 2023); the 3 "Divested" are left out. Names appear only in the logo images: Blue Phoenix Group, Vantage Towers, Aurora Infrastructure. The French page is not translated, so the excerpts are in English. |

Not added in lot 6:
- De Smet Engineers & Contractors (Ocean Peak): marked "Partiellement réalisé"; left out on the owner's decision.
- fund-043 Elaïs Capital, fund-078 Moringa Partnership, fund-090 Phillimore Investissement: no official website with a
  portfolio found (elais.fr is an unrelated software company; moringapartnership.com and phillimore.fr do not answer;
  phillimore.com is a parked domain).
- fund-005 Adaxtra and fund-031 CAPZA: already collected in batch 8 lot 3.
