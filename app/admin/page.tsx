import Link from "next/link";
import { ClipboardCheck, Files, LayoutDashboard, ListChecks, Shield, UsersRound } from "lucide-react";
import { PageHeading } from "@/components/shared";
import { ModerationQueue } from "@/components/admin/moderation-queue";
import { AdminUsers } from "@/components/admin/users";
import { AdminDirectory } from "@/components/admin/directory";
import { Reports } from "@/components/admin/reports";
import { AdminOverview } from "@/components/admin/overview";
import { requireAdmin } from "@/lib/access";
import { one, type SearchParams } from "@/lib/data";
import "./admin.css";

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "queue", label: "Moderation queue", icon: ClipboardCheck },
  { id: "users", label: "Users", icon: UsersRound },
  { id: "directory", label: "Site content", icon: Files },
  { id: "reports", label: "Reports & audit", icon: ListChecks },
] as const;

export const metadata = { title: "Administration", robots: { index: false, follow: false } };

export default async function Admin({ searchParams }: { searchParams: SearchParams }) {
  const [{ db, id }, params] = await Promise.all([requireAdmin(), searchParams]);
  const tab = tabs.find((entry) => entry.id === one(params.tab))?.id ?? "queue";
  return <div className="admin">
    <PageHeading title="Administration" description="Review submissions, manage members, and maintain CampusRelay’s directories.">
      <span className="admin-access"><Shield size={15} aria-hidden="true" /> Administrator</span>
    </PageHeading>
    <nav className="admin-tabs" aria-label="Admin sections">{tabs.map(({ id, label, icon: Icon }) =>
      <Link key={id} href={id === "queue" ? "/admin" : "/admin?tab=" + id} aria-current={tab === id ? "page" : undefined}><Icon size={17} aria-hidden="true" />{label}</Link>
    )}</nav>
    {tab === "overview" ? <AdminOverview db={db} /> : tab === "users" ? <AdminUsers db={db} id={id} params={params} /> : tab === "directory" ? <AdminDirectory db={db} params={params} /> :
      tab === "reports" ? <Reports db={db} /> : <ModerationQueue db={db} params={params} />}
  </div>;
}
