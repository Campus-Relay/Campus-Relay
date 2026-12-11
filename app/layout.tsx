import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/geist";
import "./globals.css";
import "./experience.css";
import "./theme.css";
import { Navigation } from "@/components/navigation";
import { SiteTour } from "@/components/site-tour";
import { ownProfile } from "@/lib/data";
import { session } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/config";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "CampusRelay | Knowledge that travels", template: "%s | CampusRelay" },
  description: "A student-to-student helpdesk for studying in Malaysia. Ask questions, find official resources and learn from students who have been there.",
  openGraph: { title: "CampusRelay", description: "Studying abroad? You're not on your own.", images: ["/brand/social.jpg"], type: "website", siteName: "CampusRelay" },
  twitter: { card: "summary_large_image" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [profile, member] = await Promise.all([ownProfile(), session()]);
  const { data: moderator } = member ? await member.db.rpc("relay_is_admin") : { data: false };
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('theme');if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}" }} /></head><body>
    <a className="skip-link" href="#main">Skip to content</a>
    <Navigation username={profile?.display_name ?? (member ? "My account" : null)} moderator={Boolean(moderator)} />
    <div className="site-body"><main id="main" className="main-content">{children}</main>
      <footer className="footer"><span>© {new Date().getFullYear()} CampusRelay</span><nav aria-label="Site information"><SiteTour signedIn={Boolean(member)} /><Link href="/guidelines">Guidelines</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></footer>
    </div>
  </body></html>;
}
