import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ScoreBreakdown } from "@/components/ScoreBreakdown";
import { SiteHeader } from "@/components/SiteHeader";
import {
  CONFIDENCE_LEVELS,
  CRITERIA_TOTAL,
  DATABASE,
  EXAMPLE_DEAL,
  EXAMPLE_FUND,
  GATES,
  groupWeight,
  MISSING_DATA_SHARE,
  NAF_BONUS,
  NOT_COUNTED,
  SCORED_CRITERIA,
  TIE_BREAKS,
  WEIGHT_GROUPS,
} from "@/lib/methodology";
import { TIER_LABELS, TIER_THRESHOLDS, type Tier } from "@/lib/score";

export const metadata: Metadata = {
  title: "Methodology | Friedland",
  description:
    "How to read a Friedland longlist: who is ruled out, what weighs most in the score, how to read a tier and a confidence level, and what the tool cannot know.",
};

// "Tier 1 · contact first" -> "Contact first": the action shown in the ranking, kept in one place.
const action = (tier: Tier) => {
  const a = TIER_LABELS[tier].split(" · ")[1] ?? TIER_LABELS[tier];
  return a.charAt(0).toUpperCase() + a.slice(1);
};

const figures = [
  { value: String(DATABASE.firms), label: "French PE firms" },
  { value: String(DATABASE.strategies), label: "Investment strategies" },
  { value: "0", label: "Paid databases" },
] as const;

const sections = [
  { id: "glance", label: "At a glance" },
  { id: "filters", label: "Who is ruled out" },
  { id: "weights", label: "What weighs most" },
  { id: "reading", label: "Reading a result" },
  { id: "limits", label: "What it cannot know" },
  { id: "sources", label: "Sources" },
  { id: "details", label: "Detailed rules" },
] as const;

const funnel = [
  { label: "Strategies screened", value: EXAMPLE_DEAL.screened, tone: "bg-[var(--navy)]" },
  { label: "Ruled out by a filter", value: EXAMPLE_DEAL.ruledOut, tone: "bg-[var(--tier3-bar)]" },
  { label: "Eligible strategies", value: EXAMPLE_DEAL.passed, tone: "bg-[var(--tier2-bar)]" },
  { label: "Firms ranked (best strategy each)", value: EXAMPLE_DEAL.firms, tone: "bg-[var(--tier2-bar)]" },
  { label: "Tier 1 · contact first", value: EXAMPLE_DEAL.tiers[1], tone: "bg-[var(--accent)]" },
] as const;

const tiers = [
  { tier: 1 as Tier, range: `${TIER_THRESHOLDS.tier1}+` },
  { tier: 2 as Tier, range: `${TIER_THRESHOLDS.tier2}–${TIER_THRESHOLDS.tier1 - 1}` },
  { tier: 3 as Tier, range: `< ${TIER_THRESHOLDS.tier2}` },
] as const;

const TIER_TONE: Record<Tier, string> = {
  1: "bg-[var(--tier1-bg)] text-[var(--tier1-text)]",
  2: "bg-[var(--tier2-bg)] text-[var(--tier2-text)]",
  3: "bg-[var(--tier3-bg)] text-[var(--tier3-text)]",
};

// Shades of the brand aubergine for the five score segments, darkest = heaviest weight.
const SEGMENT_SHADES = ["bg-[#49004b]", "bg-[#6d2a6f]", "bg-[#8f5491]", "bg-[#b083b2]", "bg-[#cfb3d0]"] as const;

function SectionTitle({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <>
      <p className="label-caps">{eyebrow}</p>
      <h2 id={id} className="display-light rule-blue mt-3 text-3xl sm:text-4xl">{title}</h2>
    </>
  );
}

function Callout({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-medium text-white">
        {n}
      </span>
      <div>
        <h3 className="font-medium text-[var(--heading)]">{title}</h3>
        <div className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{children}</div>
      </div>
    </li>
  );
}

function Detail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-b border-[var(--border)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-medium text-[var(--heading)] hover:text-[var(--accent)] [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="text-xl font-light text-[var(--accent)] transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="pb-6 text-sm leading-relaxed text-[var(--muted)]">{children}</div>
    </details>
  );
}

