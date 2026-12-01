"use client";

import { type RefObject, useLayoutEffect } from "react";

import { planFlip, type Positions } from "@/lib/flip";

const MOVE_MS = 200;
const ENTER_MS = 150;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

/**
 * Slides the rows of `container` (children with `data-flip-key`) to their new place after each render
 * where `signature` changed, and fades in new rows. Only transform and opacity move (no layout work),
 * clicks keep working during the slide, rows that leave go at once, and nothing moves when the user
 * prefers reduced motion. `memoryRef` keeps the last positions, so a new ranking (which remounts the
 * table) still slides from the previous one.
 */
export function useFlipRows(container: RefObject<HTMLElement | null>, signature: string, memoryRef: RefObject<Positions>) {
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-flip-key]"));
    // offsetTop: the row's place in the table, unaffected by page scroll or a running transform.
    const after: Positions = new Map(rows.map((r) => [r.dataset.flipKey!, r.offsetTop]));
    const before = memoryRef.current;
    memoryRef.current = after;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const { moved, entered } = planFlip(before, after);
    const byKey = new Map(rows.map((r) => [r.dataset.flipKey!, r]));
    for (const [key, dy] of moved) {
      const row = byKey.get(key)!;
      row.getAnimations().forEach((a) => a.cancel());
      row.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: MOVE_MS, easing: EASING });
    }
    for (const key of entered) {
      byKey.get(key)!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ENTER_MS, easing: "ease-out" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the list changes, by design
  }, [signature]);
}
