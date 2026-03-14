/**
 * Returns the start of yesterday (midnight) and now.
 * Used across all fetch sources to get a consistent window:
 * yesterday 00:00 → now.
 */
export function getActivityWindow(): { since: Date; sinceISO: string; sinceUnix: number } {
  const now = new Date();
  const since = new Date(now);
  since.setDate(since.getDate() - 1);
  since.setHours(0, 0, 0, 0);

  return {
    since,
    sinceISO: since.toISOString(),
    sinceUnix: Math.floor(since.getTime() / 1000),
  };
}

/** Yesterday midnight as a YYYY-MM-DD string for JQL. */
export function getJqlSinceDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}
