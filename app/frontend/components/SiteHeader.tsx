import Link from "next/link";

import { APP_NAME } from "@/lib/site";

// One header for every page: brand on the left, the three sections on the right.
const SECTIONS = [
  { key: "screening", label: "Screening", href: "/" },
  { key: "methodology", label: "Methodology", href: "/methodology" },
  { key: "about", label: "About", href: "/about" },
] as const;

export type Section = (typeof SECTIONS)[number]["key"];

export function SiteHeader({ current }: { current: Section }) {
  // The screening page has no other h1, so the brand is its h1; the other pages carry their own.
  const Brand = current === "screening" ? "h1" : "p";
  return (
    // Collé en haut à partir de 1024 px seulement : sur mobile il défile avec la page et laisse la place au contenu.
    <header className="z-20 border-b border-[var(--border)] bg-white lg:sticky lg:top-0">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-3 sm:px-10 sm:py-5">
        <Brand className="text-[var(--heading)]">
          <Link href="/" className="flex items-center gap-3" aria-label="Friedland home">
            <span className="text-xl font-medium uppercase tracking-[0.18em]">Friedland</span>
            <span aria-hidden="true" className="h-6 w-px bg-[var(--accent)]" />
            <span className="text-sm font-light uppercase tracking-[0.12em]">Buyer Screening</span>
          </Link>
          <span className="sr-only"> · {APP_NAME}</span>
        </Brand>
        <nav aria-label="Sections">
          <ul className="flex items-center gap-6">
            {SECTIONS.map((s) => (
              <li key={s.key}>
                <Link
                  href={s.href}
                  aria-current={s.key === current ? "page" : undefined}
                  className={`label-caps border-b-2 pb-1 transition-colors ${
                    s.key === current
                      ? "border-[var(--accent)] !text-[var(--heading)]"
                      : "border-transparent !text-[var(--muted)] hover:border-[var(--accent)] hover:!text-[var(--heading)]"
                  }`}
                >
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
