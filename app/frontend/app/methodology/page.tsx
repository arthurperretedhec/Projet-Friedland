import Link from "next/link";
import type { Metadata } from "next";

import { SiteHeader } from "@/components/SiteHeader";
import {
  CONFIDENCE_LEVELS,
  CRITERIA_TOTAL,
  FILTERS,
  MISSING_DATA_SHARE,
  SCORED_CRITERIA,
} from "@/lib/methodology";
import { TIER_LABELS, TIER_THRESHOLDS, type Tier } from "@/lib/score";

// "Tier 1 · contact first" -> "Contact first": the action shown in the ranking, kept in one place.
const action = (tier: Tier) => {
  const a = TIER_LABELS[tier].split(" · ")[1] ?? TIER_LABELS[tier];
  return a.charAt(0).toUpperCase() + a.slice(1);
};

export const metadata: Metadata = {
  title: "Methodology | Friedland",
  description: "How Friedland ranks French private equity firms: sourced data, eliminatory filters, a 100-point score and a confidence level.",
};

const figures = [
  { value: "112", label: "French PE firms" },
  { value: "153", label: "Investment strategies" },
  { value: String(CRITERIA_TOTAL), label: "Criteria per fund" },
] as const;

const process = [
  { title: "Collect", text: "112 firms and 153 strategies, each figure stored with its source link and collection date." },
  { title: "Filter", text: `${FILTERS.length} eliminatory gates: ${FILTERS.join(", ").toLowerCase()}. One failed gate rules the fund out.` },
  { title: "Score", text: `${SCORED_CRITERIA.length} weighted criteria add up to 100 points, each with the reason for its points.` },
  { title: "Prioritise", text: "Funds are grouped into three tiers and each one carries a confidence level." },
] as const;

const tiers = [
  { tier: 1, range: `${TIER_THRESHOLDS.tier1} and above`, text: "Strong fit on the criteria that matter: the first calls." },
  { tier: 2, range: `${TIER_THRESHOLDS.tier2} to ${TIER_THRESHOLDS.tier1 - 1}`, text: "Credible fit with gaps to check before reaching out." },
  { tier: 3, range: `Below ${TIER_THRESHOLDS.tier2}`, text: "Eligible but partial fit: worth a look for a wider process." },
] as const;

const comparison = [
  { topic: "Time", manual: "Hours of research across dozens of websites", friedland: "A ranked longlist in a few minutes" },
  { topic: "Rationale", manual: "Implicit judgement, hard to defend", friedland: "Points per criterion, each one explained" },
  { topic: "Sources", manual: "Paid databases your client cannot check", friedland: "Public sources, with link and date" },
  { topic: "Missing data", manual: "Ignored or guessed", friedland: "Neutral rule and a visible confidence level" },
] as const;

