CAMPUSMATE MMUST — FIRST REAL BUILD

Files:
- index.html: CampusMate interface and all eight planned feature sections.
- supabase.js: Supabase browser client and real email/password sign-up, sign-in, sign-out.

BEFORE TESTING
1. The supplied Supabase Project URL and publishable key have already been inserted in supabase.js.
2. If Supabase reports an invalid API key, copy the complete publishable key from Settings > API Keys and replace the key in supabase.js.
3. Never put an sb_secret_... or service_role key in these files.

IMPORTANT
- This first integration makes authentication real. The feed, confessions, marketplace,
  lost & found, events, friends, polls, hustles and ad-request UI are still prototype
  interactions until their database operations and access policies are connected and tested.
- Email confirmation is enabled in the Supabase project. Set the final deployed website URL
  as the Site URL and add it to Redirect URLs in Authentication > URL Configuration.
- The earlier screenshot exposed part of a Supabase secret key. Rotate/revoke that secret
  in Supabase before production. Do not use it in this website.
- Do not invite real students until Row Level Security policies, moderation and account
  recovery have been tested.
