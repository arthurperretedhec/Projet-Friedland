// "FLIP" for the ranking rows (First, Last, Invert, Play): compare where each row was with where it
// is now, then let the browser slide it from the old place to the new one. Pure part, tested.

export type Positions = Map<string, number>;

export type FlipPlan = {
  /** Rows still shown that changed place: [key, old top − new top] (the offset to start from). */
  moved: [string, number][];
  /** Rows that were not shown before: they fade in. Rows that left disappear at once. */
  entered: string[];
};

/** What to animate between two displays of the list. First display (no previous positions): nothing. */
export function planFlip(before: Positions, after: Positions): FlipPlan {
  const plan: FlipPlan = { moved: [], entered: [] };
  if (before.size === 0) return plan;
  for (const [key, top] of after) {
    const old = before.get(key);
    if (old === undefined) plan.entered.push(key);
    else if (Math.abs(old - top) >= 1) plan.moved.push([key, old - top]);
  }
  return plan;
}
