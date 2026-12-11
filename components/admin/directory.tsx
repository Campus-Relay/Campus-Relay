import Link from "next/link";
import { manageDirectory, refreshUniversityReport } from "@/app/admin/actions";
import { ActionForm } from "@/components/action-form";
import { Empty } from "@/components/shared";
import { one, readPage } from "@/lib/data";
import { resourceCategories, type ResourceCategory } from "@/lib/resources";
import { campusEvidence } from "@/lib/campus-evidence";
import type { AdminDb, AdminParams } from "./types";

const directories = [
  { id: "university", label: "Universities", table: "universities", columns: "slug, name, location, website, archived_at" },
  { id: "article", label: "Knowledge articles", table: "knowledge_articles", columns: "slug, title, body, archived_at" },
  { id: "resource", label: "Official resources", table: "official_resources", columns: "slug, name, provider, url, description, category, archived_at" },
] as const;
type Directory = typeof directories[number];
type Entry = { slug: string; name?: string; title?: string; location?: string; provider?: string; website?: string; url?: string; body?: string; description?: string; category?: ResourceCategory; archived_at?: string | null };

function DirectoryForm({ kind, entry }: { kind: Directory; entry?: Entry }) {
  return <ActionForm action={manageDirectory} submit={entry ? "Save changes" : "Create entry"}>
    <input type="hidden" name="item" value={kind.id} /><input type="hidden" name="operation" value="save" />
    {entry ? <input type="hidden" name="slug" value={entry.slug} /> :
      <label className="field">Slug<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} required placeholder="example-entry" /></label>}
    <label className="field">{kind.id === "article" ? "Title" : "Name"}<input name="name" defaultValue={entry?.title ?? entry?.name} required maxLength={150} /></label>
    {kind.id !== "article" && <div className="form-grid">
      <label className="field">{kind.id === "university" ? "Location" : "Provider"}<input name="detail" defaultValue={entry?.location ?? entry?.provider} required maxLength={200} /></label>
      <label className="field">Official HTTPS URL<input type="url" name="url" defaultValue={entry?.website ?? entry?.url} required maxLength={2048} /></label>
    </div>}
    {kind.id !== "university" && <label className="field">{kind.id === "article" ? "Article text" : "Summary"}<textarea name="body" defaultValue={entry?.body ?? entry?.description} rows={5} required maxLength={kind.id === "article" ? 12000 : 2000} /></label>}
    {kind.id === "resource" && <label className="field">Category<select name="category" defaultValue={entry?.category ?? "visas"}>
      {resourceCategories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </select></label>}
  </ActionForm>;
}

export async function AdminDirectory({ db, params }: { db: AdminDb; params: AdminParams }) {
  const kind = directories.find(({ id }) => id === one(params.kind)) ?? directories[0];
  const page = readPage(params.page);
  const { data, error } = await db.from(kind.table).select(kind.columns).order("slug").range(page * 20, page * 20 + 20);
  if (error) throw new Error("Could not load site content");
  const entries = (data ?? []) as unknown as Entry[];
  const href = (id: string, index = 0) => "/admin?" + new URLSearchParams({ tab: "directory", kind: id, ...(index ? { page: String(index) } : {}) });
  return <section className="admin-stack" aria-label="Site content">
    <div className="admin-filter card"><nav aria-label="Directory">{directories.map(({ id, label }) => <Link key={id} href={href(id)} aria-current={kind.id === id ? "page" : undefined}>{label}</Link>)}</nav></div>
    <details className="card admin-entry"><summary>Add an entry</summary><div className="subsection"><DirectoryForm kind={kind} /></div></details>
    {!entries.length && <Empty title="No entries on this page" />}
    {entries.slice(0, 20).map((entry) => <article key={entry.slug} className="card admin-entry">
      <div className="admin-entry-head"><h2>{entry.title ?? entry.name}</h2><span className="badge">{entry.archived_at ? "Archived" : "Published"}</span></div>
      <p className="muted">{entry.slug}</p>
      <details className="disclosure"><summary>Edit entry</summary><DirectoryForm kind={kind} entry={entry} /></details>
      <div className="row-actions"><ActionForm action={manageDirectory} submit={entry.archived_at ? "Restore entry" : "Archive entry"} compact>
        <input type="hidden" name="item" value={kind.id} /><input type="hidden" name="operation" value={entry.archived_at ? "restore" : "archive"} /><input type="hidden" name="slug" value={entry.slug} />
      </ActionForm>
        {kind.id === "university" && !entry.archived_at && Object.hasOwn(campusEvidence, entry.slug) &&
          <ActionForm action={refreshUniversityReport.bind(null, entry.slug)} submit="Refresh AI report" pendingLabel="Updating campus report…" variant="outline" />}
      </div>
    </article>)}
    <div className="pagination">{page > 0 && <Link className="text-link" href={href(kind.id,page - 1)}>Previous page</Link>}{entries.length > 20 && <Link className="text-link" href={href(kind.id,page + 1)}>Next page</Link>}</div>
  </section>;
}
