# CampusRelay architecture

Next.js App Router server components render public pages. Search, topic, university and status filters use shareable URLs. The browser uses JavaScript for form feedback, similar-question suggestions, and board refresh. The Supabase server client binds the current session to database reads and writes.

Supabase PostgreSQL owns the core state transitions. Mutation functions use the authenticated identity, check authority, acquire consistent row locks and commit related changes together. The accepted-answer foreign key also enforces that an answer belongs to its question. Search uses a stored full-text document and bounded results.

## Community rules

- Questions, answers, and comments start pending. An administrator can edit, approve, or reject them. Member edits to a question or answer return it to the queue. Existing published records retain their publication state during migration. Only approved, visible rows appear in public reads.
- A published question starts open. Its first approved answer moves it into discussion, and acceptance moves it into resolved. Rejecting, hiding, or materially editing an accepted answer reverses its acceptance XP. Restoring an answer does not automatically accept it.
- Accepted answers award 25 XP. The earliest eligible visible answer on the question earns 10 additional XP if accepted. The earliest answer is evaluated at the time of acceptance. Questions and answers earn 3 XP per helpful vote. Moderator verification earns 40 XP and changes to reviewed content invalidate the active review. Ledger events are idempotent with compensating revisions.
- On approval, matching ranks available, opted-in accounts with the Guide role by campus (32), declared topic expertise (20), relevant helpful votes (22), recent answer speed and response to prior matches (16), badges (8), and language (2). It requires relevant affinity, skips suspended and blocked accounts, and sends at most three deduplicated notifications per question and five per Guide in 24 hours.
- A visitor without an account can post one anonymous question. It has no author, publishes immediately, appears on the board for one day and then becomes invisible to every public read. Signed-in members can answer and comment; those replies are deleted with it, and acceptance XP is reversed before deletion. Guests cannot answer. Repeated posts from one visitor hash are rate limited.
- Recommended answers use a logarithmic helpful-vote score plus skill badges and a current moderator review. An accepted answer comes first in both Recommended and Newest. The author or an administrator can accept an answer.
- An attached link and a moderator review are distinct. A review can require changes, have a due date, or become stale. Public query paths exclude moderated content even when viewed by a moderator browsing the public UI.
- Supabase Realtime refreshes the board when approved question changes arrive. A public version counter also invalidates the board when a question becomes invisible. Its event carries no question data. The refresh control and ordinary navigation also fetch fresh data.

## Beta choices

Onboarding uses two steps. Administrators use the existing sign-in and manage submissions, member roles, badges, restrictions, and resources in `/admin`. Users can set contributor preferences, and administrators determine the Guide role.

The standalone brand SVGs use the supplied overlapping dialogue marks and palette. The homepage photo is an editorial illustration generated for CampusRelay. Directory seeds do not contain accounts, answers or engagement statistics.
