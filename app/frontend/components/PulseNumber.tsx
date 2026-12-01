"use client";

import { useEffect, useRef } from "react";

const PULSE_MS = 250;

/**
 * A number that gives a short beat (slightly larger, then back) when it changes after the first
 * display: the shortlist count confirms a tick without a message. Nothing moves on the first display
 * or when the user prefers reduced motion.
 */
export function PulseNumber({ value, className = "" }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);

  useEffect(() => {
    if (previous.current === value) return;
    const grew = value > previous.current;
    previous.current = value;
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ transform: "scale(1)" }, { transform: `scale(${grew ? 1.25 : 0.85})` }, { transform: "scale(1)" }], {
      duration: PULSE_MS,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
    });
  }, [value]);

  return (
    <span ref={ref} data-testid="pulse-number" className={className}>
      {value}
    </span>
  );
}
