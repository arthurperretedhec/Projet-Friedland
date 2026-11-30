import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { SocialLinks } from "@/components/SocialLinks";

export const metadata: Metadata = {
  title: "About us | Friedland",
  description: "Friedland ranks French private equity firms as potential buyers for a deal, with explained scores and sourced data.",
};

// Local portraits supplied by the six founders; no remote image dependencies.
// Order intentionally follows the portraits supplied by the team.
const team = [
  {
    name: "Dhruv Trehan",
    focus: "Market research & business planning",
    portrait: "/founders/dhruv.jpg",
    position: "object-[50%_30%]",
    github: "https://github.com/dhruvtrehan333",
    linkedin: "https://www.linkedin.com/in/dhruv-trehan-786b02236/",
  },
  {
    name: "Alexandre Robin",
    focus: "Product experience & screening interface",
    portrait: "/founders/alexandre.jpg",
    position: "object-[50%_20%]",
    github: "https://github.com/Alexandrerobin30",
    linkedin: "https://www.linkedin.com/in/alexandre-robin-931364282/",
  },
  {
    name: "Simon Abitbol",
    focus: "Investor database & financial research",
    portrait: "/founders/simon.jpg",
    position: "object-[50%_20%]",
    github: "https://github.com/SimonProgramming06",
    linkedin: "https://www.linkedin.com/in/simon-abitbol-680362281/",
  },
  {
    name: "Antoine Rossignol",
    focus: "Portfolio data & sourcing",
    portrait: "/founders/antoine.jpg",
    position: "object-[50%_20%]",
    github: "https://github.com/AntoineRossignol17",
    linkedin: "https://www.linkedin.com/in/antoine-rossignol-b26b2b214/",
  },
  {
    name: "Constantin Sorel",
    focus: "Data engineering & quality assurance",
    portrait: "/founders/constantin.jpg",
    position: "object-[50%_20%]",
    github: "https://github.com/ConstantinSorel",
    linkedin: "https://www.linkedin.com/in/constantin-sorel-1b4236241/",
  },
  {
    name: "Arthur Perret",
    focus: "Scoring methodology & financial logic",
    portrait: "/founders/arthur.jpg",
    position: "object-[50%_20%]",
    github: "https://github.com/arthurperretedhec",
    linkedin: "https://www.linkedin.com/in/arthur-perret-edhec/",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader current="about" />

      <main>
        <section className="bg-[var(--navy)] text-white">
          <div className="mx-auto max-w-[1440px] px-6 py-14 sm:px-10 sm:py-16">
            <p className="label-caps !text-white/70">About Friedland</p>
            <div className="mt-5">
              <div>
                <h1 className="max-w-3xl text-[clamp(2.4rem,4.6vw,4.5rem)] font-light leading-[1.08] tracking-[0.015em] !text-white">
                  Find the right financial buyers, <span className="italic">with evidence.</span>
                </h1>
                <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85">
                  Friedland ranks French private equity firms against your deal&apos;s sector, size and geography.
                  Every score is explained and every figure is sourced, so your buyer list holds up in front of a
                  client.
                </p>
                <Link href="/methodology" className="link-cta mt-6 inline-block !text-white">
                  See the methodology →
                </Link>
              </div>
            </div>
          </div>
        </section>


        <section className="mx-auto max-w-[1440px] px-6 py-14 sm:px-10 sm:py-20" aria-labelledby="team-heading">
          <p className="label-caps">Our team</p>
          <h2 id="team-heading" className="display-light rule-blue mt-3 text-4xl sm:text-5xl">The founding team</h2>
          <p className="mt-6 max-w-3xl leading-relaxed text-[var(--muted)]">
            Six founders combining financial research, data engineering, scoring methodology and product design,
            with one aim: bring clarity and rigour to the way M&amp;A teams identify financial buyers.
          </p>

          <div className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((member) => (
              <article key={member.github} className="group border-t border-[var(--border-strong)] pt-5">
                <div className="relative aspect-[4/3] overflow-hidden bg-[var(--surface-2)]">
                  <Image
                    src={member.portrait}
                    alt={`Portrait supplied for ${member.name}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className={`object-cover ${member.position} transition duration-500 group-hover:scale-[1.035] md:grayscale md:group-hover:grayscale-0`}
                  />
                </div>
                <div className="pt-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h3 className="text-xl font-medium tracking-wide text-[var(--heading)]">{member.name}</h3>
                    <SocialLinks name={member.name} links={{ github: member.github, linkedin: member.linkedin }} />
                  </div>
                  <p className="mt-2 text-sm text-[var(--muted)]">{member.focus}</p>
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
        <div className="mx-auto max-w-[1440px]">Friedland · Founded in 2026 · An EDHEC Business School project</div>
      </footer>
    </div>
  );
}
