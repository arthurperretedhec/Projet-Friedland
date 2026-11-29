import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About us | Friedland",
  description: "Friedland Buyer Screening: who we are, what the base covers and the team behind it.",
};

// Local portraits supplied by the six founders; no remote image dependencies.
// Order intentionally follows the portraits supplied by the team.
const team = [
  {
    name: "Dhruv Trehan",
    focus: "Market research & business planning",
    portrait: "/founders/dhruv.jpg",
    github: "https://github.com/dhruvtrehan333",
  },
  {
    name: "Alexandre Robin",
    focus: "Product experience & screening interface",
    portrait: "/founders/alexandre.jpg",
    github: "https://github.com/Alexandrerobin30",
  },
  {
    name: "Simon Abitbol",
    focus: "Investor database & financial research",
    portrait: "/founders/simon.jpg",
    github: "https://github.com/SimonProgramming06",
  },
  {
    name: "Antoine Rossignol",
    focus: "Product design & data quality",
    portrait: "/founders/antoine.jpg",
    github: "https://github.com/AntoineRossignol17",
  },
  {
    name: "Constantin Sorel",
    focus: "Data engineering & quality assurance",
    portrait: "/founders/constantin.jpg",
    github: "https://github.com/ConstantinSorel",
  },
  {
    name: "Arthur Perret",
    focus: "Scoring methodology & financial logic",
    portrait: "/founders/arthur.jpg",
    github: "https://github.com/arthurperretedhec",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <Link href="/" className="flex items-center gap-3 text-[var(--heading)]" aria-label="Friedland home">
            <span className="text-xl font-medium uppercase tracking-[0.18em]">Friedland</span>
            <span aria-hidden="true" className="h-6 w-px bg-[var(--accent)]" />
            <span className="text-sm font-light uppercase tracking-[0.12em]">Buyer Screening</span>
          </Link>
          <nav aria-label="Sections" className="flex items-center gap-6">
            <Link href="/" className="label-caps !text-[var(--muted)] hover:!text-[var(--accent)]">
              New screening
            </Link>
            <span aria-current="page" className="label-caps border-b-2 border-[var(--accent)] pb-1 !text-[var(--heading)]">
              About us
            </span>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-[var(--navy)] text-white">
          <div className="mx-auto max-w-[1440px] px-6 py-16 sm:px-10 sm:py-24">
            <p className="label-caps flex items-center gap-3 !text-white/70">
              <span aria-hidden="true" className="h-px w-8 bg-white/40" />
              Sell-side buyer intelligence
              <span aria-hidden="true" className="h-px w-8 bg-white/40" />
            </p>
            <h1 className="mt-5 max-w-4xl text-[clamp(2.5rem,5vw,5.25rem)] font-light leading-[1.08] tracking-[0.015em] !text-white">
              Every credible financial buyer. <span className="italic">In minutes, not weeks.</span>
            </h1>
            <p className="mt-8 max-w-3xl text-lg leading-relaxed text-white/85">
              Friedland helps M&amp;A teams identify, evaluate and prioritise the financial investors most likely
              to bid for a French company. Published investment criteria, current portfolios and a transparent
              score are turned into presentation-ready buyer shortlists.
            </p>
            {/* Chiffres de la base au 2026-11-29 : data/funds.csv, data/strategies.csv,
                data/portfolio_extended.csv ; 9 critères = criteria_total du moteur (test_api_score.py). */}
            <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-white/25 pt-8 lg:grid-cols-4">
              {[
                ["112", "Management companies"],
                ["153", "Strategies screened"],
                ["1,000", "Portfolio companies mapped"],
                ["9", "Criteria explained in every score"],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="mt-2 text-xs uppercase tracking-[0.14em] text-white/65">{label}</dt>
                  <dd className="text-[clamp(2.25rem,3.5vw,3.25rem)] font-light leading-none tabular-nums text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-6 py-14 sm:px-10 sm:py-20" aria-labelledby="team-heading">
          <p className="label-caps">Our team</p>
          <h2 id="team-heading" className="display-light rule-blue mt-3 text-4xl sm:text-5xl">Meet the founders</h2>
          <p className="mt-6 max-w-3xl leading-relaxed text-[var(--muted)]">
            A team of six combining financial research, data engineering, scoring methodology and product
            design, with one ambition: bring clarity and analytical rigour to the way M&amp;A teams identify
            financial buyers.
          </p>

          <div className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((member) => (
              <article key={member.name} className="group border-t border-[var(--border-strong)] pt-5">
                <div className="relative aspect-[4/3] overflow-hidden bg-[var(--surface-2)]">
                  <Image
                    src={member.portrait}
                    alt={`Portrait supplied for ${member.name}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-center transition duration-300 group-hover:scale-[1.035]"
                  />
                </div>
                <div className="pt-5">
                  <h3 className="text-xl font-medium tracking-wide text-[var(--heading)]">{member.name}</h3>
                  <p className="mt-1.5 text-sm text-[var(--muted)]">{member.focus}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="border-t border-[var(--border)] bg-[var(--surface-2)]">
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 px-6 py-12 sm:flex-row sm:items-center sm:px-10">
            <div>
              <p className="label-caps">Back to the deal</p>
              <h2 className="display-light mt-3 text-3xl">Build your buyer shortlist.</h2>
            </div>
            <Link href="/" className="btn-primary bracket self-start">Start a screening →</Link>
          </div>
        </section>
      </main>
      <footer className="bg-[var(--navy)] px-6 py-7 text-sm text-white/70 sm:px-10">
        <div className="mx-auto max-w-[1440px]">Friedland · An EDHEC Business School project</div>
      </footer>
    </div>
  );
}
