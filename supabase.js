// CampusMoja MMUST — real Supabase authentication, profiles, feed, media, likes and comments.
// Browser-safe publishable key only. Never place an sb_secret_ or service_role key here.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://cemnjsoqtwtaxjqolbhl.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_edsc6QdFTYmOCeIsKataQw_Yt2K3ywO';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.campusMateSupabase = supabase;

let currentUser = null;
let selectedImages = [];
let selectedVideo = null;
let profileCache = null;
let currentRole = null;
let applicationStatus = null;
let activeConversationId = null;
let activeChatChannel = null;
let messageNotificationChannel = null;
window.campusMateState = () => ({ user: currentUser, role: currentRole, applicationStatus });

const $ = (id) => document.getElementById(id);
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const initials = (name = 'S') => (name.trim()[0] || 'S').toUpperCase();
const fallbackAvatar = (name = 'S') =>
  `https://placehold.co/100x100/303a60/ffffff?text=${encodeURIComponent(initials(name))}`;
const setMessage = (id, text, error = false) => {
  const el = $(id);
  if (el) { el.textContent = text || ''; el.style.color = error ? '#fca5a5' : '#a8b1ca'; }
};
const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Just now' : date.toLocaleString();
};
const safeFileName = (name) => name.toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(-90);

function showAuthState(user) {
  currentUser = user || null;
  const signedOut = $('authSignedOut');
  const signedIn = $('authSignedIn');
  const headerButton = $('authHeaderButton');
  const headerAvatar = $('headerAvatar');
  if (signedOut) signedOut.hidden = !!user;
  if (signedIn) signedIn.hidden = !user;
  if (headerButton) headerButton.textContent = user ? 'My account' : 'Sign in';
  const displayName = user?.user_metadata?.display_name || user?.email || 'Student';
  if (headerAvatar) headerAvatar.textContent = initials(displayName);
  if ($('signedInEmail')) $('signedInEmail').textContent = user?.email || '';
  if (!user) {
    document.body.classList.remove('community-ready');
    document.body.classList.remove('auth-only');
  }
}

function updateCampusAccessView() {
  const allowed = !!currentUser && (isAdmin() || applicationStatus === 'approved');
  if (allowed) {
    document.body.classList.remove('auth-only');
    document.body.classList.add('community-ready');
    if (!$('home')?.classList.contains('active')) showView('home');
  } else {
    document.body.classList.remove('community-ready');
    document.body.classList.add('auth-only');
    showView('profile');
  }
}

async function loadProfile() {
  if (!currentUser) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', currentUser.id).maybeSingle();
  if (error) throw error;
  profileCache = data;
  const name = data?.display_name || currentUser.user_metadata?.display_name || 'CampusMoja student';
  const avatar = data?.avatar_url || fallbackAvatar(name);
  if ($('signedInName')) $('signedInName').textContent = name;
  if ($('profileDisplayName')) $('profileDisplayName').value = data?.display_name || '';
  if ($('profileCourse')) $('profileCourse').value = data?.course || '';
  if ($('profileYear')) $('profileYear').value = data?.year_of_study || '';
  if ($('profileAvatar')) $('profileAvatar').src = avatar;
  if ($('composerAvatar')) $('composerAvatar').src = avatar;
  if ($('headerAvatar')) {
    $('headerAvatar').textContent = initials(name);
    $('headerAvatar').style.backgroundImage = `url("${avatar}")`;
    $('headerAvatar').style.backgroundSize = 'cover';
    $('headerAvatar').style.backgroundPosition = 'center';
  }
  return data;
}