export default function MethodologyPage() {
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader current="methodology" />

      <main>
        <section className="bg-[var(--navy)] text-white">
          <div className="mx-auto max-w-[1440px] px-6 py-14 sm:px-10 sm:py-16">
            <p className="label-caps !text-white/70">Methodology</p>
            <div className="mt-5 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
              <div>
                <h1 className="max-w-3xl text-[clamp(2.4rem,4.6vw,4.5rem)] font-light leading-[1.08] tracking-[0.015em] !text-white">
                  How to read <span className="italic">a Friedland longlist.</span>
                </h1>
                <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85">
                  Friedland ranks French private equity firms as financial buyers for your deal, from what the firms
                  publish themselves. Here is who is ruled out, what weighs most, and what the tool cannot know.
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-6 border-t border-white/25 pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
                {figures.map((f) => (
                  <div key={f.label}>
                    <dt className="sr-only">{f.label}</dt>
                    <dd className="text-4xl font-light text-white">{f.value}</dd>
                    <dd className="mt-1 text-xs uppercase tracking-[0.14em] text-white/65">{f.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-[1440px] gap-12 px-6 sm:px-10 lg:grid-cols-[180px_1fr]">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-28 pt-16">
              <p className="label-caps">On this page</p>
              <ul className="mt-4 space-y-3 border-l border-[var(--border)]">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="-ml-px block border-l-2 border-transparent pl-4 text-sm text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--heading)]">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <div className="min-w-0 divide-y divide-[var(--border)]">
            {/* 1. At a glance: the funnel of one real screening */}
            <section aria-labelledby="glance" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="glance" eyebrow="At a glance" title="Filter, score, prioritise" />
              <p className="mt-6 max-w-3xl text-lg leading-relaxed text-[var(--heading)]">
                Filters decide who can do the deal. Points decide who fits best. Tiers tell you whom to call first.
              </p>
              <figure className="mt-10" data-testid="funnel">
                <figcaption className="label-caps !text-[var(--muted)]">Example · {EXAMPLE_DEAL.label}</figcaption>
                <ul className="mt-5 space-y-3">
                  {funnel.map((row) => (
                    <li key={row.label} className="grid grid-cols-[3.5rem_1fr] items-center gap-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_16rem]">
                      <span className="text-right text-2xl font-light tabular-nums text-[var(--heading)]">{row.value}</span>
                      <span className="h-3 bg-[var(--surface-2)]">
                        <span className={`block h-full ${row.tone}`} style={{ width: `${(row.value / EXAMPLE_DEAL.screened) * 100}%` }} />
                      </span>
                      <span className="col-start-2 text-sm text-[var(--muted)] sm:col-start-3">{row.label}</span>
                    </li>
                  ))}
                </ul>
              </figure>
            </section>

            {/* 2. Who is ruled out */}
            <section aria-labelledby="filters" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="filters" eyebrow="Eligibility" title="Who is ruled out" />
              <p className="mt-6 max-w-3xl leading-relaxed text-[var(--muted)]">
                Three questions, no points. One &ldquo;no&rdquo; rules the fund out, and the ranking says which one.
              </p>
              <ol className="mt-10 grid gap-6 md:grid-cols-3">
                {GATES.map((g, i) => (
                  <li key={g.title} className="border-t-2 border-[var(--accent)] pt-5">
                    <p className="text-sm font-medium tracking-[0.18em] text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</p>
                    <h3 className="mt-2 text-xl font-medium text-[var(--heading)]">{g.title}</h3>
                    <p className="mt-3 leading-relaxed text-[var(--muted)]">{g.text}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-10 grid gap-4 md:grid-cols-2">
                <p className="bg-[var(--surface-2)] p-5 text-sm leading-relaxed text-[var(--heading)]">
                  <span className="font-medium">A gap never rules a fund out.</span> If a fund does not publish its
                  ticket or its deal types, it stays in, and its confidence level shows the gap.
                </p>
                <p className="bg-[var(--surface-2)] p-5 text-sm leading-relaxed text-[var(--heading)]">
                  <span className="font-medium">{DATABASE.setAside} strategies are set aside</span> after a manual
                  review, before any screening: of the {DATABASE.strategies} in the base, {DATABASE.strategies - DATABASE.setAside} are screened.
                </p>
              </div>
            </section>

            {/* 3. What weighs most */}
            <section aria-labelledby="weights" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="weights" eyebrow="The score" title="What weighs most" />
              <p className="mt-6 max-w-3xl leading-relaxed text-[var(--muted)]">
                Eligible funds earn up to 100 points. The weights answer three questions, in this order.
              </p>
              <div className="mt-10" role="img" aria-label={`Score weights: ${SCORED_CRITERIA.map((c) => `${c.label} ${c.weight}`).join(", ")} points`}>
                <div className="flex h-14 w-full overflow-hidden">
                  {SCORED_CRITERIA.map((c, i) => (
                    <div key={c.label} className={`${SEGMENT_SHADES[i]} flex items-center justify-center border-r-2 border-white last:border-r-0`} style={{ width: `${c.weight}%` }}>
                      <span className={`text-lg font-light ${i < 3 ? "text-white" : "text-[var(--heading)]"}`}>{c.weight}</span>
                    </div>
                  ))}
                </div>
              </div>
              <ul className="mt-8 grid gap-8 md:grid-cols-3">
                {WEIGHT_GROUPS.map((g) => (
                  <li key={g.question}>
                    <p className="text-3xl font-light text-[var(--heading)]">
                      {groupWeight(g)} <span className="text-base text-[var(--muted)]">pts</span>
                    </p>
                    <h3 className="mt-2 font-medium text-[var(--heading)]">{g.question}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--muted)]">
                      {g.criteria.map((i) => (
                        <span key={i} className="inline-flex items-center gap-1.5">
                          <span aria-hidden="true" className={`h-2.5 w-2.5 ${SEGMENT_SHADES[i]}`} />
                          {SCORED_CRITERIA[i].label} {SCORED_CRITERIA[i].weight}
                        </span>
                      ))}
                    </p>
                    <p className="mt-1 text-sm text-[var(--muted)]">{g.note}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-10 border-l-2 border-[var(--accent)] pl-5 leading-relaxed text-[var(--heading)]">
                <span className="font-medium">Bonus · proven experience, up to +{NAF_BONUS.cap}.</span>{" "}
                <span className="text-[var(--muted)]">
                  When you confirm the target&apos;s activity code (NAF), funds that hold companies with the same activity
                  earn extra points. The score stays capped at 100.
                </span>
              </p>
            </section>

            {/* 4. Reading a result */}
            <section aria-labelledby="reading" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="reading" eyebrow="Reading a result" title="Score, tier, confidence" />
              <div className="mt-10 grid gap-10 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] xl:items-start">
                <figure data-testid="example-fund" className="border border-[var(--border-strong)] p-6 shadow-sm">
                  <figcaption className="label-caps !text-[var(--muted)]">A row of the example ranking</figcaption>
                  <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-lg font-medium text-[var(--heading)]">{EXAMPLE_FUND.firm}</p>
                      <p className="text-sm text-[var(--muted)]">{EXAMPLE_FUND.strategy}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-xs text-white">1</span>
                      <span className="text-4xl font-light tabular-nums text-[var(--heading)]">{EXAMPLE_FUND.score}</span>
                      <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-xs text-white">2</span>
                      <span className={`rounded-sm px-2 py-1 text-xs font-bold tracking-wide ${TIER_TONE[1]}`}>T1</span>
                    </div>
                  </div>
                  <div className="mt-5">
                    <ScoreBreakdown criteria={[...EXAMPLE_FUND.criteria]} />
                  </div>
                  <p className="mt-3 flex items-center gap-3 border-t border-[var(--border)] pt-4 text-sm text-[var(--heading)]">
                    <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-xs text-white">3</span>
                    Confidence: <span className="font-medium">High</span>
                    <span className="text-[var(--muted)]">· {EXAMPLE_FUND.known} of {CRITERIA_TOTAL} criteria published</span>
                  </p>
                </figure>

                <ol className="space-y-6">
                  <Callout n={1} title="Score: the fit, out of 100">
                    Open a fund to see each criterion with its reason and its source. Here, 40 + 25 + 15 + 10 + 0: the
                    fund states no transmission speciality.
                  </Callout>
                  <Callout n={2} title="Tier: what to do with it">
                    <ul className="mt-2 space-y-1.5">
                      {tiers.map((t) => (
                        <li key={t.tier} className="flex items-center gap-2">
                          <span className={`rounded-sm px-1.5 py-0.5 text-[10px] font-bold ${TIER_TONE[t.tier]}`}>T{t.tier}</span>
                          <span className="w-14 tabular-nums">{t.range}</span>
                          <span className="text-[var(--heading)]">{action(t.tier)}</span>
                        </li>
                      ))}
                    </ul>
                  </Callout>
                  <Callout n={3} title="Confidence: how much rests on published data">
                    Out of {CRITERIA_TOTAL} criteria. A criterion the fund does not publish earns {MISSING_DATA_SHARE * 100}% of
                    its points: neither a penalty nor a reward, but worth checking before the call.
                  </Callout>
                </ol>
              </div>

              <div className="mt-12 bg-[var(--accent)] p-8 text-white">
                <p className="label-caps !text-white/70">Reading rule</p>
                <p className="mt-3 text-2xl font-light !text-white">Close scores are equivalent.</p>
                <p className="mt-3 max-w-3xl leading-relaxed text-white/85">
                  In this example, {EXAMPLE_DEAL.tie.firms} firms share a score of {EXAMPLE_DEAL.tie.score}. Within a tier,
                  compare the reasons and the confidence, not a few points of difference: the order between close funds
                  is not a recommendation.
                </p>
              </div>
            </section>

            {/* 5. What it cannot know */}
            <section aria-labelledby="limits" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="limits" eyebrow="Honest limits" title="What the tool cannot know" />
              <p className="mt-6 max-w-3xl text-lg leading-relaxed text-[var(--heading)]">
                A first longlist, based on published criteria and collected portfolios. Not taken into account:
              </p>
              <ul className="mt-8 grid gap-6 md:grid-cols-3">
                {NOT_COUNTED.map((n) => (
                  <li key={n.title} className="border border-dashed border-[var(--border-strong)] p-6">
                    <h3 className="font-medium text-[var(--heading)]">{n.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{n.text}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-8 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">
                Financial buyers only: strategic buyers are out of scope. Data collected and checked by hand in November
                2026, not refreshed automatically.
              </p>
            </section>

            {/* 6. Sources */}
            <section aria-labelledby="sources" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="sources" eyebrow="Traceability" title="Sources your client can check" />
              <div className="mt-10 grid gap-10 md:grid-cols-3">
                <div>
                  <h3 className="font-medium text-[var(--heading)]">What we use</h3>
                  <p className="mt-2 leading-relaxed text-[var(--muted)]">
                    The firms&apos; own websites and press releases, the France Invest directory and the AMF register.
                  </p>
                </div>
                <div>
                  <h3 className="font-medium text-[var(--heading)]">What we do not use</h3>
                  <p className="mt-2 leading-relaxed text-[var(--muted)]">
                    No PitchBook, Capital IQ or Mergermarket: every figure can be checked without a subscription.
                  </p>
                </div>
                <div>
                  <h3 className="font-medium text-[var(--heading)]">How it is recorded</h3>
                  <p className="mt-2 leading-relaxed text-[var(--muted)]">
                    Each row keeps its source link and collection date. AI-written descriptions are labelled as such.
                  </p>
                </div>
              </div>
            </section>

            {/* 7. Detailed rules, folded: for those who want the exact points */}
            <section aria-labelledby="details" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="details" eyebrow="For the detail" title="Detailed rules" />
              <p className="mt-6 max-w-3xl leading-relaxed text-[var(--muted)]">
                The exact rules behind each point, for a client or a colleague who asks.
              </p>
              <div className="mt-8 border-t border-[var(--border)]">
                <Detail title="Points per criterion">
                  <ul className="space-y-2">
                    {SCORED_CRITERIA.map((c) => (
                      <li key={c.label}>
                        <span className="font-medium text-[var(--heading)]">{c.label} · {c.weight} pts.</span> {c.rule}
                      </li>
                    ))}
                  </ul>
                </Detail>
                <Detail title="Missing data and confidence level">
                  <p>
                    A criterion whose data is not published earns {MISSING_DATA_SHARE * 100}% of its points. The confidence
                    level counts the {CRITERIA_TOTAL} criteria (4 filters and 5 scored) whose data is published:
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
                    {CONFIDENCE_LEVELS.map((c) => (
                      <li key={c.level}><span className="font-medium text-[var(--heading)]">{c.level}</span> · {c.missing}</li>
                    ))}
                  </ul>
                </Detail>
                <Detail title="Equal scores">
                  <p>Funds with the same score are ordered by:</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    {TIE_BREAKS.map((t) => <li key={t}>{t}</li>)}
                  </ol>
                  <p className="mt-2">Each firm appears once, with its best strategy.</p>
                </Detail>
                <Detail title={`Proven experience bonus (up to +${NAF_BONUS.cap})`}>
                  <p>
                    Each holding of the fund compares its NAF code with the target&apos;s, at the closest level. Points add up
                    to {NAF_BONUS.cap}; holding-company codes are ignored.
                  </p>
                  <ul className="mt-2 space-y-1">
                    {NAF_BONUS.levels.map((l) => (
                      <li key={l.level}><span className="font-medium text-[var(--heading)]">+{l.points}</span> · {l.level}</li>
                    ))}
                  </ul>
                </Detail>
              </div>
            </section>
          </div>
        </div>

        <section className="border-t border-[var(--border)] bg-[var(--surface-2)]">
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 px-6 py-12 sm:flex-row sm:items-center sm:px-10">
            <div>
              <p className="label-caps">Put it to work</p>
              <h2 className="display-light mt-3 text-3xl">Rank the buyers for your deal.</h2>
            </div>
            <Link href="/" className="btn-primary bracket self-start">Run a screening →</Link>
          </div>
        </section>
      </main>
      <footer className="bg-[var(--navy)] px-6 py-7 text-sm text-white/70 sm:px-10">
        <div className="mx-auto max-w-[1440px]">Friedland · Founded in 2026 · An EDHEC Business School project</div>
      </footer>
    </div>
  );
}
