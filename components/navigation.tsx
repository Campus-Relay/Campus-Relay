"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Bell, BookOpen, Bookmark, GraduationCap, Home, LayoutDashboard, LibraryBig, Menu, MessageSquare, Plus, Search, Settings, ShieldCheck, Trophy } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

const navigation = [
  { href: "/", label: "Home", icon: Home }, { href: "/board", label: "Question board", icon: MessageSquare },
  { href: "/universities", label: "Universities", icon: GraduationCap }, { href: "/knowledge", label: "Knowledge library", icon: BookOpen },
  { href: "/resources", label: "Official resources", icon: LibraryBig }, { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

export function Brand() {
  return <Link href="/" className="brand"><Image src="/brand/icon.svg" width={34} height={30} alt="" /><span>campusrelay<span className="brand-dot">.</span></span></Link>;
}

export function Navigation({ username, moderator }: { username: string | null; moderator: boolean }) {
  const pathname = usePathname();
  const personal = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }, { href: "/saved", label: "Saved questions", icon: Bookmark },
    { href: "/notifications", label: "Notifications", icon: Bell }, { href: "/settings", label: "Settings", icon: Settings },
    ...(moderator ? [{ href: "/admin", label: "Administration", icon: ShieldCheck }] : []),
  ];
  function items(links: typeof navigation) {
    return links.map(({ href, label, icon: Icon }) => {
      const selected = href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/board" && pathname.startsWith("/q/"));
      return <Link key={href} href={href} className={selected ? "nav-link selected" : "nav-link"} aria-current={selected ? "page" : undefined}><Icon size={18} /><span>{label}</span></Link>;
    });
  }
  return <>
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Main navigation"><p className="nav-caption">Explore</p>{items(navigation)}
        {username && <><p className="nav-caption">Your space</p>{items(personal)}</>}
      </nav>
      {!username && <div className="sidebar-note"><span className="sidebar-note-icon"><ArrowDownRight size={19} /></span><p>Have advice to pass on?</p><Link href="/auth?mode=register&guide=1">Become a guide <ArrowUpRight size={14} /></Link></div>}
      <span className="sidebar-foot">Knowledge that travels.</span>
    </aside>
    <header className="topbar">
      <div className="mobile-brand"><Brand /></div>
      <form action="/board" className="top-search"><Search size={17} /><input type="search" name="q" aria-label="Search the community" placeholder="Search questions, topics, and more" /></form>
      <div className="top-actions">
        <ThemeToggle />
        {username ? <Link className="top-signin" href="/dashboard">{username}</Link> : <Link className="top-signin" href="/auth">Log in</Link>}
        <Link className={buttonVariants({ size: "sm" }) + " top-ask"} href="/ask"><Plus size={17} /> Ask a question</Link>
        <details className="mobile-menu" key={pathname}><summary aria-label="More navigation"><Menu size={23} /></summary><nav aria-label="More navigation">{items(navigation)}{username && items(personal)}{!username && <Link className="nav-link" href="/auth">Log in</Link>}</nav></details>
      </div>
    </header>
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {items(navigation.slice(0, 2))}
      <Link href="/ask" className={"nav-link mobile-ask" + (pathname === "/ask" ? " selected" : "")} aria-current={pathname === "/ask" ? "page" : undefined}><Plus size={19} /><span>Ask</span></Link>
      {items([navigation[2], navigation[3]])}
    </nav>
  </>;
}
