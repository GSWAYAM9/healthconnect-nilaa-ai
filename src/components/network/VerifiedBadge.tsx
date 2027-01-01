import { BadgeCheck } from "lucide-react";

/** Blue-teal tick for members whose registration or institution the admin has verified. */
export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <span title="Verified by HealthConnect" aria-label="Verified" className="inline-flex shrink-0 text-gold-500">
      <BadgeCheck size={size} strokeWidth={2.4} />
    </span>
  );
}
