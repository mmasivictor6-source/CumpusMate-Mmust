CAMPUSMOJA — MMUST COMMUNITY PLATFORM UPDATE

FILES IN THIS PACKAGE
- index.html: CampusMoja branding, refreshed community sections, moderation interface and password recovery screens.
- supabase.js: Existing authentication, approved-student access, profiles, feed, media, comments, inbox and password-reset flow.
- campusmoja.js: Supabase-connected Confessions, Marketplace, Lost & Found, Events, Find Friends, Polls, Student Hustles, advertising requests and admin moderation queue.
- CampusMoja-Community-Modules.sql: Additive database migration for the new community modules.

IMPORTANT: BACK UP FIRST
1. In GitHub, download or copy your current index.html and supabase.js before replacing them.
2. Keep the existing Supabase URL and publishable key in supabase.js. Never use a service-role or secret key in browser code.
3. Do not delete or recreate your existing Supabase tables.

INSTALL DATABASE MIGRATION
1. Open Supabase Dashboard > SQL Editor.
2. Create a new query and paste the complete CampusMoja-Community-Modules.sql file.
3. Run it once as the project owner.
4. Confirm that the query completes successfully before deploying the website files.
5. The migration adds new tables/views and security policies. It does not replace profiles, posts, likes, comments, applications, roles, conversations or messages.

INSTALL WEBSITE FILES
1. Upload index.html, supabase.js and campusmoja.js to the same folder in the GitHub Pages repository (the repository root if index.html is in the root).
2. Replace the old index.html and supabase.js with the supplied updated versions.
3. Add campusmoja.js as a new file.
4. Commit the changes and wait for GitHub Pages to deploy.

FEATURE BEHAVIOUR
- Existing authentication, student application approval, feed, photo/video posts, comments, profile pictures, private messaging and unread-message badge are retained.
- Forgot password sends a Supabase recovery email. In Supabase Authentication > URL Configuration, ensure the deployed GitHub Pages URL is included in the allowed redirect URLs. Test the recovery link before announcing it.
- Confessions are anonymous to other students. The database retains author_id privately for administrator moderation; administrators can identify the submitter. Confessions appear only after admin approval.
- Marketplace, Lost & Found, Events, Find Friends, Polls and Student Hustles submissions are stored in Supabase and remain pending until an administrator approves them.
- Polls allow one vote per approved student. Results show aggregate counts, not voter identities.
- Advertising requests are private to the requester and administrators. Submitting a request does not collect M-Pesa payment or activate an advert. The displayed package prices are proposed prices only.
- The admin dashboard now includes a community moderation queue. Student registration approval remains separate from content approval.

TEST CHECKLIST
1. Run the SQL migration successfully.
2. Deploy all three website files together.
3. Sign in with an approved student account and test creating one item in each section.
4. Sign in as the admin and approve/reject test submissions from the moderation queue.
5. Confirm approved submissions become visible to another approved student account.
6. Test a poll with two approved accounts; confirm a student cannot vote twice.
7. Test that a confession wall entry shows no author name to students, while it appears in the admin moderation queue.
8. Test a password reset using an account you control.
9. Test existing feed, photo/video uploads, comments, profiles and private messages to confirm they still work.

SECURITY AND LIMITATIONS
- Only approved students can submit community content. Existing admin roles are used for moderation.
- The platform uses the existing student_applications and user_roles tables created by the earlier CampusMate setup.
- Marketplace contact details are optional but visible to approved students when supplied. Students should avoid publishing sensitive personal information.
- Content moderation is manual. Do not advertise the modules as fully moderated until the admin process is regularly monitored.
- M-Pesa, automatic advert billing, image uploads for marketplace/events, in-app reporting and notifications for newly approved submissions are not included in this release.
- Browser-side checks do not replace testing against the live Supabase project. Keep a backup and test with separate student/admin accounts.
