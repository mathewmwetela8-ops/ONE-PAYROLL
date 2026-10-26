import type { users } from "@/db/schema";
import { Badge } from "@/components/ui";

export function UserBadges({ u }: { u: typeof users.$inferSelect }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {u.platformRole !== "none" && <Badge tone="sun">{u.platformRole === "superadmin" ? "Superadmin" : "Support"}</Badge>}
      {u.disabled && <Badge tone="bad">Switched off</Badge>}
      {u.lockedUntil && u.lockedUntil > new Date() && <Badge tone="bad">Locked</Badge>}
      {u.mustSetPassword && <Badge tone="warn">Invited</Badge>}
    </span>
  );
}