async function uploadPublicFile(bucket, file, folder) {
  const extension = safeFileName(file.name).split('.').pop() || 'bin';
  const path = `${currentUser.id}/${folder}-${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600', upsert: false, contentType: file.type || undefined
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

function renderMediaPreview() {
  const box = $('mediaPreview');
  if (!box) return;
  box.replaceChildren();
  [...selectedImages, ...(selectedVideo ? [selectedVideo] : [])].forEach(file => {
    const url = URL.createObjectURL(file);
    const element = file.type.startsWith('video/') ? document.createElement('video') : document.createElement('img');
    element.src = url;
    if (element.tagName === 'VIDEO') { element.muted = true; element.controls = true; }
    element.alt = file.name;
    box.append(element);
  });
}

function mediaMarkup(media = []) {
  if (!Array.isArray(media) || !media.length) return '';
  const items = media.map(item => {
    const url = escapeHtml(item.url || '');
    if (item.type === 'video') return `<video class="post-media" controls playsinline preload="metadata" src="${url}"></video>`;
    return `<a href="${url}" target="_blank" rel="noopener"><img class="post-media" loading="lazy" src="${url}" alt="CampusMoja post photo"></a>`;
  });
  return items.length > 1 ? `<div class="post-media-grid">${items.join('')}</div>` : items[0];
}

function renderPost(post, likedIds, likesCount) {
  const author = post.profiles || {};
  const name = author.display_name || 'CampusMoja student';
  const avatar = author.avatar_url || fallbackAvatar(name);
  const liked = likedIds.has(post.id);
  return `<article class="feed-post" id="post-${escapeHtml(post.id)}" data-post-id="${escapeHtml(post.id)}">
    <div class="post-head">
      <button class="profile-link" type="button" data-open-profile="${escapeHtml(post.user_id)}" aria-label="Open ${escapeHtml(name)} profile">
        <img class="post-author-avatar" src="${escapeHtml(avatar)}" alt="">
        <span><strong>${escapeHtml(name)}</strong><span class="muted tiny" style="display:block">${escapeHtml(author.course || 'MMUST student')} · ${escapeHtml(formatDate(post.created_at))}</span></span>
      </button>
    </div>
    ${post.body ? `<p class="post-text">${escapeHtml(post.body)}</p>` : ''}
    ${mediaMarkup(post.media)}
    <div class="post-actions">
      <button class="action like-button" type="button" data-like="${escapeHtml(post.id)}">${liked ? '♥ Liked' : '♡ Like'} · ${likesCount}</button>
      <button class="action" type="button" data-toggle-comments="${escapeHtml(post.id)}">💬 Read comments</button>
      <button class="action" type="button" data-share="${escapeHtml(post.id)}">↗ Share</button>
      ${currentUser?.id === post.user_id ? `<button class="action" type="button" data-delete-post="${escapeHtml(post.id)}">🗑 Delete</button>` : ''}
    </div>
    <section class="comment-panel" data-comments-panel="${escapeHtml(post.id)}" hidden>
      <div class="comment-list" data-comment-list="${escapeHtml(post.id)}"><p class="muted tiny">Open comments to load them.</p></div>
      <button class="action comment-load-more" type="button" data-load-more-comments="${escapeHtml(post.id)}" hidden>Load 20 more</button>
      ${currentUser ? `<form class="comment-form" data-comment-form="${escapeHtml(post.id)}"><input name="comment" maxlength="1000" required placeholder="Write a comment…"><button class="action" type="submit">Send</button></form>` : '<p class="muted tiny">Sign in to comment.</p>'}
    </section>
  </article>`;
}

const COMMENTS_PAGE_SIZE = 20;

async function loadComments(postId, append = false) {
  const panel = document.querySelector(`[data-comments-panel="${CSS.escape(postId)}"]`);
  const list = document.querySelector(`[data-comment-list="${CSS.escape(postId)}"]`);
  const moreButton = document.querySelector(`[data-load-more-comments="${CSS.escape(postId)}"]`);
  if (!panel || !list) return;
  const offset = append ? Number(panel.dataset.nextOffset || 0) : 0;
  if (!append) list.innerHTML = '<p class="muted tiny">Loading comments…</p>';
  if (moreButton) moreButton.disabled = true;
  try {
    const { data, error, count } = await supabase.from('post_comments')
      .select('id,post_id,user_id,body,created_at,profiles!post_comments_user_id_fkey(display_name)', { count: 'exact' })
      .eq('post_id', postId).order('created_at', { ascending: true })
      .range(offset, offset + COMMENTS_PAGE_SIZE - 1);
    if (error) throw error;
    const rows = data || [];
    const markup = rows.map(comment => {
      const commenter = comment.profiles || {};
      return `<div class="comment-item"><strong>${escapeHtml(commenter.display_name || 'Student')}:</strong> ${escapeHtml(comment.body)}</div>`;
    }).join('');
    if (!append) list.innerHTML = markup || '<p class="muted tiny">No comments yet. Start the conversation.</p>';
    else if (markup) list.insertAdjacentHTML('beforeend', markup);
    const loaded = offset + rows.length;
    panel.dataset.nextOffset = String(loaded);
    panel.dataset.totalComments = String(count ?? loaded);
    const toggle = document.querySelector(`[data-toggle-comments="${CSS.escape(postId)}"]`);
    if (toggle) toggle.textContent = `💬 Comments · ${count ?? loaded}`;
    if (moreButton) {
      moreButton.hidden = loaded >= (count ?? loaded) || rows.length === 0;
      moreButton.disabled = false;
      moreButton.textContent = `Load 20 more (${Math.max(0, (count ?? loaded) - loaded)} remaining)`;
    }
  } catch (error) {
    if (!append) list.innerHTML = `<p class="muted tiny">Could not load comments: ${escapeHtml(error.message)}</p>`;
    if (moreButton) moreButton.disabled = false;
  }
}

function isAdmin() {
  return currentRole === 'admin' || currentRole === 'super_admin';
}

function canUseCommunity() {
  return isAdmin() || applicationStatus === 'approved';
}

async function loadRoleAndApplication() {
  currentRole = null;
  applicationStatus = null;
  if (!currentUser) return;

  const { data: roleRow, error: roleError } = await supabase
    .from('user_roles').select('role').eq('user_id', currentUser.id).maybeSingle();
  if (roleError) console.warn('Could not read CampusMoja role:', roleError.message);
  currentRole = roleRow?.role || null;

  const adminNav = $('adminNavItem');
  if (adminNav) adminNav.hidden = !isAdmin();
  const leadershipNav = $('leadershipNavItem');
  if (leadershipNav) leadershipNav.hidden = !isAdmin();

  if (isAdmin()) {
    applicationStatus = 'approved';
    const statusBox = $('studentApplicationStatus');
    if (statusBox) { statusBox.hidden = false; statusBox.textContent = '🛡️ CampusMoja administrator account.'; }
    await loadAdminDashboard();
    updateCampusAccessView();
    return;
  }

  // Create a pending application from the registration details supplied at sign-up.
  await ensureStudentApplicationFromMetadata();
  const { data: application, error } = await supabase
    .from('student_applications')
    .select('status, registration_number, full_name')
    .eq('user_id', currentUser.id).maybeSingle();
  if (error) {
    console.warn('Application status:', error.message);
    setMessage('authMessage', 'Your account is signed in, but your application status could not be loaded. Contact the CampusMoja admin.', true);
  }
  applicationStatus = application?.status || null;
  const statusBox = $('studentApplicationStatus');
  if (statusBox) {
    statusBox.hidden = false;
    const messages = {
      pending: '⏳ Your MMUST application is pending manual review. You will get access after the admin approves it.',
      approved: '✅ Your student application has been approved. Welcome to CampusMoja!',
      rejected: 'Your application was not approved. Please contact the CampusMoja admin if you believe this is a mistake.'
    };
    statusBox.textContent = messages[applicationStatus] || 'No student application was found for this account. Sign out and contact the CampusMoja admin for help.';
  }
  updateCampusAccessView();
}

async function ensureStudentApplicationFromMetadata() {
  if (!currentUser || isAdmin()) return;
  const metadata = currentUser.user_metadata || {};
  const registration_number = String(metadata.registration_number || '').trim().toUpperCase();
  if (!registration_number) return;

  const { data: existing, error: readError } = await supabase
    .from('student_applications').select('user_id').eq('user_id', currentUser.id).maybeSingle();
  if (readError || existing) return;

  const { error } = await supabase.from('student_applications').upsert({
    user_id: currentUser.id,
    registration_number,
    full_name: String(metadata.display_name || '').trim(),
    course: String(metadata.course || '').trim(),
    year_of_study: String(metadata.year_of_study || '').trim(),
    status: 'pending'
  }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (error) {
    console.warn('Could not submit student application:', error.message);
    setMessage('authMessage', `Your account exists, but the student application was not submitted: ${error.message}`, true);
  }
}

function renderAdminApplications(rows) {
  const target = $('adminApplications');
  if (!target) return;
  if (!rows?.length) {
    target.innerHTML = '<div class="empty">No student applications have been submitted yet.</div>';
    return;
  }
  target.innerHTML = rows.map(row => `
    <article class="feed-post" data-application="${escapeHtml(row.user_id)}">
      <div class="section-head"><strong>${escapeHtml(row.full_name || 'Name not provided')}</strong><span class="tag">${escapeHtml(row.status)}</span></div>
      <p class="muted tiny">Registration: <strong>${escapeHtml(row.registration_number)}</strong><br>
      Course: ${escapeHtml(row.course)} · ${escapeHtml(row.year_of_study)}<br>
      Submitted: ${escapeHtml(formatDate(row.submitted_at))}</p>
      ${row.status === 'pending' ? `<div class="post-actions"><button class="btn primary" type="button" data-review="approved" data-user="${escapeHtml(row.user_id)}">Approve</button><button class="btn" type="button" data-review="rejected" data-user="${escapeHtml(row.user_id)}">Reject</button></div>` : ''}
    </article>`).join('');
}

async function loadAdminDashboard() {
  if (!isAdmin()) return;
  setMessage('adminMessage', 'Loading student applications…');
  const { data, error } = await supabase.from('student_applications')
    .select('user_id,registration_number,full_name,course,year_of_study,status,submitted_at')
    .order('submitted_at', { ascending: false });
  if (error) {
    setMessage('adminMessage', `Could not load applications: ${error.message}`, true);
    return;
  }
  const rows = data || [];
  const count = status => rows.filter(row => row.status === status).length;
  if ($('applicationTotal')) $('applicationTotal').textContent = String(rows.length);
  if ($('applicationPending')) $('applicationPending').textContent = String(count('pending'));
  if ($('applicationApproved')) $('applicationApproved').textContent = String(count('approved'));
  if ($('applicationRejected')) $('applicationRejected').textContent = String(count('rejected'));
  setMessage('adminMessage', `${rows.length} application(s). Verify registration details independently before approving.`);
  renderAdminApplications(rows);
}

async function reviewStudentApplication(userId, status) {
  if (!isAdmin() || !['approved', 'rejected'].includes(status)) return;
  const verb = status === 'approved' ? 'approve' : 'reject';
  if (!confirm(`Are you sure you want to ${verb} this student application?`)) return;
  const { error } = await supabase.from('student_applications').update({
    status, reviewed_by: currentUser.id, reviewed_at: new Date().toISOString()
  }).eq('user_id', userId);
  if (error) {
    setMessage('adminMessage', `Could not ${verb} application: ${error.message}`, true);
    return;
  }
  setMessage('adminMessage', `Application ${status}.`);
  await loadAdminDashboard();
}

async function loadFeed() {
  const feed = $('feed');
  if (!feed) return;
  if (!currentUser) {
    feed.innerHTML = '<div class="feed-empty">Sign in to view the MMUST community feed and interact with posts.</div>';
    return;
  }
  if (!canUseCommunity()) {
    feed.innerHTML = '<div class="feed-empty">Your account is awaiting MMUST student verification. The community feed will be available after admin approval.</div>';
    return;
  }
  feed.innerHTML = '<div class="feed-empty">Loading campus posts…</div>';
  const { data: posts, error } = await supabase
    .from('posts')
    .select('id,user_id,body,media,created_at,profiles!posts_user_id_fkey(display_name,course,avatar_url)')
    .order('created_at', { ascending: false }).limit(50);
  if (error) {
    feed.innerHTML = `<div class="feed-empty">Could not load posts: ${escapeHtml(error.message)}<br><small>Check that the CampusMoja SQL setup has been run.</small></div>`;
    return;
  }
  if (!posts?.length) {
    feed.innerHTML = '<div class="feed-empty">No posts yet. Be the first to share a campus moment! 📸</div>';
    return;
  }
  const ids = posts.map(p => p.id);
  const { data: likes, error: likesError } = await supabase.from('post_likes').select('post_id,user_id').in('post_id', ids);
  if (likesError) console.warn('Could not load post likes:', likesError.message);
  const likedIds = new Set((likes || []).filter(x => x.user_id === currentUser?.id).map(x => x.post_id));
  feed.innerHTML = posts.map(post => {
    const postLikes = (likes || []).filter(x => x.post_id === post.id);
    return renderPost(post, likedIds, postLikes.length);
  }).join('');
}

async function publishCampusPost() {
  if (!currentUser) { setMessage('feedMessage', 'Please sign in before publishing a post.', true); return; }
  if (!canUseCommunity()) { setMessage('feedMessage', 'Your MMUST student application must be approved before posting.', true); return; }
  const body = $('postText').value.trim();
  const button = $('publishPostButton');
  if (!body && !selectedImages.length && !selectedVideo) {
    setMessage('feedMessage', 'Write something or choose a photo/video first.', true); return;
  }
  if (selectedImages.length > 5) { setMessage('feedMessage', 'Choose no more than 5 photos per post.', true); return; }
  if (selectedVideo && selectedImages.length) { setMessage('feedMessage', 'Please publish either photos or one video in a post, not both.', true); return; }
  button.disabled = true;
  setMessage('feedMessage', 'Uploading your post… please keep this page open.');
  try {
    const media = [];
    for (const file of selectedImages) {
      if (!file.type.startsWith('image/')) throw new Error('One of the selected files is not an image.');
      if (file.size > 12 * 1024 * 1024) throw new Error('Each photo must be 12 MB or smaller.');
      media.push({ type: 'image', url: await uploadPublicFile('post-media', file, 'photo'), name: file.name });
    }
    if (selectedVideo) {
      if (!selectedVideo.type.startsWith('video/')) throw new Error('Please choose a video file.');
      if (selectedVideo.size > 100 * 1024 * 1024) throw new Error('Video must be 100 MB or smaller.');
      media.push({ type: 'video', url: await uploadPublicFile('post-media', selectedVideo, 'video'), name: selectedVideo.name });
    }
    const { error } = await supabase.from('posts').insert({ user_id: currentUser.id, body, media });
    if (error) throw error;
    $('postText').value = '';
    if ($('postImages')) $('postImages').value = '';
    if ($('postVideo')) $('postVideo').value = '';
    selectedImages = []; selectedVideo = null; $('mediaPreview')?.replaceChildren();
    setMessage('feedMessage', 'Your post has been published!');
    await loadFeed();
  } catch (error) {
    setMessage('feedMessage', error.message || 'Could not publish your post.', true);
  } finally { button.disabled = false; }
}

async function toggleLike(postId) {
  if (!currentUser) return alert('Please sign in to like posts.');
  if (!canUseCommunity()) return alert('Your MMUST student application must be approved first.');
  const { data: existing, error: findError } = await supabase.from('post_likes').select('post_id').eq('post_id', postId).eq('user_id', currentUser.id).maybeSingle();
  if (findError) return alert(findError.message);
  const result = existing
    ? await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', currentUser.id)
    : await supabase.from('post_likes').insert({ post_id: postId, user_id: currentUser.id });
  if (result.error) alert(result.error.message);
  else await loadFeed();
}

async function addComment(postId, body) {
  if (!currentUser) return alert('Please sign in to comment.');
  if (!canUseCommunity()) return alert('Your MMUST student application must be approved first.');
  const { error } = await supabase.from('post_comments').insert({ post_id: postId, user_id: currentUser.id, body });
  if (error) alert(error.message);
  else {
    const input = document.querySelector(`[data-comment-form="${CSS.escape(postId)}"] input[name="comment"]`);
    if (input) input.value = '';
    const panel = document.querySelector(`[data-comments-panel="${CSS.escape(postId)}"]`);
    if (panel) { panel.hidden = false; await loadComments(postId, false); }
  }
}

async function deletePost(postId) {
  if (!currentUser || !confirm('Delete this post? Uploaded media files may remain in storage until cleaned up.')) return;
  const { error } = await supabase.from('posts').delete().eq('id', postId).eq('user_id', currentUser.id);
  if (error) alert(error.message); else await loadFeed();
}

async function saveProfile() {
  if (!currentUser) return;
  const button = $('saveProfileButton');
  if (!button) return;
  button.disabled = true;
  setMessage('profileMessage', 'Saving your profile…');
  try {
    const display_name = $('profileDisplayName').value.trim();
    const course = $('profileCourse').value.trim();
    const year_of_study = $('profileYear').value || null;
    if (!display_name) throw new Error('Please enter your display name.');
    const file = $('avatarFile').files[0];
    let avatar_url = profileCache?.avatar_url || null;
    if (file) {
      if (!file.type.startsWith('image/')) throw new Error('Choose an image for your profile picture.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Profile picture must be 5 MB or smaller.');
      avatar_url = await uploadPublicFile('avatars', file, 'avatar');
    }
    const { error } = await supabase.from('profiles').upsert({
      id: currentUser.id, display_name, course, year_of_study, avatar_url, updated_at: new Date().toISOString()
    });
    if (error) throw error;
    await supabase.auth.updateUser({ data: { display_name, course, year_of_study } });
    $('avatarFile').value = '';
    await loadProfile();
    setMessage('profileMessage', 'Profile saved successfully.');
    await loadFeed();
  } catch (error) { setMessage('profileMessage', error.message || 'Could not save profile.', true); }
  finally { button.disabled = false; }
}

function isApprovedStudent() {
  return !!currentUser && applicationStatus === 'approved' && !isAdmin();
}

async function openStudentProfile(userId) {
  if (!currentUser || !canUseCommunity()) return alert('Sign in with an approved student account to view student profiles.');
  if (!userId) return;
  showView('studentProfile');
  const target = $('studentProfileContent');
  target.innerHTML = '<div class="empty">Loading student profile…</div>';
  const { data: profile, error } = await supabase.from('profiles')
    .select('id,display_name,course,year_of_study,avatar_url').eq('id', userId).maybeSingle();
  if (error || !profile) {
    target.innerHTML = `<div class="empty">Could not load this profile: ${escapeHtml(error?.message || 'Profile not found.')}</div>`;
    return;
  }
  const name = profile.display_name || 'CampusMoja student';
  const avatar = profile.avatar_url || fallbackAvatar(name);
  const { data: posts, error: postsError } = await supabase.from('posts')
    .select('id,user_id,body,media,created_at').eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(20);
  target.innerHTML = `
    <div class="profile-hero">
      <img src="${escapeHtml(avatar)}" alt="${escapeHtml(name)}">
      <div><h2>${escapeHtml(name)}</h2>
        <p class="muted">${escapeHtml(profile.course || 'MMUST student')} · ${escapeHtml(profile.year_of_study || 'Year not set')}</p>
        ${userId !== currentUser.id && isApprovedStudent() ? `<button class="btn primary" type="button" data-message-student="${escapeHtml(userId)}">💬 Message</button>` : '<span class="muted tiny">This is your profile.</span>'}
      </div>
    </div>
    <div class="profile-editor"><h3>Recent posts</h3>
      ${postsError ? `<p class="muted tiny">Could not load posts: ${escapeHtml(postsError.message)}</p>` : ''}
      ${posts?.length ? posts.map(post => `<article class="profile-post">
        <p class="muted tiny">${escapeHtml(formatDate(post.created_at))}</p>
        ${post.body ? `<p class="post-text">${escapeHtml(post.body)}</p>` : ''}
        ${mediaMarkup(post.media)}
      </article>`).join('') : '<div class="empty">No posts from this student yet.</div>'}
    </div>`;
}

async function startConversation(otherUserId) {
  if (!isApprovedStudent()) return alert('Only approved student accounts can start private conversations.');
  if (!otherUserId || otherUserId === currentUser.id) return;
  setMessage('messageStatus', 'Opening private conversation…');
  const { data, error } = await supabase.rpc('start_direct_conversation', { target_user_id: otherUserId });
  if (error) {
    setMessage('messageStatus', `Could not start conversation: ${error.message}`, true);
    return;
  }
  const conversationId = data;
  showView('messages');
  await loadInbox();
  await openConversation(conversationId);
}

async function openMessagesView() {
  showView('messages');
  await loadInbox();
}

async function refreshUnreadMessageBadge() {
  const badge = $('unreadMessageBadge');
  if (!badge || !currentUser || !isApprovedStudent()) {
    if (badge) badge.hidden = true;
    return;
  }
  const { data: memberships, error } = await supabase.from('conversation_participants')
    .select('conversation_id,last_read_at').eq('user_id', currentUser.id);
  if (error) { console.warn('Unread message count:', error.message); return; }
  let total = 0;
  for (const membership of memberships || []) {
    let query = supabase.from('messages').select('id', { count: 'exact', head: true })
      .eq('conversation_id', membership.conversation_id).neq('sender_id', currentUser.id);
    if (membership.last_read_at) query = query.gt('created_at', membership.last_read_at);
    const { count, error: countError } = await query;
    if (!countError) total += count || 0;
  }
  badge.textContent = total > 99 ? '99+' : String(total);
  badge.hidden = total === 0;
}

async function markConversationRead(conversationId) {
  if (!currentUser || !conversationId) return;
  const { error } = await supabase.from('conversation_participants')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId).eq('user_id', currentUser.id);
  if (error) console.warn('Could not mark conversation as read:', error.message);
  await refreshUnreadMessageBadge();
}

function subscribeToMessageNotifications() {
  if (messageNotificationChannel) supabase.removeChannel(messageNotificationChannel);
  if (!currentUser || !isApprovedStudent()) return;
  messageNotificationChannel = supabase.channel(`campusmate-notifications-${currentUser.id}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async payload => {
      const conversationId = payload.new?.conversation_id;
      if (!conversationId || payload.new?.sender_id === currentUser?.id) return;
      if (conversationId === activeConversationId) {
        await markConversationRead(conversationId);
        await loadMessages(conversationId);
      } else {
        await refreshUnreadMessageBadge();
        if ($('messages')?.classList.contains('active')) await loadInbox();
      }
    })
    .subscribe();
}

