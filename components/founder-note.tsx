import Link from "next/link";
import { Mail } from "lucide-react";
import { readFounderNote } from "@/app/actions";
import { Button } from "@/components/ui/button";
import type { AdminDb } from "@/components/admin/types";

export async function FounderNote({ db, id, full = false }: { db: AdminDb; id: string; full?: boolean }) {
  const [pref, note] = await Promise.all([
    db.from("user_preferences").select("founder_note_read_at").eq("user_id", id).maybeSingle(),
    db.from("site_messages").select("title,body").eq("id", "founder-welcome").maybeSingle(),
  ]);
  if (!pref.data || !note.data || (!full && pref.data.founder_note_read_at)) return null;
  return <article className="card founder-note">
    <span className="founder-note-icon"><Mail size={21} aria-hidden="true" /></span>
    <div><h2>{note.data.title}</h2>
      <p className={full ? "question-body" : undefined}>{full ? note.data.body : "A few ways to make CampusRelay useful from day one."}</p>
      <div className="row-actions">
        {full ? !pref.data.founder_note_read_at && <form action={readFounderNote}><Button size="sm" variant="outline">Mark welcome as read</Button></form> :
          <Link href="/notifications" className="text-link">Read the welcome note</Link>}
        {full && <Link href="/board" className="text-link">Explore the Question Board</Link>}
      </div>
    </div>
  </article>;
}
