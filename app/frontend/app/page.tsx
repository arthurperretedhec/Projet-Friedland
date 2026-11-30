import { HealthStatus } from "@/components/HealthStatus";
import { ScreeningApp } from "@/components/ScreeningApp";
import { SiteHeader } from "@/components/SiteHeader";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader current="screening" />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-10 sm:px-10">
        <section className="mb-10 max-w-4xl">
          <p className="label-caps">Sell-side · financial buyers</p>
          <h2 className="display-light rule-blue mt-3 text-[clamp(2.25rem,5vw,4rem)]">Find the right financial partners</h2>
          <p className="mt-6 max-w-2xl text-base leading-relaxed">
            Describe the target: funds are filtered, scored and ranked. Pick the ones that go into the discussion
            materials and preview their banner.
          </p>
        </section>
        <ScreeningApp />
      </main>

      <footer className="bg-[var(--navy)] text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-start justify-between gap-6 px-6 py-8 text-sm sm:px-10">
          <div>
            <p className="tracking-[0.18em] uppercase">Friedland</p>
            <p className="mt-1 text-white/70">EDHEC course project · public data, sources on every row</p>
          </div>
          <details className="text-xs text-white/70">
            <summary className="cursor-pointer">Technical diagnostics</summary>
            <div className="mt-2 max-w-md bg-white text-[var(--foreground)]">
              <HealthStatus />
            </div>
          </details>
        </div>
      </footer>
    </div>
  );
}
