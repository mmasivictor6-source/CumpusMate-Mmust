// CampusMoja official announcements and disciplinary notices.
// Uses the existing Supabase client and signed-in state; all access checks are enforced by SQL RPCs.
(() => {
  const db = window.campusMateSupabase;
  if (!db) { console.error('CampusMoja notices: Supabase client is not ready.'); return; }
  const $ = id => document.getElementById(id);
  const state = () => window.campusMateState?.() || {};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = value => value ? new Date(value).toLocaleString() : '';
  const isFounder = () => state().role === 'super_admin';
  const approved = () => !!state().user && (state().applicationStatus === 'approved' || ['admin','super_admin'].includes(state().role));
  const setStatus = (id, message, bad=false) => { const el=$(id); if(el){el.textContent=message;el.style.color=bad?'#fca5a5':'#a8b1ca';} };
  let allowedLeaderAudiences = [];

  function audienceOptions(select, allowed) {
    if (!select) return;
    const labels = {all:'All verified students',course:'Specific course / department',individual:'One verified student (private)'};
    select.innerHTML = allowed.map(a=>`<option value="${a}">${labels[a]}</option>`).join('');
    if (allowed.includes('all')) select.value='all'; else if (allowed.length) select.value=allowed[0];
  }
  function syncComposer(prefix) {
    const audience=$(prefix+'Audience')?.value;
    const course=$(prefix+'CourseWrap'); if(course)course.hidden=audience!=='course';
    const student=$(prefix+'StudentWrap'); if(student)student.hidden=audience!=='individual';
    if(audience!=='individual'){
      const id=$(prefix+'StudentId'); if(id)id.value='';
      const selected=$(prefix+'SelectedStudent'); if(selected)selected.textContent='No student selected.';
      const results=$(prefix+'StudentResults'); if(results)results.innerHTML='';
    }
  }
  async function searchStudents(prefix) {
    const input=$(prefix+'StudentSearch'), target=$(prefix+'StudentResults');
    if(!input||!target)return;
    const q=input.value.trim();
    if(q.length<2){target.innerHTML='<p class="muted tiny">Type at least 2 characters.</p>';return;}
    target.innerHTML='<p class="muted tiny">Searching approved students…</p>';
    const {data,error}=await db.rpc('campusmoja_search_notice_students',{p_query:q});
    if(error){target.innerHTML=`<p class="muted tiny">${esc(error.message)}</p>`;return;}
    target.innerHTML=(data||[]).length?(data||[]).map(s=>`<button type="button" class="action" data-notice-select="${prefix}" data-user-id="${esc(s.user_id)}" data-name="${esc(s.full_name)}" data-course="${esc(s.course||'')}">${esc(s.full_name)} · ${esc(s.registration_number||'No registration number')}${s.course?' · '+esc(s.course):''}</button>`).join('<br>'):'<p class="muted tiny">No approved student matched.</p>';
  }
  async function sendNotice(prefix, formId, statusId) {
    const form=$(formId); if(!form)return;
    const audience=$(prefix+'Audience')?.value;
    const target=audience==='all'?null:audience==='course'?$(prefix+'Course')?.value.trim():$(prefix+'StudentId')?.value;
    if(!audience)return setStatus(statusId,'You do not have permission to send notices.',true);
    if(audience==='course'&&!target)return setStatus(statusId,'Enter the exact course or department name.',true);
    if(audience==='individual'&&!target)return setStatus(statusId,'Search for and select an approved student first.',true);
    const title=$(prefix+'Title')?.value.trim()||'', body=$(prefix+'Body')?.value.trim()||'';
    if(title.length<2||body.length<2)return setStatus(statusId,'Enter a subject and message.',true);
    const button=form.querySelector('button[type="submit"]'); if(button)button.disabled=true;
    setStatus(statusId,'Sending notice securely…');
    try {
      const {data,error}=await db.rpc('campusmoja_send_official_notice',{p_type:$(prefix+'Type')?.value||'announcement',p_audience:audience,p_target:target,p_title:title,p_body:body});
      if(error)throw error;
      form.reset();
      const id=$(prefix+'StudentId'); if(id)id.value='';
      const selected=$(prefix+'SelectedStudent'); if(selected)selected.textContent='No student selected.';
      const results=$(prefix+'StudentResults'); if(results)results.innerHTML='';
      syncComposer(prefix);
      setStatus(statusId,`Notice sent successfully to ${Number(data?.recipient_count)||0} verified student(s).`);
      if(isFounder())await loadHistory();
    } catch(e) { setStatus(statusId,e.message||'Could not send the notice.',true); }
    finally { if(button)button.disabled=false; }
  }
  async function loadHistory() {
    const target=$('officialNoticeHistory'); if(!target||!isFounder())return;
    target.innerHTML='<p class="muted tiny">Loading notice history…</p>';
    const {data,error}=await db.rpc('campusmoja_official_notice_history');
    if(error){target.innerHTML=`<div class="empty">Could not load notice history: ${esc(error.message)}</div>`;return;}
    target.innerHTML=(data||[]).length?(data||[]).map(n=>`<article class="feed-post"><div class="post-head"><strong>${n.notice_type==='warning'?'⚠️ Disciplinary warning':'📣 Official announcement'}</strong><span class="muted tiny">${esc(date(n.created_at))}</span></div><h3>${esc(n.title)}</h3><p class="muted tiny">Audience: ${esc(n.audience_type)} · Delivered to ${Number(n.recipient_count)||0} student(s)</p></article>`).join(''):'<div class="empty">No official notices have been sent yet.</div>';
  }
  async function loadLeaderPermission() {
    const card=$('leaderNoticeComposerCard'); if(!card)return;
    if(isFounder()) { allowedLeaderAudiences=['all','course','individual']; card.hidden=false; $('leaderNoticeComposer')?.removeAttribute('hidden'); audienceOptions($('leaderNoticeAudience'),allowedLeaderAudiences); syncComposer('leaderNotice'); return; }
    if(!state().office?.position_key){card.hidden=true;return;}
    const {data,error}=await db.rpc('campusmoja_my_notice_permissions');
    if(error){card.hidden=false;setStatus('leaderNoticeStatus',error.message,true);return;}
    allowedLeaderAudiences=Array.isArray(data?.allowed_audiences)?data.allowed_audiences:[];
    card.hidden=false;
    if(!data?.can_send_notices||!allowedLeaderAudiences.length){
      $('leaderNoticeComposer')?.setAttribute('hidden','');
      setStatus('leaderNoticeStatus','Your office has not been granted official communication permission. Ask the Super Admin to assign your allowed audiences.');
      return;
    }
    $('leaderNoticeComposer')?.removeAttribute('hidden');
    audienceOptions($('leaderNoticeAudience'),allowedLeaderAudiences);
    syncComposer('leaderNotice');
  }
  async function loadLeadersForPermissions() {
    const select=$('noticePermissionLeader'); if(!select||!isFounder())return;
    const {data,error}=await db.rpc('campusmoja_list_leadership');
    if(error){setStatus('leaderNoticePermissionStatus',error.message,true);return;}
    select.innerHTML='<option value="">Choose an appointed leader…</option>'+(data||[]).map(l=>`<option value="${esc(l.user_id)}">${esc(l.full_name)} — ${esc(l.position_key)}</option>`).join('');
  }
  async function saveLeaderPermission(e) {
    e.preventDefault(); if(!isFounder())return;
    const userId=$('noticePermissionLeader')?.value;
    if(!userId)return setStatus('leaderNoticePermissionStatus','Choose an appointed leader.',true);
    const audiences=[...($('noticePermissionAudiences')?.selectedOptions||[])].map(o=>o.value);
    const {error}=await db.rpc('campusmoja_set_leader_notice_permission',{p_user_id:userId,p_can_send:audiences.length>0,p_audiences:audiences});
    if(error){setStatus('leaderNoticePermissionStatus',error.message,true);return;}
    setStatus('leaderNoticePermissionStatus',audiences.length?'Communication permissions saved.':'Communication permission removed.');
  }
  async function loadInbox() {
    const target=$('officialNoticeInbox'); if(!target)return;
    if(!state().user||!approved()){target.innerHTML='<div class="empty">Sign in with an approved account to view official notices.</div>';return;}
    target.innerHTML='<p class="muted tiny">Loading official notices…</p>';
    const {data,error}=await db.rpc('campusmoja_my_official_notices');
    if(error){target.innerHTML=`<div class="empty">Could not load official notices: ${esc(error.message)}</div>`;return;}
    const rows=data||[];
    target.innerHTML=rows.length?rows.map(n=>`<article class="feed-post"><div class="post-head"><strong>${n.notice_type==='warning'?'⚠️ Official warning':'📣 Official announcement'}</strong><span class="muted tiny">${esc(date(n.created_at))}</span></div><h3>${esc(n.title)}</h3><p class="post-text">${esc(n.body)}</p>${n.read_at?'<span class="tag">Read</span>':`<button type="button" class="action" data-notice-read="${esc(n.recipient_id)}">Mark as read</button>`}</article>`).join(''):'<div class="empty">You have no official notices.</div>';
  }
  async function markRead(id) {
    const {error}=await db.rpc('campusmoja_mark_notice_read',{p_recipient_id:id});
    if(error){alert(error.message);return;} await loadInbox();
  }
  function bindComposer(prefix, formId, statusId) {
    $(prefix+'Audience')?.addEventListener('change',()=>syncComposer(prefix));
    $(prefix+'StudentSearch')?.addEventListener('input',()=>searchStudents(prefix));
    $(formId)?.addEventListener('submit',e=>{e.preventDefault();sendNotice(prefix,formId,statusId);});
    syncComposer(prefix);
  }
  function bind() {
    bindComposer('adminNotice','adminNoticeForm','adminNoticeStatus');
    bindComposer('leaderNotice','leaderNoticeComposer','leaderNoticeStatus');
    $('leaderNoticePermissionForm')?.addEventListener('submit',saveLeaderPermission);
    $('refreshOfficialNoticeHistory')?.addEventListener('click',loadHistory);
    $('refreshOfficialNoticeInbox')?.addEventListener('click',loadInbox);
    document.addEventListener('click',e=>{
      const choice=e.target.closest('[data-notice-select]');
      if(choice){const p=choice.dataset.noticeSelect;$(p+'StudentId').value=choice.dataset.userId;$(p+'SelectedStudent').textContent=`Selected: ${choice.dataset.name}${choice.dataset.course?' · '+choice.dataset.course:''}`;$(p+'StudentResults').innerHTML='';}
      const read=e.target.closest('[data-notice-read]');if(read)markRead(read.dataset.noticeRead);
    });
  }
  document.addEventListener('DOMContentLoaded',bind);
  window.addEventListener('campusmojaview',e=>{
    if(e.detail==='admin'&&isFounder()){loadHistory();loadLeadersForPermissions();}
    if(e.detail==='leadership')loadLeaderPermission();
    if(e.detail==='messages')loadInbox();
  });
  window.addEventListener('campusmojaready',()=>{
    const active=document.querySelector('.panel-view.active')?.id;
    if(active==='admin'&&isFounder()){loadHistory();loadLeadersForPermissions();}
    if(active==='leadership')loadLeaderPermission();
    if(active==='messages')loadInbox();
  });
})();
