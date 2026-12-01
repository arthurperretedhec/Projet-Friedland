import { EMPTY_CELL } from "@/lib/score";

/** The one "not published" marker of a cell: a dash on screen, the words for a screen reader and on hover. */
export function NotPublished({ className = "" }: { className?: string }) {
  return (
    <span className={className} title="Not published">
      <span aria-hidden="true">{EMPTY_CELL}</span>
      <span className="sr-only">Not published</span>
    </span>
  );
}