const sections = [
  { id: "process", label: "Process" },
  { id: "score", label: "Score" },
  { id: "confidence", label: "Confidence" },
  { id: "tiers", label: "Tiers" },
  { id: "sources", label: "Sources" },
  { id: "why", label: "Why Friedland" },
] as const;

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
                  A transparent score, <span className="italic">built on verifiable data.</span>
                </h1>
                <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85">
                  Every ranking can be traced back to its criteria and its sources, so the buyer list you
                  present can be defended line by line.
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
            {/* 1. Process */}
            <section aria-labelledby="process" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="process" eyebrow="The process" title="From deal to shortlist" />
              <ol className="mt-10 grid gap-8 sm:grid-cols-2 xl:grid-cols-4">
                {process.map((step, i) => (
                  <li key={step.title} className="border-t-2 border-[var(--accent)] pt-5">
                    <p className="text-sm font-medium tracking-[0.18em] text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</p>
                    <h3 className="mt-2 text-xl font-medium tracking-wide text-[var(--heading)]">{step.title}</h3>
                    <p className="mt-3 leading-relaxed text-[var(--muted)]">{step.text}</p>
                  </li>
                ))}
              </ol>
            </section>

            {/* 2. Score */}
            <section aria-labelledby="score" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="score" eyebrow="The score" title="100 points, five criteria" />
              <p className="mt-6 max-w-3xl text-lg leading-relaxed text-[var(--heading)]">
                Filters decide who is eligible. Points decide who fits best.
              </p>
              <p className="mt-3 max-w-3xl leading-relaxed text-[var(--muted)]">
                A fund must pass the {FILTERS.length} filters ({FILTERS.join(", ").toLowerCase()}). It then earns
                points on five criteria, weighted by how much they matter to a buyer&apos;s fit.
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
              <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
                {SCORED_CRITERIA.map((c, i) => (
                  <li key={c.label}>
                    <div className="flex items-center gap-2">
                      <span aria-hidden="true" className={`h-3 w-3 ${SEGMENT_SHADES[i]}`} />
                      <h3 className="font-medium text-[var(--heading)]">{c.label}</h3>
                      <span className="ml-auto text-sm text-[var(--muted)] lg:ml-0">{c.weight} pts</span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{c.rule}</p>
                  </li>
                ))}
              </ul>
            </section>

            {/* 3. Confidence */}
            <section aria-labelledby="confidence" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="confidence" eyebrow="Missing data" title="Never penalised, never hidden" />
              <div className="mt-10 grid gap-8 lg:grid-cols-2">
                <div className="bg-[var(--surface-2)] p-8">
                  <p className="text-5xl font-light text-[var(--heading)]">{MISSING_DATA_SHARE * 100}%</p>
                  <h3 className="mt-3 text-xl font-medium text-[var(--heading)]">A neutral rule</h3>
                  <p className="mt-3 leading-relaxed text-[var(--muted)]">
                    When a fund does not publish the data for a criterion, it gets half of that criterion&apos;s
                    points: neither a penalty nor a reward. A fund is never ruled out for a gap in its data.
                  </p>
                </div>
                <div className="border border-[var(--border)] p-8">
                  <p className="text-5xl font-light text-[var(--heading)]">x / {CRITERIA_TOTAL}</p>
                  <h3 className="mt-3 text-xl font-medium text-[var(--heading)]">A visible confidence level</h3>
                  <p className="mt-3 leading-relaxed text-[var(--muted)]">
                    Each fund shows how many of its {CRITERIA_TOTAL} criteria rest on published data.
                  </p>
                  <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-[var(--border)] pt-5">
                    {CONFIDENCE_LEVELS.map((c) => (
                      <div key={c.level}>
                        <dt className="font-medium text-[var(--heading)]">{c.level}</dt>
                        <dd className="mt-1 text-sm text-[var(--muted)]">{c.missing}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </section>

            {/* 4. Tiers */}
            <section aria-labelledby="tiers" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="tiers" eyebrow="Prioritisation" title="Three tiers, one action each" />
              <ul className="mt-10 grid gap-6 md:grid-cols-3">
                {tiers.map((t) => (
                  <li key={t.tier} className={`p-8 ${t.tier === 1 ? "bg-[var(--accent)] text-white" : "border border-[var(--border-strong)]"}`}>
                    <p className={`label-caps ${t.tier === 1 ? "!text-white/75" : ""}`}>Tier {t.tier}</p>
                    <p className={`mt-4 text-4xl font-light ${t.tier === 1 ? "text-white" : "text-[var(--heading)]"}`}>{t.range}</p>
                    <h3 className={`mt-4 text-xl font-medium ${t.tier === 1 ? "!text-white" : "text-[var(--heading)]"}`}>{action(t.tier)}</h3>
                    <p className={`mt-2 leading-relaxed ${t.tier === 1 ? "text-white/85" : "text-[var(--muted)]"}`}>{t.text}</p>
                  </li>
                ))}
              </ul>
            </section>

            {/* 5. Sources */}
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
                    Each row keeps its source link and collection date (November 2026). AI-written descriptions
                    are labelled as such.
                  </p>
                </div>
              </div>
            </section>

            {/* 6. Why Friedland */}
            <section aria-labelledby="why" className="scroll-mt-24 py-14 sm:py-16">
              <SectionTitle id="why" eyebrow="Why Friedland" title="A longlist you can defend" />
              {/* Phone: one block per topic, so the Friedland column is never cut off. */}
              <dl className="mt-10 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:hidden">
                {comparison.map((row) => (
                  <div key={row.topic} className="py-4">
                    <dt className="font-medium text-[var(--heading)]">{row.topic}</dt>
                    <dd className="mt-2 text-sm text-[var(--muted)]"><span className="label-caps !text-[var(--muted)]">Manual</span> · {row.manual}</dd>
                    <dd className="mt-1 text-sm text-[var(--heading)]"><span className="label-caps">Friedland</span> · {row.friedland}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-10 hidden sm:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b-2 border-[var(--heading)]">
                      <th scope="col" className="w-1/5 py-3 pr-4"><span className="sr-only">Topic</span></th>
                      <th scope="col" className="label-caps py-3 pr-4 !text-[var(--muted)]">Manual longlist</th>
                      <th scope="col" className="label-caps py-3">Friedland</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((row) => (
                      <tr key={row.topic} className="border-b border-[var(--border)]">
                        <th scope="row" className="py-4 pr-4 font-medium text-[var(--heading)]">{row.topic}</th>
                        <td className="py-4 pr-4 text-[var(--muted)]">{row.manual}</td>
                        <td className="py-4 text-[var(--heading)]">{row.friedland}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-12 border-l-2 border-[var(--accent)] pl-6">
                <h3 className="font-medium text-[var(--heading)]">Scope and limits</h3>
                <ul className="mt-3 space-y-1 text-[var(--muted)]">
                  <li>French private equity firms and financial buyers only; strategic buyers are out of scope.</li>
                  <li>Data collected and checked by hand, not refreshed automatically.</li>
                  <li>Weights and thresholds are set by the team and reviewed as the database grows.</li>
                </ul>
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
