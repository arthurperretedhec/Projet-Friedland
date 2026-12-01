# Friedland Buyer Screening

A screening tool for M&A bankers on French sell-side mandates. The banker describes the company for sale
and gets, in a few minutes, a **ranked list of the French private equity funds likely to bid**, with the
explanation of each score, each fund's current holdings and the source of every figure. The shortlist
exports to Excel (CSV) and PowerPoint.

EDHEC Business School course project, *Programming and AI for Corporate Finance* (2026-2027).

![The screening page: the target found from its website, then the ranked financial buyers](app/docs/screenshots/readme-overview-1440.png)

*Example used throughout this page: Fabulous French Brasseurs (beverage wholesaler, NAF 46.34Z), primary
LBO, majority stake, enterprise value EUR 60m, equity ticket EUR 25m.*

## How to use it

**1. Find the target from its website.** Paste the website of the company for sale and click **Find the
company from its website**. The app reads the SIREN number on the site's legal notice, checks it in the
official French company register and shows the registered name, town and NAF activity code. Click
**Use this company**: the name is filled in and a sector is suggested from the NAF code. Funds that already
hold a company with a close NAF code then earn bonus points (G9). If the website does not lead to the
company, type the name and choose the sector by hand: the ranking still works, without the bonus.

<img src="app/docs/screenshots/readme-website-lookup.png" alt="The website lookup: the company found in the register, with its SIREN and NAF code" width="340">

**2. Describe the deal and find buyers.** Choose the deal type (primary or secondary LBO, build-up, growth
capital, carve-out) and the stake (majority or minority), enter the enterprise value and the equity ticket
in EUR millions, then click **Find buyers**.

**3. Read the ranking.** Every fund strategy is scored out of 100 and the funds are ranked in tiers
(Tier 1 ≥ 80, Tier 2 ≥ 60, Tier 3 below). The table shows each fund's score, published ticket and the
confidence of its data, with the number of points to check before contact. Filter by tier, search a fund,
or hide low-confidence funds. Strategies excluded by an eliminatory criterion are listed with the reason.

