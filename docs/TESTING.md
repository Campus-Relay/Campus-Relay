# Testing

Use Node.js 24. Install with `npm ci`.

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

The SQL suite loads the production migrations into PGlite. It checks pending-content isolation, admin-only mutations, question approval, duplicate vote prevention, ledger reversals, review invalidation, guide notifications, recommended answer ordering, account deletion, and row-level security across every exposed table.

The public Playwright suite verifies home search, mobile navigation, public directories, protected routes and layout at 375, 768, 1024 and 1440 pixels. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium browser if desired.

## Test with Supabase Auth

The GitHub **Launch staging checks** workflow runs on `codex/launch-staging`. It creates a fresh Supabase stack and a confirmed test administrator on the runner, then checks the production build with Playwright. The workflow uses disposable credentials and requires no hosted Supabase or Vercel secrets.

Start the local Supabase stack with Docker and the Supabase CLI, or use a dedicated test project. Read the development URL and publishable key from `supabase status` and add them to `.env.local`. Apply migrations and seed the directories. The local config permits immediate signup, limited to the local testing backend.

For a separate isolated test project, disable email confirmation only there when running the automated fixture. Give an email-confirmed disposable account with a completed profile the Admin role in staging. Supply its credentials privately to the test runner as `PLAYWRIGHT_TEST_ADMIN_EMAIL` and `PLAYWRIGHT_TEST_ADMIN_PASSWORD`. Start Next.js with staging Supabase settings, then run:

```powershell
$env:PLAYWRIGHT_TEST_SIGNUPS = "1"
$env:PLAYWRIGHT_BASE_URL = "http://127.0.0.1:3000"
npm run test:e2e
```

For a hosted staging app, set `PLAYWRIGHT_BASE_URL` and `PLAYWRIGHT_ISOLATED_ORIGIN` to the same staging URL. The fixture refuses the live CampusRelay hostname. The browser suite checks registration, guide assignment, question approval appearing in another tab without a reload, contributor notification, answer approval, voting, and saving on desktop and mobile. Use a real staging inbox separately for email delivery and confirmation testing.
