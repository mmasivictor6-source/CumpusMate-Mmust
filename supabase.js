// CampusMate MMUST — Supabase authentication (browser-safe publishable key only).
// Add your Project URL and Publishable key from Supabase Settings > API Keys.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://cemnjsoqtwtaxjqolbhl.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_edsc6QdFTYmOCeIsKataQw_Yt2K3ywO';

const configured = SUPABASE_URL.startsWith('https://') &&
  !SUPABASE_URL.includes('PASTE_') &&
  SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_') &&
  !SUPABASE_PUBLISHABLE_KEY.includes('PASTE_');

const message = (text, isError = false) => {
  const el = document.getElementById('authMessage');
  if (el) {
    el.textContent = text;
    el.style.color = isError ? '#fca5a5' : '#a8b1ca';
  }
};

const showAuthState = (user) => {
  const signedOut = document.getElementById('authSignedOut');
  const signedIn = document.getElementById('authSignedIn');
  const headerButton = document.getElementById('authHeaderButton');
  const avatar = document.getElementById('headerAvatar');
  if (signedOut) signedOut.hidden = !!user;
  if (signedIn) signedIn.hidden = !user;
  if (headerButton) headerButton.textContent = user ? 'My account' : 'Sign in';
  if (avatar) avatar.textContent = user ? (user.user_metadata?.display_name || user.email || 'S').charAt(0).toUpperCase() : 'G';
  const email = document.getElementById('signedInEmail');
  const name = document.getElementById('signedInName');
  if (email) email.textContent = user?.email || '';
  if (name) name.textContent = user?.user_metadata?.display_name || 'CampusMate student';
};

if (!configured) {
  message('Connection setup needed: add your Supabase Project URL and Publishable key inside supabase.js. Do not paste a secret/service-role key here.');
} else {
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.campusMateSupabase = supabase;

  const signupForm = document.getElementById('signupForm');
  const loginForm = document.getElementById('loginForm');
  document.getElementById('showSignup')?.addEventListener('click', () => {
    signupForm.hidden = false; loginForm.hidden = true; message('Create your free CampusMate account.');
  });
  document.getElementById('showLogin')?.addEventListener('click', () => {
    signupForm.hidden = true; loginForm.hidden = false; message('Sign in to your CampusMate account.');
  });

  signupForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = signupForm.querySelector('button[type="submit"]');
    button.disabled = true; message('Creating your account…');
    const display_name = document.getElementById('signupName').value.trim();
    const course = document.getElementById('signupCourse').value.trim();
    const year_of_study = document.getElementById('signupYear').value;
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: {
        emailRedirectTo: window.location.href.split('#')[0],
        data: { display_name, course, year_of_study, campus: 'MMUST' }
      }
    });
    button.disabled = false;
    if (error) return message(error.message, true);
    if (data.session) {
      showAuthState(data.user);
      message('Account created and signed in successfully.');
    } else {
      message('Account created. Check your email and click the verification link before signing in.');
      signupForm.reset();
    }
  });

  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true; message('Signing you in…');
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    button.disabled = false;
    if (error) return message(error.message, true);
    showAuthState(data.user); message('You are signed in. Welcome to CampusMate!');
    loginForm.reset();
  });

  document.getElementById('signOutButton')?.addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) return message(error.message, true);
    showAuthState(null); message('You have signed out.');
  });

  const { data: { session } } = await supabase.auth.getSession();
  showAuthState(session?.user || null);
  supabase.auth.onAuthStateChange((_event, sessionNow) => showAuthState(sessionNow?.user || null));
}
