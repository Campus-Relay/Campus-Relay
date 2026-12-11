import { GraduationCap } from "lucide-react";
import type { University } from "@/lib/data";

export function CampusVisual({ campus }: { campus: University }) {
  return <div className="directory-visual campus-visual" data-tone={campus.tone} aria-hidden="true">
    <span className="campus-monogram">{campus.short}</span>
    <span className="directory-visual-icon"><GraduationCap size={26} strokeWidth={1.6} /></span>
  </div>;
}
