import Link from "next/link";
import { ArrowLeft, Compass, GraduationCap, Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/navigation";

export function AuthPanel({ title, description, children, tone = "member", back }: {
  title: string; description: string; children: React.ReactNode; tone?: "member" | "email" | "profile";
  back?: { href: string; label: string };
}) {
  const Icon = tone === "email" ? Mail : tone === "profile" ? GraduationCap : MessageCircle;
  return <div className="access-layout">
    <aside className="access-aside">
      <Brand />
      <div className="access-art" aria-hidden="true">
        <div className="access-orbit" /><div className="access-icon access-icon-main"><Icon size={36} strokeWidth={1.45} /></div>
        <div className="access-icon access-icon-small"><ShieldCheck size={20} strokeWidth={1.7} /></div>
        <div className="access-icon access-icon-second"><Compass size={22} strokeWidth={1.7} /></div>
      </div>
      <p>Knowledge that travels.</p>
    </aside>
    <section className="access-panel">
      {back && <Link className="back-link" href={back.href}><ArrowLeft size={16} />{back.label}</Link>}
      <div className="access-heading"><h1>{title}</h1><p>{description}</p></div>
      {children}
    </section>
  </div>;
}
