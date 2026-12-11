# CampusRelay

CampusRelay is a student-to-student helpdesk for prospective and current international students in Malaysia. Visitors can browse. Verified members can ask, answer, vote, bookmark and report contributions.

## Run locally

Use Node.js 24, npm and a Supabase project. The Docker-based local Supabase stack is optional when a test project already exists.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set the Supabase URL, publishable key and site URL in `.env.local`. Without a project configured, the app can show the reference directories and reports that the community board and sign-in are unavailable.

- [Deployment and Supabase setup](docs/DEPLOYMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security and deletion workflow](docs/SECURITY.md)
- [Testing](docs/TESTING.md)

## Repository layout

| Path | Contents |
| --- | --- |
| `app/` | Public and private routes, auth callback, server actions, SEO and API endpoints |
| `components/` | Navigation, responsive board and shared forms |
| `lib/` | Supabase clients, catalogue, validation and data queries |
| `public/` | Brand marks, social card and homepage image |
| `supabase/` | SQL migrations, reference data and local configuration |
| `tests/` | Unit, migration integration and Playwright suites |

## Current beta scope

The source includes email registration and verification, onboarding, profiles, question and answer editing, acceptance, voting, bookmarks, matching, notifications, answer review, account restriction, reporting and moderation. Optional Google OAuth and approved-correction XP are deferred. Account deletion is an operator workflow. Launch still depends on the hosted environment and the smoke checks in the deployment guide.