async function loadInbox() {
  const list = $('conversationList');
  if (!list) return;
  if (!isApprovedStudent()) {
    list.innerHTML = '<div class="empty">Private messaging is available after your student account is approved.</div>';
    return;
  }
  list.innerHTML = '<div class="empty">Loading conversations…</div>';
  const { data: mine, error } = await supabase.from('conversation_participants')
    .select('conversation_id,last_read_at').eq('user_id', currentUser.id);
  if (error) { list.innerHTML = `<div class="empty">Could not load inbox: ${escapeHtml(error.message)}</div>`; return; }
  if (!mine?.length) {
    list.innerHTML = '<div class="empty">No conversations yet. Open a student profile or search for someone to start chatting.</div>';
    await refreshUnreadMessageBadge();
    return;
  }
  const items = [];
  for (const row of mine) {
    const { data: participants, error: participantError } = await supabase.from('conversation_participants')
      .select('user_id').eq('conversation_id', row.conversation_id).neq('user_id', currentUser.id);
    if (participantError || !participants?.length) continue;
    const otherId = participants[0].user_id;
    const { data: profile } = await supabase.from('profiles')
      .select('id,display_name,course,avatar_url').eq('id', otherId).maybeSingle();
    const { data: latest } = await supabase.from('messages').select('body,created_at,sender_id')
      .eq('conversation_id', row.conversation_id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    let unreadQuery = supabase.from('messages').select('id', { count: 'exact', head: true })
      .eq('conversation_id', row.conversation_id).neq('sender_id', currentUser.id);
    if (row.last_read_at) unreadQuery = unreadQuery.gt('created_at', row.last_read_at);
    const { count: unreadCount } = await unreadQuery;
    items.push({ id: row.conversation_id, otherId, profile, latest, unreadCount: unreadCount || 0 });
  }
  list.innerHTML = items.length ? items.map(item => {
    const name = item.profile?.display_name || 'CampusMoja student';
    const avatar = item.profile?.avatar_url || fallbackAvatar(name);
    return `<button class="conversation-item ${activeConversationId === item.id ? 'active' : ''}" type="button" data-open-conversation="${escapeHtml(item.id)}">
      <img src="${escapeHtml(avatar)}" alt=""><span><strong>${escapeHtml(name)}</strong><small class="muted" style="display:block">${escapeHtml(item.latest?.body || 'Start a conversation')}</small></span>${item.unreadCount ? `<span class="tag">${item.unreadCount > 99 ? '99+' : item.unreadCount}</span>` : ''}
    </button>`;
  }).join('') : '<div class="empty">No conversations yet.</div>';
  await refreshUnreadMessageBadge();
}

async function openConversation(conversationId) {
  if (!isApprovedStudent()) return;
  activeConversationId = conversationId;
  const { data: participants, error } = await supabase.from('conversation_participants')
    .select('user_id').eq('conversation_id', conversationId).neq('user_id', currentUser.id);
  if (error || !participants?.length) { setMessage('messageStatus', error?.message || 'Conversation not found.', true); return; }
  const otherId = participants[0].user_id;
  const { data: profile } = await supabase.from('profiles').select('display_name,avatar_url')
    .eq('id', otherId).maybeSingle();
  const name = profile?.display_name || 'CampusMoja student';
  $('chatHeading').innerHTML = `<strong>${escapeHtml(name)}</strong>`;
  $('chatComposeForm').hidden = false;
  await markConversationRead(conversationId);
  await loadMessages(conversationId);
  await loadInbox();
  if (activeChatChannel) await supabase.removeChannel(activeChatChannel);
  activeChatChannel = supabase.channel(`campusmate-chat-${conversationId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, () => loadMessages(conversationId))
    .subscribe();
}

async function loadMessages(conversationId) {
  if (!conversationId || conversationId !== activeConversationId) return;
  const box = $('chatMessages');
  const { data, error } = await supabase.from('messages')
    .select('id,sender_id,body,created_at').eq('conversation_id', conversationId)
    .order('created_at', { ascending: true }).limit(100);
  if (error) { box.innerHTML = `<div class="empty">Could not load messages: ${escapeHtml(error.message)}</div>`; return; }
  box.innerHTML = data?.length ? data.map(message => `<div class="chat-bubble ${message.sender_id === currentUser.id ? 'mine' : ''}">
    ${escapeHtml(message.body)}<span class="chat-time">${message.sender_id === currentUser.id ? 'You · ' : ''}${escapeHtml(formatDate(message.created_at))}</span>
  </div>`).join('') : '<div class="empty">This is the beginning of your conversation. Say hello!</div>';
  box.scrollTop = box.scrollHeight;
}

async function sendPrivateMessage(body) {
  if (!isApprovedStudent() || !activeConversationId) return;
  const clean = String(body || '').trim();
  if (!clean || clean.length > 4000) return;
  const button = $('chatComposeForm')?.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  const { error } = await supabase.from('messages').insert({
    conversation_id: activeConversationId, sender_id: currentUser.id, body: clean
  });
  if (button) button.disabled = false;
  if (error) { setMessage('messageStatus', `Message not sent: ${error.message}`, true); return; }
  $('chatComposeForm').elements.message.value = '';
  setMessage('messageStatus', 'Message sent.');
  await loadMessages(activeConversationId);
  await loadInbox();
}

window.loadInbox = loadInbox;

async function searchStudents() {
  const input = $('studentSearchInput');
  const target = $('studentSearchResults');
  if (!input || !target || !isApprovedStudent()) return;
  const term = input.value.trim();
  if (term.length < 2) { target.innerHTML = ''; return; }
  target.innerHTML = '<p class="muted tiny">Searching approved students…</p>';
  const { data: applications, error } = await supabase.rpc('search_approved_students', { search_term: term });
  if (error) { target.innerHTML = `<p class="muted tiny">Search failed: ${escapeHtml(error.message)}</p>`; return; }
  if (!applications?.length) { target.innerHTML = '<p class="muted tiny">No matching approved students found.</p>'; return; }
  const profiles = applications;
  const byId = new Map(profiles.map(profile => [profile.user_id, profile]));
  target.innerHTML = applications.map(row => {
    const profile = byId.get(row.user_id) || {};
    const name = profile.display_name || row.full_name || 'CampusMoja student';
    const avatar = profile.avatar_url || fallbackAvatar(name);
    return `<div class="search-result"><img src="${escapeHtml(avatar)}" alt=""><span style="flex:1"><strong>${escapeHtml(name)}</strong><small class="muted" style="display:block">${escapeHtml(profile.course || row.course || '')}</small></span><button class="action" type="button" data-start-chat="${escapeHtml(row.user_id)}">Message</button><button class="action" type="button" data-search-profile="${escapeHtml(row.user_id)}">Profile</button></div>`;
  }).join('');
}

function bindUI() {
  $('showForgotPassword')?.addEventListener('click', () => {
    $('loginForm').hidden = true;
    $('passwordResetForm').hidden = false;
    $('newPasswordForm').hidden = true;
    setMessage('authMessage', 'Enter the email address linked to your account.');
  });
  $('backToLogin')?.addEventListener('click', () => {
    $('passwordResetForm').hidden = true;
    $('loginForm').hidden = false;
  });
  $('passwordResetForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const email = $('resetEmail').value.trim();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname
    });
    button.disabled = false;
    if (error) return setMessage('authMessage', error.message, true);
    setMessage('authMessage', 'If an account uses that email, a password-reset link has been sent. Check your inbox.');
    event.currentTarget.reset();
  });
  $('newPasswordForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const password = $('newPassword').value;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    const { error } = await supabase.auth.updateUser({ password });
    button.disabled = false;
    if (error) return setMessage('authMessage', error.message, true);
    event.currentTarget.hidden = true;
    event.currentTarget.reset();
    $('authSignedIn').hidden = true;
    $('authSignedOut').hidden = false;
    $('loginForm').hidden = false;
    $('signupForm').hidden = true;
    setMessage('authMessage', 'Your password has been updated. You can now sign in with the new password.');
  });
  $('showSignup')?.addEventListener('click', () => {
    $('signupForm').hidden = false; $('loginForm').hidden = true;
    setMessage('authMessage', 'Create your free CampusMoja account.');
  });
  $('showLogin')?.addEventListener('click', () => {
    $('signupForm').hidden = true; $('loginForm').hidden = false;
    setMessage('authMessage', 'Sign in to your CampusMoja account.');
  });
  $('signupForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, button = form.querySelector('button[type="submit"]');
    button.disabled = true; setMessage('authMessage', 'Creating your account…');
    const registration_number = $('signupRegNumber').value.trim().toUpperCase();
    const display_name = $('signupName').value.trim();
    const course = $('signupCourse').value.trim();
    const year_of_study = $('signupYear').value;
    const email = $('signupEmail').value.trim();
    const password = $('signupPassword').value;
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { emailRedirectTo: window.location.origin + window.location.pathname,
        data: { registration_number, display_name, course, year_of_study, campus: 'MMUST' } }
    });
    button.disabled = false;
    if (error) return setMessage('authMessage', error.message, true);
    if (data.session) {
      showAuthState(data.user); await afterLogin();
      setMessage('authMessage', 'Account created. Your MMUST application is awaiting admin review.');
    } else {
      setMessage('authMessage', 'Account created. Check your email to verify it. Your student application will be submitted when you first sign in.');
      form.reset();
    }
  });
  $('loginForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, button = form.querySelector('button[type="submit"]');
    button.disabled = true; setMessage('authMessage', 'Signing you in…');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: $('loginEmail').value.trim(), password: $('loginPassword').value
    });
    button.disabled = false;
    if (error) return setMessage('authMessage', error.message, true);
    showAuthState(data.user); await afterLogin();
    setMessage('authMessage', 'You are signed in. Welcome to CampusMoja!');
    form.reset();
  });
  $('signOutButton')?.addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) return setMessage('authMessage', error.message, true);
    if (activeChatChannel) { await supabase.removeChannel(activeChatChannel); activeChatChannel = null; }
    activeConversationId = null;
    showAuthState(null); profileCache = null; currentRole = null; applicationStatus = null; if ($('adminNavItem')) $('adminNavItem').hidden = true; if ($('leadershipNavItem')) $('leadershipNavItem').hidden = true; if ($('studentApplicationStatus')) $('studentApplicationStatus').hidden = true; document.body.classList.remove('community-ready','auth-only');
    setMessage('authMessage', 'You have signed out.');
  });
  $('saveProfileButton')?.addEventListener('click', saveProfile);
  $('avatarFile')?.addEventListener('change', event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setMessage('profileMessage', 'Choose an image file.', true); event.target.value = ''; return; }
    if (file.size > 5 * 1024 * 1024) { setMessage('profileMessage', 'Profile picture must be 5 MB or smaller.', true); event.target.value = ''; return; }
    $('profileAvatar').src = URL.createObjectURL(file);
  });
  $('publishPostButton')?.addEventListener('click', publishCampusPost);
  $('refreshApplicationsButton')?.addEventListener('click', loadAdminDashboard);
  $('adminApplications')?.addEventListener('click', async event => {
    const button = event.target.closest('[data-review]');
    if (button) await reviewStudentApplication(button.dataset.user, button.dataset.review);
  });
  $('postImages')?.addEventListener('change', event => {
    selectedImages = Array.from(event.target.files || []);
    selectedVideo = null; $('postVideo').value = '';
    if (selectedImages.length > 5) { selectedImages = selectedImages.slice(0,5); setMessage('feedMessage','Only the first 5 photos were selected.'); }
    renderMediaPreview();
  });
  $('postVideo')?.addEventListener('change', event => {
    selectedVideo = event.target.files?.[0] || null;
    selectedImages = []; $('postImages').value = '';
    renderMediaPreview();
  });
  $('feed')?.addEventListener('click', async event => {
    const likeButton = event.target.closest('[data-like]');
    const commentsButton = event.target.closest('[data-toggle-comments]');
    const moreCommentsButton = event.target.closest('[data-load-more-comments]');
    const shareButton = event.target.closest('[data-share]');
    const deleteButton = event.target.closest('[data-delete-post]');
    const profileButton = event.target.closest('[data-open-profile]');
    if (profileButton) await openStudentProfile(profileButton.dataset.openProfile);
    if (likeButton) await toggleLike(likeButton.dataset.like);
    if (commentsButton) {
      const postId = commentsButton.dataset.toggleComments;
      const panel = document.querySelector(`[data-comments-panel="${CSS.escape(postId)}"]`);
      if (panel) {
        const opening = panel.hidden;
        panel.hidden = !opening;
        if (opening && !panel.dataset.nextOffset) await loadComments(postId, false);
      }
    }
    if (moreCommentsButton) await loadComments(moreCommentsButton.dataset.loadMoreComments, true);
    if (shareButton) {
      const url = `${location.origin}${location.pathname}#post-${shareButton.dataset.share}`;
      try { await navigator.clipboard.writeText(url); alert('Post link copied!'); } catch { alert(url); }
    }
    if (deleteButton) await deletePost(deleteButton.dataset.deletePost);
  });
  $('feed')?.addEventListener('submit', async event => {
    const form = event.target.closest('[data-comment-form]');
    if (!form) return;
    event.preventDefault();
    const input = form.elements.comment;
    const body = input.value.trim();
    if (!body) return;
    await addComment(form.dataset.commentForm, body);
  });
  document.addEventListener('click', async event => {
    const messageButton = event.target.closest('[data-message-student], [data-start-chat]');
    const conversationButton = event.target.closest('[data-open-conversation]');
    const searchProfileButton = event.target.closest('[data-search-profile]');
    if (messageButton) await startConversation(messageButton.dataset.messageStudent || messageButton.dataset.startChat);
    if (conversationButton) await openConversation(conversationButton.dataset.openConversation);
    if (searchProfileButton) await openStudentProfile(searchProfileButton.dataset.searchProfile);
  });
  document.querySelector('[data-view="messages"]')?.addEventListener('click', loadInbox);
  $('studentSearchInput')?.addEventListener('input', () => {
    clearTimeout(window.campusMateSearchTimer);
    window.campusMateSearchTimer = setTimeout(searchStudents, 350);
  });
  $('chatComposeForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    await sendPrivateMessage(event.currentTarget.elements.message.value);
  });
}

