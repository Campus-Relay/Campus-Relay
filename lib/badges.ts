export const badgeLabels = {
  verified_student: "Verified Student",
  senior_guide: "Senior Guide",
  top_contributor: "Top Contributor",
  founding_guide: "Founding Guide",
} as const;

export type BadgeName = keyof typeof badgeLabels;
