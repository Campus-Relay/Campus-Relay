import Link from "next/link";
import { deleteAccount, manageAccount } from "@/app/admin/actions";
import { ActionForm } from "@/components/action-form";
import { ProfileBadges } from "@/components/profile-badges";
import { Empty } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { badgeLabels } from "@/lib/badges";
import { one, readPage } from "@/lib/data";
import type { AdminDb, AdminParams } from "./types";

type Account = { id: string; email: string | null; username: string | null; display_name: string | null; role: string; suspended: boolean };

export async function AdminUsers({ db, id, params }: { db: AdminDb; id: string; params: AdminParams }) {
  const query = one(params.q).trim().slice(0, 150);
  const role = ["user", "guide", "admin", "moderator"].find((entry) => entry === one(params.role)) ?? "";
  const state = ["active", "suspended"].find((entry) => entry === one(params.state)) ?? "";
  const page = readPage(params.page);
  const { data, error } = await db.rpc("relay_admin_users", { query_value: query, role_value: role || null, account_state: state || null, page_value: page });
  if (error) throw new Error("Could not load users");
  const users = (data as Account[]).slice(0, 30);
  const { data: badges } = users.length ? await db.from("profile_badges").select("user_id,badge").in("user_id", users.map((user) => user.id)) : { data: [] };
  const href = (index: number) => "/admin?" + new URLSearchParams({ tab: "users", q: query, role, state, page: String(index) });
  return <section className="admin-stack" aria-label="Users">
    <form action="/admin" className="filter-bar card"><input type="hidden" name="tab" value="users" />
      <label className="search-field">Find a user<input type="search" name="q" defaultValue={query} maxLength={150} placeholder="Name, username, or email" /></label>
      <label>Role<select name="role" defaultValue={role}><option value="">All roles</option><option value="user">User</option><option value="guide">Guide</option><option value="admin">Admin</option><option value="moderator">Legacy moderator</option></select></label>
      <label>Account<select name="state" defaultValue={state}><option value="">All accounts</option><option value="active">Active</option><option value="suspended">Suspended</option></select></label>
      <Button>Search</Button>
    </form>
    {!users.length && <Empty title="No users match these filters" />}
    {users.map((user) => <article className="card admin-entry" key={user.id}>
      <div className="admin-entry-head"><h2>{user.display_name ?? user.email ?? "Account"}</h2><span className={"badge " + (user.suspended ? "admin-state-rejected" : "admin-state-approved")}>{user.suspended ? "Suspended" : "Active"}</span></div>
      <p className="muted">{user.display_name && user.email ? user.email + " · " : ""}{user.username ? "@" + user.username + " · " : ""}{user.role}</p>
      <div className="question-tags"><ProfileBadges badges={(badges ?? []).filter(({ user_id }) => user_id === user.id).map(({ badge }) => badge)} /></div>
      {id !== user.id && <details className="disclosure"><summary>Manage account</summary>
        <div className="admin-account-actions">
          <ActionForm action={manageAccount} submit="Save role"><input type="hidden" name="target" value={user.id} /><input type="hidden" name="operation" value="role" />
            <label className="field">Role<select name="value" defaultValue={user.role === "moderator" ? "user" : user.role}><option value="user">User</option><option value="guide">Guide</option><option value="admin">Admin</option></select></label>
            <label className="field">Audit reason<input name="reason" required minLength={5} maxLength={2000} /></label>
          </ActionForm>
          <ActionForm action={manageAccount} submit={user.suspended ? "Restore access" : "Suspend account"} variant="outline"><input type="hidden" name="target" value={user.id} /><input type="hidden" name="operation" value={user.suspended ? "restore" : "suspend"} />
            <p className="muted">Suspension blocks participation until restored.</p><label className="field">Audit reason<input name="reason" required minLength={5} maxLength={2000} /></label>
          </ActionForm>
        </div>
      </details>}
      {user.username && <details className="disclosure"><summary>Manage badges</summary>
        <ActionForm action={manageAccount} submit="Save badge change">
          <input type="hidden" name="target" value={user.id} />
          <div className="form-grid"><label className="field">Badge<select name="value">{Object.entries(badgeLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
            <label className="field">Action<select name="operation"><option value="grant_badge">Grant badge</option><option value="revoke_badge">Revoke badge</option></select></label></div>
          <label className="field">Audit reason<input name="reason" required minLength={5} maxLength={2000} /></label>
        </ActionForm>
      </details>}
      {id !== user.id && user.role !== "admin" && <details className="disclosure admin-destructive"><summary>Delete account</summary>
        <ActionForm action={deleteAccount} submit="Permanently delete account" variant="outline">
          <input type="hidden" name="target" value={user.id} />
          <p className="notice error">This permanently removes the login and private account data. Published contributions remain with the author’s name removed.</p>
          <p className="muted">Account ID <code>{user.id}</code></p>
          <label className="field">Type the account ID to confirm<input name="confirmation" required autoComplete="off" maxLength={36} /></label>
          <label className="field">Audit reason<input name="reason" required minLength={5} maxLength={2000} /></label>
        </ActionForm>
      </details>}
    </article>)}
    <div className="pagination">{page > 0 && <Link className="text-link" href={href(page - 1)}>Previous page</Link>}{data.length > 30 && <Link className="text-link" href={href(page + 1)}>Next page</Link>}</div>
  </section>;
}
