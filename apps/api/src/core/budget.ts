// A sliding one-minute budget, so all page loads together stay polite to the site.

export function createBudget(perMinute: number, now: () => number = Date.now) {
  const used: number[] = [];
  const waitMs = () => {
    while (used.length && (used[0] as number) <= now() - 60_000) used.shift();
    return used.length < perMinute ? 0 : (used[0] as number) + 60_000 - now();
  };
  return {
    /** Takes one load if there is room. */
    tryTake() {
      if (waitMs() > 0) return false;
      used.push(now());
      return true;
    },
    waitMs,
  };
}
