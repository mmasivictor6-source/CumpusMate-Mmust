CAMPUSMATE — PROFILE VIEW + PRIVATE MESSAGING UPDATE

FILES
- index.html: updated interface, clickable student profiles, private inbox and chat screen.
- supabase.js: profile loading, approved-student search, direct conversations, private messages and realtime refresh.
- CampusMate-private-messaging.sql: database tables, RPC functions and Row Level Security policies.

INSTALL
1. Back up the current working index.html and supabase.js in GitHub.
2. Replace the repository's index.html with the supplied updated index.html.
3. Replace the repository's supabase.js with the supplied updated supabase.js.
4. In Supabase Dashboard, open SQL Editor, create a new query, paste the complete contents of CampusMate-private-messaging.sql, and run it once.
5. Wait for the SQL Editor to report success. Do not invite students to use messaging until the SQL has completed successfully.
6. Reload the deployed CampusMate site and sign in using two approved student accounts to test.

WHAT THIS UPDATE ADDS
- Click a post author's name or picture to open their profile.
- Profile view shows picture, display name, course, year and up to 20 recent posts.
- Message button opens or reuses a one-to-one private conversation.
- Private inbox, student search, sending messages and realtime incoming-message refresh.
- Only approved students can search for or message other approved students. This first version does not include admin accounts in private chats.
- RLS restricts conversation and message reads to the two participants. Registration numbers and email addresses are not exposed by student search.

IMPORTANT
- Keep the existing Supabase publishable key in supabase.js. Never use an sb_secret_ or service_role key in browser code.
- The SQL expects the existing CampusMate tables/columns used by the current app: profiles, student_applications (user_id, status, full_name, course), and user_roles (user_id, role).
- The SQL adds policies for approved student profile visibility. Existing permissive policies, if any, are not automatically removed.
- Browser-side syntax checks do not replace testing against your live Supabase project. Test with two approved student accounts before launch.
