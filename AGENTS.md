# CampusRelay

Run lint, typecheck, tests and production build before release. Keep the Supabase publishable key separate from privileged project credentials and keep credentials out of tracked files. Put persistent schema changes in new migrations. New tables must have explicit privileges and RLS. Keep seed data limited to directories.

Use server components for public content by default. Check the session in server actions and keep mutation authorization in database functions. Maintain keyboard controls and responsive layouts. See docs/ARCHITECTURE.md and docs/SECURITY.md.
