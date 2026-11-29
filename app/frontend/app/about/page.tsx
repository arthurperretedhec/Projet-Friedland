import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About us | Friedland",
  description: "Founded in 2026: meet the six founders of Friedland Buyer Screening.",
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
    focus: "Project team",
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
            <p className="label-caps !text-white/70">Founded in 2026 · EDHEC Business School</p>
            <h1 className="mt-5 max-w-4xl text-[clamp(2.5rem,5vw,5.25rem)] font-light leading-[1.08] tracking-[0.015em] !text-white">
              Making financial buyer screening <span className="italic">more intelligent.</span>
            </h1>
            <div className="mt-10 grid gap-8 border-t border-white/25 pt-8 md:grid-cols-[1.2fr_0.8fr]">
              <p className="max-w-3xl text-lg leading-relaxed text-white/85">
                Founded in 2026, Friedland is a buyer screening platform created to help M&amp;A teams identify,
                evaluate and prioritise the most relevant financial investors for each transaction.
                By combining investment criteria, sector expertise and transparent scoring, we turn
                fragmented market research into actionable, presentation-ready buyer shortlists.
              </p>
              <div className="flex items-start gap-8 md:justify-end">
                <div>
                  <p className="text-4xl font-light text-white">06</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.14em] text-white/65">Team members</p>
                </div>
                <div>
                  <p className="text-4xl font-light text-white">2026</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.14em] text-white/65">Year founded</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-6 py-14 sm:px-10 sm:py-20" aria-labelledby="team-heading">
          <p className="label-caps">Our team</p>
          <h2 id="team-heading" className="display-light rule-blue mt-3 text-4xl sm:text-5xl">Meet the founders</h2>
          <p className="mt-6 max-w-3xl leading-relaxed text-[var(--muted)]">
            Built by six EDHEC students with a shared ambition: bring greater clarity, efficiency and
            analytical rigour to the way M&amp;A teams identify potential financial buyers.
            Together, we combine financial research, data engineering, scoring methodology and product design.
          </p>

          <div className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((member, index) => (
              <article key={member.github} className="group border-t border-[var(--border-strong)] pt-5">
                <div className="relative aspect-[4/3] overflow-hidden bg-[var(--surface-2)]">
                  <Image
                    src={member.portrait}
                    alt={`Portrait supplied for ${member.name}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-center transition duration-300 group-hover:scale-[1.035]"
                  />
                  <span className="absolute bottom-3 left-4 bg-white/90 px-2 py-1 text-xs font-medium tracking-[0.18em] text-[var(--heading)]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="flex flex-wrap items-start justify-between gap-2 pt-5">
                  <div>
                    <h3 className="text-xl font-medium tracking-wide text-[var(--heading)]">{member.name}</h3>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.10em] text-[var(--accent)]">Co-founder</p>
                    <p className="mt-2 text-sm text-[var(--muted)]">{member.focus}</p>
                  </div>
                  <a href={member.github} target="_blank" rel="noopener noreferrer" className="link-cta mt-1 shrink-0">
                    GitHub ↗
                    <span className="sr-only"> profile of {member.name}</span>
                  </a>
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
