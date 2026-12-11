import { BadgeCheck } from "lucide-react";
import { badgeLabels, type BadgeName } from "@/lib/badges";

export function ProfileBadges({ badges }: { badges: readonly string[] }) {
  return <>{badges.filter((badge): badge is BadgeName => Object.hasOwn(badgeLabels, badge)).map((badge) =>
    <span className="badge profile-badge" key={badge}><BadgeCheck size={13} aria-hidden="true" />{badgeLabels[badge]}</span>
  )}</>;
}
