# Deploy CampusRelay

## Supabase project

Use the dedicated CampusRelay project or create one in the Supabase dashboard. Select the organization and region that suit your audience and data requirements. Keep the project reference and initial database password in your password manager.

In a terminal signed in to the project with the current [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), run from this checkout:

```powershell
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push --dry-run --remote
supabase db push --include-seed --remote
supabase migration list --remote
```

Check the linked project before the push. The seed contains only topics, universities and resources. Do not use the local Auth configuration as hosted configuration. [Hosted migration guide](https://supabase.com/docs/guides/deployment/database-migrations)

Apply the launch migrations to the isolated staging Supabase project before running the staging application or starting its authenticated browser tests. Apply those same versioned migrations to production before promoting the launch application. Existing questions and answers are grandfathered as approved. Keep the database password and private keys in their existing credential stores.

## Auth and email

1. In Supabase **Authentication → Sign In / Providers**, enable Email signups and email confirmation. Configure a custom SMTP sender under **Authentication → SMTP Settings** for public registration. Supabase’s built-in sender is limited to team addresses. Verify the sending domain before launch.
2. Under **Authentication → URL Configuration**, set **Site URL** to the main website origin, not the `*.vercel.app` deployment host. In **Redirect URLs**, allow the main origin’s `/auth/confirm**` path and add the corresponding localhost path only for development. Supabase silently uses the dashboard **Site URL** when the redirect sent by the app is not in this list, so a missing entry sends confirmation mail to the wrong host. Use an explicit URL for staging when needed.
3. Under **Authentication → Email Templates → Confirm signup**, set the link to `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email`. CampusRelay supplies an allowed redirect URL with a `next` query parameter. Update any resend template using the same confirmation link. Keep email link tracking disabled for this link.
4. Verify delivery and confirmation using a real address outside the Supabase team. Review the Auth rate limits for the chosen SMTP provider before opening registration.

The hosted email templates are in `supabase/templates/confirm-signup.html` and `supabase/templates/magic-link.html`. In **Authentication → Emails**, copy their HTML into **Confirm sign up** and **Magic link** respectively after SMTP is saved. Use the subjects “Confirm your CampusRelay email” and “Your CampusRelay sign-in link.” Both links require a button press in the application before consuming the token. Set the server-only Vercel variable `EMAIL_SIGN_IN_ENABLED=1` and redeploy after both templates and the sender are verified to show the passwordless sign-in option. Password sign-in remains available.

For Resend, verify a sending domain such as `mail.campusrelay.online` with the exact DNS records Resend provides. In Supabase **SMTP Settings**, set the host to `smtp.resend.com`, port `465`, username `resend`, sender name `CampusRelay`, a From address on the verified sending domain, and the Resend sending key as the SMTP password. Enter the key directly in the dashboard. [Resend SMTP setup](https://resend.com/docs/send-with-smtp)

[Supabase SSR Auth](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Supabase SMTP and auth tests](https://supabase.com/docs/guides/auth/testing-auth-flows) · [Redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls)

## GitHub and Vercel

1. Import [Campus-Relay/Campus-Relay](https://github.com/Campus-Relay/Campus-Relay) in the intended Vercel team. Install or authorize Vercel’s GitHub app for that repository if the team cannot see it. Select Next.js and Node.js 24. Check the plan and GitHub organization permissions before importing.
2. Under **Project Settings → Environment Variables**, configure Production. Use separate test Supabase credentials for Preview if you enable it with working authentication.
   - `NEXT_PUBLIC_SUPABASE_URL` is the project URL from the Supabase **Connect** dialog.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is the publishable key. With an older Supabase project, use `NEXT_PUBLIC_SUPABASE_ANON_KEY` instead.
   - `NEXT_PUBLIC_SITE_URL` is the actual canonical origin, for example the production domain assigned by Vercel. Keep it identical to the Supabase Site URL, without a trailing slash.
   - `SITE_URL` is optional and server-only. Set it to the main website origin to force every auth email redirect to that host. CampusRelay already treats a `*.vercel.app` value as a deployment host and prefers the host of the request when the configured value is a Vercel URL.
   - Server-only secrets for automated AI moderation, reliable Guide matching, and custom email reminders (keep strictly server-side, never `NEXT_PUBLIC_*`):
     - `DEEPSEEK_API_KEY`: DeepSeek API key for automated question/answer/comment moderation and semantic Guide matching.
     - `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`): Server-only Supabase secret key used exclusively by server actions and the follow-up cron route to execute `relay_system_*` RPCs.
     - `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `CampusRelay <guides@mail.campusrelay.online>`): Used to send instant match notifications and unanswered follow-up emails to Guides.
     - `CRON_SECRET`: Bearer token protecting `/api/cron/guide-followup` (configured in `vercel.json` on a daily Hobby-compatible schedule; Pro teams can switch it to hourly if desired).
3. Deploy or redeploy after configuring those variables. Vercel builds public variables into the application, so use a new deployment when they change.

SMTP credentials belong in Supabase, and Vercel and GitHub authentication should use the dashboard or CLI sign-in. Never commit `.env.local` or secret keys.

[Vercel GitHub integration](https://vercel.com/docs/git/vercel-for-github) · [Vercel environment variables](https://vercel.com/docs/environment-variables) · [Vercel Hobby terms](https://vercel.com/docs/plans/hobby)

## First administrator and public smoke test

1. Register, confirm your email and complete onboarding first. Find the account UUID under **Authentication → Users**.
2. As the Supabase project owner, use SQL Editor and replace the example UUID in this exact-value query. The join ensures the profile already exists.

```sql
insert into public.user_roles (user_id, role)
select p.id, 'admin'
from public.profiles p
join auth.users u on u.id=p.id
where p.id = '00000000-0000-0000-0000-000000000000'::uuid
  and u.email_confirmed_at is not null
on conflict (user_id) do update set role=excluded.role;
```

3. Verify the deployment from a private browser window. Open the homepage, board, university and resources pages. Use a test environment for writing test content.
4. On the test deployment, register two accounts and assign one the Guide role. Complete onboarding and ask from the other account. Confirm that a separate public board tab updates after an admin approves the question. Have the Guide follow the notification and answer, approve the answer in the queue, then return to the first account to vote and bookmark.
5. Report a contribution, verify the reporting account cannot read the moderation queue, then resolve the report with an admin account. Check the audit event.
6. Verify registration mail delivery, the canonical URL, accessibility of navigation at 375px and the operator contact details in the terms and privacy notice.

## Launch starter discussions

Use **Admin → Overview → Publish missing starters** to publish the reviewed editorial collection. The collection contains 24 answered threads and four open prompts. The database records the publishing admin and leaves existing threads and moderation decisions in place on subsequent runs. **Admin → Overview** also provides controls for the welcome note visible to signed-in members.

## AI moderation and Guide matching

Apply the migrations through `202612110010` before deploying this version. Set `DEEPSEEK_API_KEY` and either `SUPABASE_SECRET_KEY` or the legacy `SUPABASE_SERVICE_ROLE_KEY` as server-only Vercel variables. Redeploy after updating the variables. Moderation uses the current `deepseek-flash` endpoint and retains items for human review when the provider cannot decide. Guide selection falls back to deterministic scoring when the provider is unavailable.

Use **Admin → Overview → Check AI health** to confirm that the deployed provider and Supabase RPCs are reachable. **Recheck with AI** in the pending queue checks a single saved submission. Guide emails require `RESEND_API_KEY` and a verified sender. The scheduled reminder endpoint uses `CRON_SECRET`. [DeepSeek API model documentation](https://api-docs.deepseek.com/)

## Campus reports and resource categories

Apply migrations through `202612110012` before deploying the directory update. The resource migration keeps the six existing links and adds the housing and transport entries.

Campus reports use the same server-only DeepSeek and Supabase credentials as moderation. The first directory visit with a configured provider schedules one background generation attempt per source-backed campus. Supabase keeps the result and timestamp and prevents duplicate provider calls across concurrent visits. Start with the source notes while generation runs. **Admin → Site content → Universities → Refresh AI report** retries a failed attempt or replaces an existing report. Review the linked fees and intake evidence in `lib/campus-evidence.ts` before refreshing source-backed reports after university schedules change.