**4. Open a fund.** Click a row to see the PowerPoint banner preview (fund size, vintage, ticket, holdings
in the target's sector, latest investments in France), then the score explained criterion by criterion,
with the source of every figure. Tick **Interest expressed** for funds that have responded.

<img src="app/docs/screenshots/readme-fund-panel.png" alt="The fund panel for DEMEA Agro: banner preview and score breakdown" width="600">

**5. Build the shortlist and export.** Funds are selected by tier in one click or one by one (**Use
visible**, **Add visible**, **Clear**). **Export PPT** creates one banner per fund, in the format of an M&A
buyer list; **Export CSV** opens in Excel.

![Two slides of the PowerPoint export](app/docs/screenshots/readme-ppt-export.png)

## Install and run

**Prerequisites** (install them once if they are not on your computer):

- [Node.js](https://nodejs.org/) 22.13 or newer: runs the interface;
- [Python](https://www.python.org/) 3.10 to 3.13: runs the score engine and the data loading.

**Steps** (in a terminal, at the root of this repository):

1. `npm ci`: prepares the project's launcher (once).
2. `npm run setup`: installs everything the app needs in local folders (once, a few minutes). Nothing is
   installed globally on your computer.
3. `npm run dev`: starts the app.
4. Open **http://127.0.0.1:3000** in your browser. To stop the app, press `Ctrl+C` in the terminal.

With `npm run dev`, the target lookup by website is on: it needs internet and runs only when you click
**Find the company from its website**. The ranking works without it, but without the G9 bonus. `npm run demo`
runs the same app with the lookup off and works offline: all data is in CSV files. In both modes, the page
loads its font (Jost) from Google Fonts when online and uses a system font otherwise.

**On Windows:**

- If PowerShell refuses `npm` with a message about the *execution policy*, type `npm.cmd` instead of `npm`
  (for example `npm.cmd run dev`), or use the Command Prompt.
- If several Python versions are installed and setup picks the wrong one, tell it which one to use, for
  example in PowerShell: `$env:APP_PYTHON="C:\path\to\python.exe"; npm.cmd run setup`.

No API key or `.env` file is needed. `.env.example` lists the optional settings (ports, Python path).

## Check that everything works

`npm run verify` runs all the checks in 8 steps: backend lint and tests (score engine, API, data checks),
frontend lint, type check, unit tests and production build, then a browser test at laptop and phone widths.
GitHub runs the same command on every pull request.

## Data and sources

| Data | Source | Size |
|---|---|---|
| Management companies and strategies (criteria, sectors, stake, deal types, tickets) | fund websites, press releases, France Invest directory, AMF GECO; sources in `source_log.csv` | 112 companies, 153 strategies |
| Equity tickets | strategies file, completed by the tickets workbook `fund_tickets.csv` | see `app/docs/scoring.md` |
| Current portfolio holdings | each fund's own website, with the source page and collection date on every row | 2,834 holdings for 99 of 112 companies |
| NAF codes of the holdings (bonus G9) | company websites (legal notices and other pages) and the public company register (recherche-entreprises.api.gouv.fr); source status on every row | `app/backend/data/naf_lookup/` |

All files are in `app/backend/data/` (CSV, comma-separated, UTF-8). Data was collected by hand and with AI
assistance in November 2026, respecting each site's terms; no paid database (PitchBook, Capital IQ,
Mergermarket) was used, and no personal contact data is stored. One-line English summaries and sector codes
written by the AI are flagged in the data (`ai_summary`, `ai_classified`).

## How the score works

- **Eliminatory criteria** exclude a strategy: deal type, minimum and maximum ticket (with a 0.75–1.25
  tolerance, because published tickets are indicative), stake sought.
- **Graded criteria** add up to 100 points: sector 40, fund type 25, lead capacity 15, geography 10,
  transaction speciality 10.
- **Bonus G9 "proven experience"** (up to +15 points, score capped at 100): when the target's NAF code
  (the official INSEE activity code) is known, a fund earns points for each current holding with the same
  or a close NAF code (sources in the table above). To use it, click **Find the company from
  its website**, then **Use this company** (lookup on with `npm run dev`, off with `npm run demo`). Without
  a usable NAF code for the target, G9 does not apply and the score is unchanged.
- In the main criteria, a missing value never excludes a fund: a graded criterion gets half its points, and
  the gap is reported in the explanation. For G9, a fund with no usable NAF code simply gets no bonus.

Full rules, hand-worked examples and tests: [app/docs/scoring.md](app/docs/scoring.md) and
[app/docs/acceptance.md](app/docs/acceptance.md).

## Known limitations

- 13 of the 112 management companies have no holdings yet: their websites do not publish a usable list.
  The app shows "Portfolio not yet collected" for them.
- Some criteria are not published by the funds (tickets, enterprise value ranges): they are treated as
  missing, so the score relies on the criteria that are known.
- Holdings sectors and one-line summaries are partly AI-classified (flagged in the data) and should be
  checked before sending a deck to a client.
- The data is a snapshot of November 2026; it is not refreshed automatically.
- Scope: French financial buyers only (no industrial buyers, no funds without activity in France).

## Repository structure

| Path | Content |
|---|---|
| `app/frontend/` | interface (Next.js, React, TypeScript, Tailwind CSS) and its tests |
| `app/backend/` | API and score engine (Python, FastAPI), data loaders, tests |
| `app/backend/data/` | the CSV database |
| `app/docs/` | product description, architecture, score rules, acceptance criteria, progress log |
| `BP/` | the business plan (PDF) |
| `presentation/` | the pitch deck (PowerPoint and PDF) |
| `docs/` | course toolkit documentation |
| `AI-USAGE.md` | how we used AI tools, what we checked, and the AI mistakes we caught |

## Team and AI use

Built by six EDHEC finance students: Alexandre Robin, Antoine Rossignol, Arthur Perret, Constantin Sorel,
Dhruv Trehan and Simon Abitbol. Every change went through a pull request reviewed by another member.

We used AI coding assistants (Claude Code and Codex) for code, tests, data collection and English writing;
details, our checks and the mistakes we caught are in [AI-USAGE.md](AI-USAGE.md).

The project started from the course's App Creator kit (rules, skills, root commands): see
[START-HERE.md](START-HERE.md) and [docs/](docs/).
