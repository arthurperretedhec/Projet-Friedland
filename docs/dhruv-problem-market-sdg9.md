# Friedland – Business plan sections 1, 3 and 6

*Author: Dhruv Trehan. Sections: 1. Problem, 3. Users and market, 6. SDG 9 contribution.*

---

## 1. Problem

### Who has the problem

When a French SME or mid-sized company (ETI) wants to bring in a private equity (PE) investor, for example to finance a buyout (LBO), an acquisition or its growth, someone has to answer a simple question: **which funds should we call?**

The people who must answer it are:

- **M&A advisers**: boutique advisory firms, the corporate finance teams of audit and accounting networks, and regional banks. They run the sale process and build the "long list" of investors for their client.
- **Company owners and CFOs** who prepare a transaction themselves, often before hiring an adviser.

### How it is solved today

The answer is mostly built by hand:

1. The adviser starts from memory and personal network: "who did a deal like this last year?"
2. A junior analyst then visits dozens of fund websites one by one, reads their investment criteria (sector, deal type, minimum and maximum equity ticket, majority or minority stake) and copies them into Excel.
3. The analyst checks each fund's recent portfolio companies to see whether it already invests in the client's sector.
4. The result is turned into a PowerPoint "discussion materials" slide for the client.

The French market is large enough that this is a real job: France Invest, the French PE association, has **more than 460 member management companies** ([France Invest, "Our mission", 2025](https://www.franceinvest.eu/en/?p=145359)). Each one has its own funds and its own criteria.

### What it costs

- **Time.** Building and checking a list of investors takes analysts many hours per deal. *Our estimate, not a measured statistic:* reviewing about 50 candidate funds at roughly 10 minutes each (criteria, ticket size, recent deals) is about 8 hours of analyst work per mandate, before any formatting. We will validate this figure in interviews with advisers.
- **Money.** The alternative to manual work is a professional database. These are expensive: PitchBook does not publish its prices, but third-party reports put a single-user licence at roughly **USD 12,000 to 30,000 per year** ([Failory](https://www.failory.com/blog/pitchbook-pricing); [Costbench, citing Vendr data](https://costbench.com/software/financial-data-terminals/pitchbook/)). These are estimates from user reports, not official prices. For a small advisory boutique, this is a large fixed cost.
- **Errors and missed opportunities.** A list built from memory is biased towards the funds the adviser already knows. A good fund can be forgotten, and a fund that is clearly too small or too large for the deal can be contacted by mistake. Each wrong call wastes time on both sides and can damage the adviser's credibility.
- **Risk.** Fund criteria change every time a new fund is raised. A spreadsheet built last year is quickly out of date, and nobody is responsible for keeping it current.

### In one sentence

> Finding the right private equity funds for a deal is a slow, manual and memory-based task. The professional tools that could help are priced for large banks, not for the small advisers and companies that need them most.

---

## 3. Users and market

### Target users

| User | What they need | How they use Friedland |
|---|---|---|
| **M&A advisory boutiques** (main target) | A fast, defensible long list of investors for each mandate | Describe the deal, get a ranked list, preview the client banners, export the shortlist to Excel |
| **Corporate finance teams of audit and accounting networks** | The same, across many small mandates | Same workflow, used by several team members |
| **Regional banks** (corporate and M&A desks) | Introduce their SME clients to the right funds | Screen funds when a client asks about opening its capital |
| **CFOs and owners of SMEs / ETIs** (secondary) | Understand which investors could be interested before hiring an adviser | Self-service first look at the market |

### Who pays

The **advisory firm** pays, as a business tool, because it saves analyst time on every mandate. Company owners are a secondary, lower-price segment. Pricing is covered in Section 7.

### Size of the market

We show the market from two sides: the companies that need financing, and the investors they need to find.

- **Demand side.** France had **172,600 SMEs (PME)** in 2022 ([INSEE, "Le tissu productif français par catégorie d'entreprises en 2022", Insee Focus no. 343, December 2024](https://www.insee.fr/fr/statistiques/8290682)) and about **5,600 mid-sized companies (ETI)** in 2020 ([INSEE, "Entreprises de taille intermédiaire"](https://www.insee.fr/fr/statistiques/6666961)). These are the companies that open their capital to PE funds.
- **Activity.** French private equity funds invested **about EUR 26 billion** in 2024 (excluding infrastructure) and raised **EUR 38.9 billion** of new money ([France Invest and Grant Thornton, activity study 2024, press release, March 2025](https://franceinvest.eu/wp-content/uploads/2025/03/CP-France-Invest-Etude-dactivite-du-capital-investissement-francais-en-2024.pdf)). Each investment is a deal where someone had to find the right investor.
- **Supply side.** More than **460 management companies** are members of France Invest ([France Invest, 2025](https://www.franceinvest.eu/en/?p=145359)). No adviser can track all of them by memory.

*We do not claim a precise market size in euros.* Our serviceable market is the number of French advisory firms and corporate finance teams working on small and mid-sized deals. We have not found a reliable public count of these firms. Measuring it is one of our next steps (Section 7).

### Alternatives and competitors

| Alternative | Strengths | Weaknesses for our users |
|---|---|---|
| **Manual research + Excel** (today's default) | Free, flexible | Slow, depends on memory, quickly out of date, no ranking |
| **Global databases** (PitchBook, Preqin, Mergermarket) | Very large coverage, deal history | Expensive (see above), built for large banks and global funds, not focused on French small and mid-cap deals, no "fit score" for a specific deal |
| **French deal news services** (e.g. CFNEWS) | Good coverage of French deals | News and data, not a matching tool: the adviser still builds the list |
| **Generic AI chatbots** | Free, quick answers | Can invent funds or criteria, no sources, results cannot be checked |

**Why Friedland is different:**

1. **It answers the exact question.** The adviser enters one deal and gets a ranked list with a score out of 100, instead of a database to search.
2. **It is built on public, sourced data.** Fund criteria, tickets and portfolios come mainly from the funds’ own websites, the France Invest directory and AMF records. Each figure keeps its source link and collection date.
3. **It explains its ranking.** Each score shows which criteria passed or failed, so the adviser can defend the list in front of a client.
4. **It prepares the client deliverable.** It previews each fund banner in the “discussion materials” format and exports the shortlist to Excel; a PowerPoint export is in development.
5. **It is focused on France and on small and mid-sized deals**, where the global databases are weakest and the users have the smallest budgets.

---

## 6. SDG 9 contribution

### The goal

UN Sustainable Development Goal 9 is about *Industry, Innovation and Infrastructure*. Its **target 9.3** asks countries to increase the access of small-scale industrial and other enterprises to financial services and their integration into value chains and markets ([United Nations, SDG 9](https://sdgs.un.org/goals/goal9)).

### Our position

Financial software is infrastructure. Before a small company can raise equity, someone has to connect it with the right investor. Today that connection depends on expensive databases and personal networks. Friedland makes this step **more accessible, more transparent and more reliable**:

1. **Access for smaller players.** A small advisory boutique, a regional bank or an SME owner can get a first, structured view of the right funds without paying for a global database licence. This narrows the gap between large investment banks and small advisers, and so between large companies and small ones.
2. **Transparency built on public data.** Fund criteria in Friedland come mainly from public sources (the funds’ websites, the France Invest directory, AMF records). Each figure keeps its source link and collection date, so any user can check where a number comes from.
3. **More reliable infrastructure.** A ranking that follows explicit rules, and is checked by automated tests, is more consistent than a list built from memory. Two advisers entering the same deal get the same answer, with the same explanation.
4. **Better matching, less waste.** When an SME is introduced to funds that really invest in its size, sector and type of deal, fewer processes fail for avoidable reasons. More good companies reach the capital they need to invest, hire and grow, which is the industrial side of SDG 9.

### Honest limits

We prefer a modest, well-argued claim to an inflated one:

- **Friedland does not create capital.** It helps companies and advisers find existing investors faster. Whether a deal happens still depends on the company and the fund.
- **Coverage is partial.** The current database covers 153 investment strategies (145 screened) of French and European funds. Some data is still missing: for example, many strategies do not yet have a published ticket size. Missing data is shown as missing, never invented.
- **France only, for now.** Target 9.3 puts special emphasis on developing countries. Our MVP only covers the French market, so our contribution there is indirect for now.
- **Public data can be out of date.** Funds update their websites irregularly. We show the collection date of every figure so users know how fresh it is.
- **AI is used carefully.** AI only helps with tasks such as classifying a portfolio company's sector or writing a one-line description. These outputs are flagged as AI-generated in the data. The ranking itself follows fixed rules, not an AI's opinion.

### In one sentence

> Friedland turns scattered public information about private equity funds into a shared, transparent and checkable tool. It gives small advisers and SMEs access to investor matching that until now was mostly available to large banks.
