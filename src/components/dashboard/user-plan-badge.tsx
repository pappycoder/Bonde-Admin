import { Badge } from "@/components/ui/badge";
import type { AdminUser } from "@/lib/api/admin";

export function UserPlanBadge({ plan }: { plan: AdminUser["plan"] }) {
  const label =
    plan === "PREMIUM" ? "Premium" : plan === "FREE" ? "Free" : "Unavailable";
  return (
    <Badge
      variant="outline"
      aria-label={`Plan: ${label}`}
      className={
        plan === "PREMIUM"
          ? "border-transparent bg-violet-500/10 text-violet-700 dark:text-violet-300"
          : "bg-muted text-muted-foreground"
      }
    >
      {label}
    </Badge>
  );
}
