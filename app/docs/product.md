# Product: Friedland Buyer Screening

Status: agreed on 2026-11-17; updated on 2026-12-01 to describe the delivered application (the
original phase 1 browse screens were replaced by the screening workflow below).

## Problem and customers

- **Customer:** an M&A banker (analyst or associate) at an investment bank or advisory boutique running a
  sell-side mandate for a French company.
- **Problem today:** the list of potential financial buyers (private equity funds) is built by hand from the
  team's memory, fund websites and press (CFNews, Capital Finance). It takes hours, relevant funds are missed, and
  fund criteria (ticket size, target EV, sectors) are scattered across dozens of websites.
- **Success looks like:** the banker describes the company for sale and gets, in a few minutes, a ranked list
  of the French PE funds whose published criteria fit, with the explanation of each score, the fund's recent
  holdings in the sector, and the source of every figure one click away; the shortlist goes straight into the
  pitch materials (Excel and PowerPoint).

## How the product was built

- **Phase 1: the database.** 112 French private equity management companies and their 153 strategies
  (criteria, tickets, sectors, sources), then their current portfolio holdings.
- **Phase 2: matching and ranked output.** A configurable score engine compares the company for sale with
  each strategy and ranks the funds. Plain keyword matching on activity descriptions was rejected (it matches
  unrelated value-chain positions, e.g. a car maker and a car-wrapping shop): sectors are matched by a fixed
  list of sector categories. NAF codes (official INSEE activity codes) were added at the end as a bonus
  criterion, G9 "proven experience", used only when the target's NAF code is known.

## Main user journey

1. The banker opens the app and describes the company for sale: name, website (optional), sector, deal type
   (e.g. primary LBO, build-up, growth capital), stake sought (majority or minority), estimated
   enterprise value and equity ticket (EUR m).
2. They click **Find buyers**. The app ranks the funds by score out of 100 and groups them in tiers
   (Tier 1 ≥ 80, Tier 2 ≥ 60, Tier 3 below), with the strategies excluded by an eliminatory criterion and why.
3. They filter by tier (Top 5 / 10 / 20 / all) and open a fund: score breakdown criterion by criterion,
   published profile (ticket, strategies), current holdings in the target's sector, latest investments in
   France, and the source of each figure.
4. They tick the funds to keep (by tier in one click, or one by one), can add a fund excluded by the filters
   and mark the funds that expressed interest.
5. They export the shortlist to **CSV (Excel)** or to **PowerPoint**: one banner per fund in the format of
   the "financial partners" slides of discussion materials.

## Screens and visuals

Look: white background, aubergine brand colour, navy bands, square corners (visual brief by Alexandre
Robin, 2026-11-26). Laptop first, readable at 390 px. English interface.

| Screen | Purpose | The user sees first | Cards / charts / tables | The user can | States |
|---|---|---|---|---|---|
| Screening (home) | describe the target and rank buyers | the form and "how it works" | ranking table by management company: score, tier, key criteria; counts (companies ranked, strategies excluded) | fill the form, rank, filter by tier, search a fund, select funds, export CSV or PPT | ranking in progress / "no fund matches" / validation errors next to the field / "could not reach the server" |
| Fund panel | check one fund | name, logo, score and tier | score breakdown bar and criteria table (result, points, explanation); published profile; PowerPoint banner preview with holdings | select or unselect the fund, mark interest, open sources | missing value shown as "not published"; holdings "not yet collected" vs "no investment identified" |
| Methodology | know how to read and use the ranking before showing it to a client | title "How to read a Friedland longlist" and key figures (firms, strategies, no paid database) | funnel of a real example; who is ruled out (3 questions, 25% ticket margin); what weighs most (weights grouped in three questions, NAF bonus); a real ranked row read as score, tier and confidence, with the rule "close scores are equivalent"; what the tool cannot know; sources; detailed rules folded | jump to a section; open a detailed rule; start a screening | – |
| About | present the product and the team | mission line, then the six founders | photos (black and white, colour on hover), roles, GitHub and LinkedIn icons | open the methodology; start a screening | – |

## MVP features (delivered)

