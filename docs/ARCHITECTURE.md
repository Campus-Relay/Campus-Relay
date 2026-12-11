# CampusRelay architecture

Next.js App Router server components render public pages. Search, topic, university and status filters use shareable URLs. The browser uses JavaScript for form feedback, similar-question suggestions, and board refresh. The Supabase server client binds the current session to database reads and writes.

Supabase PostgreSQL owns the core state transitions. Mutation functions use the authenticated identity, check authority, acquire consistent row locks and commit related changes together. The accepted-answer foreign key also enforces that an answer belongs to its question. Search uses a stored full-text document and bounded results.

## Community rules

- A visible question starts open. Its first visible answer moves it into discussion, and acceptance moves it into resolved. Hiding an accepted answer unaccepts it and reverses its acceptance XP. Restoring an answer does not automatically accept it.
- Accepted answers award 25 XP. The earliest eligible visible answer on the question earns 10 additional XP if accepted. The earliest answer is evaluated at the time of acceptance. Questions and answers earn 3 XP per helpful vote. Moderator verification earns 40 XP and changes to reviewed content invalidate the active review. Ledger events are idempotent with compensating revisions.
- Contributor matching uses campus (40), topic (35), reputation (up to 10 at 500 XP), activity in the last 14 days (10), and exact case-insensitive language (5). Missing inputs earn zero for that component. A question can notify up to three available candidates at 50 or more points, with deterministic ties and recipient limits. Settings saves and contribution activity update availability recency.
- An attached link and a moderator review are distinct. A review can require changes, have a due date, or become stale. Public query paths exclude moderated content even when viewed by a moderator browsing the public UI.
- Supabase Realtime refreshes the board when permitted question changes arrive. The refresh control and ordinary navigation also fetch fresh data.

## Beta choices

Onboarding uses a single form in the requested order. The available guide queue is shared with the public unanswered queue. Account restrictions and moderation role provisioning use trusted operations. Cross-user blocking rules are respected by matching when blocks are present. A member-facing block tool and a correction approval workflow are outside the implemented beta.

The standalone brand SVGs use the supplied overlapping dialogue marks and palette. The homepage photo is an editorial illustration generated for CampusRelay. Directory seeds do not contain accounts, answers or engagement statistics.
