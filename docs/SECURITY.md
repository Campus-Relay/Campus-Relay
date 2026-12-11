# Security and privacy

## Trust boundaries

- Next.js uses Supabase SSR cookies and verifies claims for protected pages and actions. The database checks the session identity again. Core posting and voting require a verified email and a profile. Matching requires the Guide role and the member’s availability and notification preferences.
- Every exposed application table has explicit grants and row-level security. Anonymous visitors can read approved community content, public profiles and published directories. Only active Admin accounts can review unpublished contributions or reports. Notifications, bookmarks and votes are scoped to their owners.
- Client requests cannot edit tables directly. Mutations use narrowly scoped RPC functions. Privileged functions use explicit authorization and fixed search paths. Internal helpers are in a non-public schema. Reputation and status updates run in the same transaction as their related operations.
- Accounts have fixed-window server-side write limits. Monitor the internal rate table and routinely remove old windows after deciding how long to retain them. Supabase Auth manages account-level auth and email limits.
- Visitors can call one public function to post a short-lived anonymous question. The function is executable only by the anonymous role, validates the same title, body, topic and campus rules as the member path, hashes the request address and user agent for a fixed-window limit, and sets a one-day expiry. Expired rows are invisible to anonymous and authenticated reads, take no answers or comments, and are removed on the next anonymous post.
- Review notes are public when their review is valid. Moderation case notes and report descriptions are private. Use separate fields for public source feedback and private case details.

## Process deletion requests

1. Review outstanding requests in the Supabase SQL Editor by selecting `user_id, deletion_requested_at` from `public.user_preferences` where the timestamp is set. The request disables matching and is visible to the member in Settings.
2. Verify the request against the account UUID. Review posts and review notes for personal data the student may have entered. Hide or redact identifiable material when appropriate before proceeding.
3. Open **Admin → Users**, find the verified account, then use **Permanently delete account** with its exact UUID and an audit reason. Deletion cascades to the member’s preferences, expertise, votes, bookmarks, notifications, role and reputation. Questions, answers and comments retain their text and clear the author reference. Audit events, reports and review notes retain their text and clear the member reference.
4. The admin action recalculates the affected helpful counts and reverses the deleted member’s vote XP in the same transaction. Record completion in the operator’s support record and review Supabase backup retention separately.

## Production review before public registration

Confirm the operator contact, retention process, terms and privacy notice with the project owner. Exercise the real Supabase roles and production email configuration. Run the browser workflows on an isolated project before enabling production signups. The local SQL suite checks the policy logic using actual PostgreSQL with test identities. It cannot check host-specific SMTP, PostgREST or Realtime settings.

If a project operator deleted an account directly in Supabase Auth, they can reconcile public helpful counts using the following SQL:

```sql
begin;
update public.questions q set helpful_count = (
  select count(*) from public.question_votes v where v.question_id=q.id
);
update public.answers a set helpful_count = (
  select count(*) from public.answer_votes v where v.answer_id=a.id
);
commit;
```
