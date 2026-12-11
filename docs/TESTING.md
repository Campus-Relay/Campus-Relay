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

The SQL suite loads the production migrations into PGlite. It uses separate verified student, guide and moderator identities, an unconfirmed member and an anonymous role. It checks persistence and constraints, creation, transition to discussion, acceptance, matching, duplicate vote prevention, ledger reversals, review invalidation, hidden content and cross-account isolation.

The public Playwright suite verifies home search, mobile navigation, public directories, protected routes and layout at 375, 768, 1024 and 1440 pixels. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium browser if desired.

## Test with Supabase Auth

Start the local Supabase stack with Docker and the Supabase CLI, or use a dedicated test project. Read the development URL and publishable key from `supabase status` and add them to `.env.local`. Apply migrations and seed the directories. The local config permits immediate signup, limited to the local testing backend.

For a separate isolated test project, disable email confirmation only in that project while running the browser fixture, which creates and uses two new accounts. Never set the flag against production. Start the Next.js server with the isolated credentials, then run:

```powershell
$env:PLAYWRIGHT_TEST_SIGNUPS = "1"
npm run test:e2e
```

This scenario covers registration, onboarding, question creation, contributor notification, answer creation, acceptance and voting. Separately use a real inbox to test confirmation and re-login with production-like email settings. Set `PLAYWRIGHT_BASE_URL` to test an already running application.