| Id | Feature (what the user can do) | Why the customer needs it | Criteria / tests |
|---|---|---|---|
| F1 | Describe the company for sale (sector, deal type, stake, EV, ticket) | the inputs a banker has at the start of a mandate | form validation tests; browser journey |
| F2 | Get a ranked list of funds with a score out of 100 and tiers | the problem the product solves: who is likely to bid | score rules in `app/docs/scoring.md`; hand-worked cases SC1–SC4 in `acceptance.md` |
| F3 | See why each fund has its score (eliminatory and graded criteria, breakdown bar) | a score must be explainable to a managing director or a client | engine and API tests |
| F4 | See each fund's published profile and current holdings, with the source of every figure | the banker needs evidence, not a black box | data loader and format tests |
| F5 | Select funds and export the shortlist to CSV (Excel) and PowerPoint | the longlist ends up in Excel and in the pitch deck | export tests |
| F6 | The data is checked automatically (IDs, links between tables, amounts, minimum ≤ maximum, holdings format) every time `npm run verify` runs | a wrong figure in front of a client or jury is costly | `app/backend/tests/test_dataset.py` and data tests |

The acceptance criteria AC1–AC9 in `acceptance.md` were written for the original browse screens and are kept
for the record; the delivered features are covered by the tests listed above.

## Explicitly not in the MVP

- Strategic (industrial) buyers: the tool targets financial buyers only.
- Funds without activity in France: scope is France only.
- Automatic data refresh or scraping at runtime: data is collected beforehand and stored in CSV files.
  Exception for the target only: with `npm run dev`, when the banker clicks the lookup button, the server
  reads the target's website and the public company register. The lookup is off in `npm run demo`. In both
  modes, the page loads its font from Google Fonts when online.
- Data from PitchBook, Capital IQ, Mergermarket (licence terms).
- User accounts: single-user tool run locally.
- Public online hosting: the demo runs on a laptop.
- Partner contact details (email, phone, LinkedIn): personal data not needed.
- A browse-and-filter screen of all funds (in the original phase 1 design): replaced by the screening workflow.

## Data and calculations

| Data | Source | Size (2026-11-30) | Freshness |
|---|---|---|---|
| Management companies and strategies (criteria, sectors, stake, deal types) | fund websites, press releases, France Invest directory, AMF GECO; sources in `source_log.csv` | 112 companies, 153 strategies | collected Nov 2026 |
| Equity tickets | strategies file, completed by the tickets workbook `fund_tickets.csv` | see `app/docs/scoring.md` | Nov 2026 |
| Current portfolio holdings | each fund's own website (source page on every row) | 2,834 holdings for 99 of 112 companies | collected Nov 2026, date on every row |
| NAF codes of the holdings (bonus G9) | company websites (legal notices and other pages) and the public company register (recherche-entreprises.api.gouv.fr); source status on every row | see `app/backend/data/naf_lookup/` | collected 30 Nov to 1 Dec 2026 |
| Excluded investors | funds without public financial criteria (`screening_exclusions.csv`) | 9 | Nov 2026 |

| Number the app shows | How it is computed | Source |
|---|---|---|
| Score out of 100 | eliminatory criteria (deal type, minimum and maximum ticket with a 0.75–1.25 tolerance, stake) exclude a strategy; graded criteria add points: sector 40, fund type 25, lead capacity 15, geography 10, transaction speciality 10; bonus G9 (up to +15, score capped at 100) when the target's NAF code is known: points for each current holding with the same or a close NAF code (target code found from its website and confirmed by the banker; lookup on with `npm run dev`, off with `npm run demo`) | `app/docs/scoring.md` |
| Tier | Tier 1 ≥ 80, Tier 2 ≥ 60, Tier 3 below | `app/frontend/lib/score.ts` |
| Counts | companies ranked, strategies excluded / total | API response |

AI-written one-line summaries and AI-assigned sectors of holdings are flagged in the data
(`ai_summary`, `ai_classified`).

## Capabilities

| Capability | Needed? | Notes |
|---|---|---|
| Accounts / sign-in | no | single user, local |
| Per-user saved data | no | |
| File uploads | no | |
| Payments | no | |
| Background jobs / scheduled refresh | no | data collected beforehand |
| Works offline (`npm run demo`) | yes | all data is in CSV files; the target lookup is off and the font falls back to a system font |
| Must be online for others | no | demo on a laptop |

## Team and constraints

- Team: six finance students (EDHEC), first app for all members; work split by member (database, score
  engine, interface, holdings, business plan and slides), each change through a reviewed pull request.
- Deadline: 1 December 2026, 23:59 (submission on `main`); presentation 2 December 2026.
- Budget: 0.
- Rules: course "Programming and AI for Corporate Finance" (EDHEC Nice, project sheet received on
  2026-11-18): free data, every member contributes code, AI use disclosed in `AI-USAGE.md`. Data rules: no
  invented data, a source on every holding row, site terms and robots.txt respected, GDPR minimal approach
  (public professional data only).
