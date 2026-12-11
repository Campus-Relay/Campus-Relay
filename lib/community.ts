export const ranks = [
  [0, "New Guide"], [100, "Student Guide"], [500, "Campus Navigator"],
  [1500, "Campus Mentor"], [3000, "Campus Ambassador"], [10000, "Relay Legend"],
] as const;

export function rank(points: number) {
  return ranks.findLast(([threshold]) => points >= threshold)?.[1] ?? ranks[0][1];
}

export function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(value));
}

export function relativeDate(value: string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86400000));
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : days < 30 ? days + " days ago" : dateLabel(value);
}

export function reviewLabel(dueAt: string, result: string) {
  if (new Date(dueAt).getTime() < Date.now()) return "Review due for renewal";
  return result === "verified" ? "Moderator-reviewed" : "Review requests changes";
}