async function ensureProfileFromMetadata(user) {
  const metadata = user.user_metadata || {};
  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    display_name: metadata.display_name || user.email?.split('@')[0] || 'CampusMoja student',
    course: metadata.course || '',
    year_of_study: metadata.year_of_study || null
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) console.warn('Profile bootstrap:', error.message);
}

async function afterLogin() {
  try { await ensureProfileFromMetadata(currentUser); await loadProfile(); }
  catch (error) { setMessage('profileMessage', error.message, true); }
  await loadRoleAndApplication();
  subscribeToMessageNotifications();
  await refreshUnreadMessageBadge();
  await loadFeed();
  window.dispatchEvent(new Event('campusmojaready'));
}

async function init() {
  bindUI();
  const { data: { session } } = await supabase.auth.getSession();
  showAuthState(session?.user || null);
  if (session?.user) await afterLogin(); else { document.body.classList.remove('community-ready','auth-only'); }
  supabase.auth.onAuthStateChange((event, sessionNow) => {
    const user = sessionNow?.user || null;
    showAuthState(user);
    if (event === 'PASSWORD_RECOVERY') {
      $('authSignedOut').hidden = false;
      $('authSignedIn').hidden = true;
      $('signupForm').hidden = true;
      $('loginForm').hidden = true;
      $('passwordResetForm').hidden = true;
      $('newPasswordForm').hidden = false;
      setMessage('authMessage', 'Choose a new password for your CampusMoja account.');
    } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      setTimeout(() => afterLogin(), 0);
    } else if (event === 'SIGNED_OUT') {
      if (activeChatChannel) { supabase.removeChannel(activeChatChannel); activeChatChannel = null; }
      if (messageNotificationChannel) { supabase.removeChannel(messageNotificationChannel); messageNotificationChannel = null; }
      if ($('unreadMessageBadge')) $('unreadMessageBadge').hidden = true;
      activeConversationId = null; profileCache = null; currentRole = null; applicationStatus = null; document.body.classList.remove('community-ready','auth-only'); if ($('adminNavItem')) $('adminNavItem').hidden = true; if ($('leadershipNavItem')) $('leadershipNavItem').hidden = true; if ($('studentApplicationStatus')) $('studentApplicationStatus').hidden = true;
    }
  });
}
init().catch(error => {
  console.error(error);
  setMessage('authMessage', `CampusMoja could not start: ${error.message}`, true);
});
