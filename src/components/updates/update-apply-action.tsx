import { isUpdateExpired, trustedSourceUrl } from "@/lib/updates/types";

/**
 * Shared on archive cards and article pages. Deadlines use the
 * Karachi calendar date; the final deadline day stays actionable.
 * Never emit a clickable external link when an application has expired.
 */
export function UpdateApplyAction({
  applicationUrl, deadlineDate, today, compact = false,
}: {
  applicationUrl: string | null;
  deadlineDate: string | null;
  today: string;
  compact?: boolean;
}) {
  const destination = trustedSourceUrl(applicationUrl);
  if (!destination) return null;
  const expired = isUpdateExpired(deadlineDate, today);
  const sizing = compact ? "min-h-11 px-4 py-2.5 text-sm" : "min-h-12 px-6 py-3 text-base";
  const common = `inline-flex items-center justify-center rounded-xl font-semibold ${sizing}`;
  if (expired) {
    return <button type="button" disabled aria-label="Applications closed"
      title="The application deadline has passed"
      className={`${common} cursor-not-allowed border border-line bg-surface-solid text-muted opacity-60 grayscale`}>
      Applications Closed
    </button>;
  }
  return <a href={destination} target="_blank" rel="noopener noreferrer nofollow"
    aria-label="Apply Now (opens external website)"
    className={`${common} bg-accent-fill text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}>
    Apply Now ↗
  </a>;
}
