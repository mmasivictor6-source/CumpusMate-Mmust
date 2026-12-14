// CampusMoja community modules. Uses the existing browser-safe Supabase client from supabase.js.
(() => {
  const db = window.campusMateSupabase;
  if (!db) { console.error('CampusMoja: Supabase client was not initialized.'); return; }
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const state = () => window.campusMateState?.() || {};
  const approved = () => !!state().user && (state().applicationStatus === 'approved' || ['admin','super_admin'].includes(state().role));
  const admin = () => ['admin','super_admin'].includes(state().role);
  const office = () => state().office?.position_key || null;
  const canModerate = () => admin() || ['community_moderation_lead','communications_content_lead'].includes(office());
  const msg = (id, text, bad=false) => { const el=$(id); if(el){el.textContent=text;el.style.color=bad?'#fca5a5':'#a8b1ca';} };
  const date = value => value ? new Date(value).toLocaleString() : '';
  const statusTag = status => status && status !== 'approved' ? `<span class="tag">${esc(status)}</span>` : '';
  const needLogin = () => { if(!state().user){alert('Please sign in first.');window.showView?.('profile');return false;} if(!approved()){alert('Your MMUST student application must be approved before using this feature.');return false;} return true; };
  const contentKinds = ['market','lost_found','event','friend','poll','hustle'];
  const labels = {market:'Marketplace listing',lost_found:'Lost & Found report',event:'Campus event',friend:'Student interest card',poll:'Campus poll',hustle:'Student hustle',ad_request:'Advertising request'};

  async function insertContent(kind,title,body,details={}) {
    if(!needLogin()) return null;
    const {data,error}=await db.from('campusmoj_content').insert({kind,user_id:state().user.id,title:title.trim(),body:body.trim(),details}).select('id').single();
    if(error) throw error;
    return data;
  }
  async function loadProfiles(rows) {
    const ids=[...new Set(rows.map(r=>r.user_id).filter(Boolean))];
    if(!ids.length) return new Map();
    const {data,error}=await db.from('profiles').select('id,display_name,course,avatar_url').in('id',ids);
    if(error) throw error;
    return new Map((data||[]).map(p=>[p.id,p]));
  }
  function renderCard(row, profile, extra='') {
    const who=profile?.display_name || 'MMUST student';
    const own=row.user_id===state().user?.id;
    const details=row.details||{};
    return `<article class="feed-post"><div class="post-head"><strong>${esc(who)}</strong>${statusTag(row.status)}<span class="muted tiny"> · ${esc(date(row.created_at))}</span></div><h3 style="margin:9px 0 4px">${esc(row.title)}</h3>${row.body?`<p class="post-text">${esc(row.body)}</p>`:''}${extra}<div class="muted tiny">${esc(labels[row.kind]||'Community post')}${own?' · Your post':''}</div></article>`;
  }
  async function loadKind(kind,targetId) {
    const target=$(targetId); if(!target) return;
    if(!state().user){target.innerHTML='<div class="empty">Sign in with an approved MMUST account to view this section.</div>';return;}
    if(!approved()){target.innerHTML='<div class="empty">Your MMUST student application must be approved before you can use this section.</div>';return;}
    target.innerHTML='<p class="muted tiny">Loading…</p>';
    try {
      let q=db.from('campusmoj_content').select('*').eq('kind',kind).order('created_at',{ascending:false}).limit(100);
      if(!admin()) q=q.or(`status.eq.approved,user_id.eq.${state().user.id}`);
      const {data,error}=await q; if(error) throw error;
      const rows=data||[]; const profiles=await loadProfiles(rows);
      if(!rows.length){target.innerHTML='<div class="empty">Nothing here yet. Be the first to contribute!</div>';return;}
      target.innerHTML=rows.map(row=>{
        const d=row.details||{}; let extra='';
        if(kind==='market') extra=`<p class="muted tiny">Price: <strong>KSh ${esc(d.price||'Not specified')}</strong>${d.contact?` · Contact: ${esc(d.contact)}`:''}</p>`;
        if(kind==='lost_found') extra=`<p class="muted tiny">${esc(d.report_type||'')} · Last seen/found: ${esc(d.place||'Not specified')}</p>`;
        if(kind==='event') extra=`<p class="muted tiny">📅 ${esc(d.event_date||'Date TBA')} · 📍 ${esc(d.venue||'Venue TBA')}</p>`;
        if(kind==='friend') extra=`<p class="muted tiny">Interests: ${esc(d.interests||'')}</p>`;
        if(kind==='hustle') extra=`<p class="muted tiny">Service: ${esc(d.service||'')}</p>`;
        if(kind==='poll') extra=renderPoll(row);
        return renderCard(row,profiles.get(row.user_id),extra);
      }).join('');
      if(kind==='poll'){ for(const el of target.querySelectorAll('[data-poll-results]')) { try { await loadPollResults(el.dataset.pollResults,el); } catch(_) {} } }
    } catch(e){target.innerHTML=`<div class="empty">Could not load ${esc(labels[kind])}: ${esc(e.message)}</div>`;}
  }
  function renderPoll(row){
    const opts=Array.isArray(row.details?.options)?row.details.options:[];
    return `<div class="poll-options">${opts.map((o,i)=>`<button class="action" type="button" data-vote-poll="${esc(row.id)}" data-option="${i}">${esc(o)}</button>`).join(' ')}</div><div class="muted tiny" data-poll-results="${esc(row.id)}">Vote to see results. One vote per student.</div>`;
  }
  async function loadPollResults(id,target){
    const {data,error}=await db.from('campusmoj_poll_results').select('option_index,vote_count').eq('content_id',id);
    if(error) throw error;
    const map=new Map((data||[]).map(x=>[Number(x.option_index),Number(x.vote_count)]));
    const total=[...map.values()].reduce((a,b)=>a+b,0);
    const row=target.closest('.feed-post');
    const buttons=[...(row?.querySelectorAll('[data-vote-poll]')||[])];
    const opts=buttons.map(b=>b.textContent);
    target.innerHTML=opts.map((o,i)=>`${esc(o)} — ${map.get(i)||0} vote${(map.get(i)||0)===1?'':'s'} (${total?Math.round((map.get(i)||0)*100/total):0}%)`).join('<br>')||'No votes yet.';
  }
  async function loadConfessions(){
    const target=$('confessionList'); if(!target)return;
    if(!state().user){target.innerHTML='<div class="empty">Sign in with an approved student account to read confessions.</div>';return;}
    if(!approved()){target.innerHTML='<div class="empty">Your student application must be approved before you can read confessions.</div>';return;}
    target.innerHTML='<p class="muted tiny">Loading confessions…</p>';
    const {data,error}=await db.from('campusmoj_confession_wall').select('id,body,created_at').order('created_at',{ascending:false}).limit(100);
    if(error){target.innerHTML=`<div class="empty">${esc(error.message)}</div>`;return;}
    target.innerHTML=data?.length?data.map(c=>`<article class="feed-post"><p class="post-text">${esc(c.body)}</p><span class="muted tiny">Anonymous · ${esc(date(c.created_at))}</span></article>`).join(''):'<div class="empty">No approved confessions yet.</div>';
  }
  async function loadAdminQueue(){
    const target=$('leaderModerationQueue') || $('adminContentQueue'); if(!target||!canModerate())return;
    target.innerHTML='<p class="muted tiny">Loading pending community submissions…</p>';
    try{
      const {data,error}=await db.rpc('campusmoja_moderation_queue');
      if(error)throw error;
      const rows=data||[];
      const cards=rows.map(r=>`<article class="feed-post"><div><strong>${esc(r.is_confession?'Anonymous confession':(labels[r.item_kind]||r.item_kind))}</strong> · ${esc(date(r.created_at))}</div>${r.title?`<h3>${esc(r.title)}</h3>`:''}<p class="post-text">${esc(r.body||'')}</p>${r.details?`<pre class="muted tiny" style="white-space:pre-wrap">${esc(JSON.stringify(r.details,null,2))}</pre>`:''}<div class="post-actions"><button class="action" data-moderate-content="${esc(r.item_id)}" data-confession="${r.is_confession?'1':'0'}" data-status="approved">Approve</button><button class="action" data-moderate-content="${esc(r.item_id)}" data-confession="${r.is_confession?'1':'0'}" data-status="rejected">Reject</button></div></article>`).join('');
      target.innerHTML=cards||'<div class="empty">No pending submissions. The community queue is clear.</div>';
    }catch(e){target.innerHTML=`<div class="empty">Could not load moderation queue: ${esc(e.message)}</div>`;}
  }
  async function moderate(table,id,status,attribute){
    if(!canModerate())return alert('Community moderation permission required.');
    const confession=attribute==='1';
    const rpc=confession?'campusmoja_moderate_confession':'campusmoja_moderate_content';
    const args=confession?{p_confession_id:id,p_status:status}:{p_content_id:id,p_status:status};
    const {error}=await db.rpc(rpc,args);
    if(error){alert(error.message);return;}
    await loadAdminQueue();
    for(const [kind,target] of [['market','marketList'],['lost_found','lostList'],['event','eventList'],['friend','friendList'],['hustle','hustleList'],['poll','pollList']]) await loadKind(kind,target);
    await loadConfessions();
  }
  async function submitConfession(){
    if(!needLogin())return;
    const body=$('confessionText').value.trim();if(body.length<5)return msg('confessionMessage','Write at least 5 characters.',true);
    try{const {error}=await db.from('campusmoj_confessions').insert({author_id:state().user.id,body});if(error)throw error;$('confessionText').value='';msg('confessionMessage','Submitted anonymously. It will appear after admin review.');await loadAdminQueue();}
    catch(e){msg('confessionMessage',e.message,true);}
  }
  async function formSubmit(kind, fields, targetMessage){
    try{const result=await insertContent(kind,fields.title,fields.body||'',fields.details||{});if(!result)return;msg(targetMessage,'Submitted successfully. Your post is pending admin review.');return result;}
    catch(e){msg(targetMessage,e.message,true);}
  }
  const isFounder = () => state().role === 'super_admin';

  function syncNoticeAudienceFields(){
    const audience=$('officialNoticeAudience')?.value;
    if($('officialNoticeCourseWrap')) $('officialNoticeCourseWrap').hidden=audience!=='course';
    if($('officialNoticeStudentWrap')) $('officialNoticeStudentWrap').hidden=audience!=='individual';
    if(audience!=='individual' && $('officialNoticeStudentId')) $('officialNoticeStudentId').value='';
    if(audience!=='individual' && $('officialNoticeSelectedStudent')) $('officialNoticeSelectedStudent').textContent='No student selected.';
  }
  async function searchNoticeStudents(){
    const input=$('officialNoticeStudentSearch'), target=$('officialNoticeStudentResults');
    if(!input||!target||!isFounder())return;
    const query=input.value.trim();
    if(query.length<2){target.innerHTML='<div class="muted tiny">Type at least 2 characters to search.</div>';return;}
    target.innerHTML='<div class="muted tiny">Searching verified students…</div>';
    const {data,error}=await db.rpc('campusmoja_search_notice_students',{p_query:query});
    if(error){target.innerHTML=`<div class="empty">${esc(error.message)}</div>`;return;}
    const rows=data||[];
    target.innerHTML=rows.length?rows.map(s=>`<button type="button" class="action" data-notice-student-id="${esc(s.user_id)}" data-notice-student-name="${esc(s.full_name)}" data-notice-student-course="${esc(s.course||'')}">${esc(s.full_name)} · ${esc(s.registration_number||'No registration number')} ${s.course?`· ${esc(s.course)}`:''}</button>`).join('<br>'):'<div class="empty">No verified student matched that search.</div>';
  }
  async function loadOfficialNoticeHistory(){
    const target=$('officialNoticeHistory'); if(!target||!isFounder())return;
    target.innerHTML='<p class="muted tiny">Loading notice history…</p>';
    const {data,error}=await db.rpc('campusmoja_official_notice_history');
    if(error){target.innerHTML=`<div class="empty">Could not load notice history: ${esc(error.message)}</div>`;return;}
    target.innerHTML=(data||[]).length?(data||[]).map(n=>`<article class="feed-post"><div class="post-head"><strong>${esc(n.notice_type==='warning'?'⚠️ Warning':'📣 Announcement')}</strong><span class="muted tiny">${esc(date(n.created_at))}</span></div><h3>${esc(n.title)}</h3><p class="muted tiny">Audience: ${esc(n.audience_type)} · Delivered to ${Number(n.recipient_count)||0} student(s)</p></article>`).join(''):'<div class="empty">No official notices have been sent yet.</div>';
  }
  async function sendOfficialNotice(e){
    e.preventDefault(); if(!isFounder())return msg('officialNoticeStatus','Only the Founder / Super Admin can send official notices.',true);
    const audience=$('officialNoticeAudience').value;
    const target=audience==='all'?null:audience==='course'?$('officialNoticeCourse').value.trim():$('officialNoticeStudentId').value;
    if(audience==='course'&&!target)return msg('officialNoticeStatus','Enter the exact course or department name.',true);
    if(audience==='individual'&&!target)return msg('officialNoticeStatus','Search for and select a verified student first.',true);
    const title=$('officialNoticeTitle').value.trim(), body=$('officialNoticeBody').value.trim();
    if(title.length<2||body.length<2)return msg('officialNoticeStatus','Enter a subject and message.',true);
    const button=$('sendOfficialNoticeButton'); if(button)button.disabled=true;
    msg('officialNoticeStatus','Sending securely…');
    try{
      const {data,error}=await db.rpc('campusmoja_send_official_notice',{p_type:$('officialNoticeType').value,p_audience:audience,p_target:target,p_title:title,p_body:body});
      if(error)throw error;
      $('officialNoticeForm').reset(); $('officialNoticeStudentId').value=''; $('officialNoticeStudentResults').innerHTML=''; $('officialNoticeSelectedStudent').textContent='No student selected.'; syncNoticeAudienceFields();
      msg('officialNoticeStatus',`Notice sent successfully to ${Number(data?.recipient_count)||0} verified student(s).`);
      await loadOfficialNoticeHistory();
    }catch(err){msg('officialNoticeStatus',err.message||'Could not send the notice.',true);}
    finally{if(button)button.disabled=false;}
  }
  async function loadOfficialNoticeInbox(){
    const target=$('officialNoticeInbox'); if(!target)return;
    if(!state().user||!approved()){target.innerHTML='<div class="empty">Sign in with an approved student account to view official notices.</div>';return;}
    target.innerHTML='<p class="muted tiny">Loading official notices…</p>';
    const {data,error}=await db.rpc('campusmoja_my_official_notices');
    if(error){target.innerHTML=`<div class="empty">Could not load official notices: ${esc(error.message)}</div>`;return;}
    const rows=data||[];
    target.innerHTML=rows.length?rows.map(n=>`<article class="feed-post"><div class="post-head"><strong>${esc(n.notice_type==='warning'?'⚠️ Official warning':'📣 Official announcement')}</strong><span class="muted tiny">${esc(date(n.created_at))}</span></div><h3>${esc(n.title)}</h3><p class="post-text">${esc(n.body)}</p>${n.read_at?'<span class="tag">Read</span>':`<button type="button" class="action" data-notice-read="${esc(n.recipient_id)}">Mark as read</button>`}</article>`).join(''):'<div class="empty">You have no official notices.</div>';
  }
  async function markOfficialNoticeRead(id){
    const {error}=await db.rpc('campusmoja_mark_notice_read',{p_recipient_id:id});
    if(error){alert(error.message);return;} await loadOfficialNoticeInbox();
  }

  async function loadSection(id){
    if(id==='confessions')return loadConfessions();
    if(id==='market')return loadKind('market','marketList');
    if(id==='lost')return loadKind('lost_found','lostList');
    if(id==='events')return loadKind('event','eventList');
    if(id==='friends')return loadKind('friend','friendList');
    if(id==='polls')return loadKind('poll','pollList');
    if(id==='hustles')return loadKind('hustle','hustleList');
    if(id==='admin'){await loadAdminQueue();if(isFounder()){if($('officialNoticeAdminCard'))$('officialNoticeAdminCard').hidden=false;await loadOfficialNoticeHistory();}return;}
    if(id==='messages')return loadOfficialNoticeInbox();
  }
  function bind(){
    $('confessionSubmit')?.addEventListener('click',submitConfession);
    $('marketForm')?.addEventListener('submit',async e=>{e.preventDefault();const ok=await formSubmit('market',{title:$('itemName').value,body:$('itemDescription').value,details:{price:$('itemPrice').value||'',contact:$('itemContact').value.trim()}},'marketMessage');if(ok){e.currentTarget.reset();await loadKind('market','marketList');}});
    $('lostForm')?.addEventListener('submit',async e=>{e.preventDefault();const ok=await formSubmit('lost_found',{title:$('lostItem').value,body:$('lostDescription').value,details:{report_type:$('lostType').value,place:$('lostPlace').value}},'lostMessage');if(ok){e.currentTarget.reset();await loadKind('lost_found','lostList');}});
    $('eventForm')?.addEventListener('submit',async e=>{e.preventDefault();const ok=await formSubmit('event',{title:$('eventName').value,body:$('eventDescription').value,details:{event_date:$('eventDate').value,venue:$('eventPlace').value}},'eventMessage');if(ok){e.currentTarget.reset();await loadKind('event','eventList');}});
    $('friendForm')?.addEventListener('submit',async e=>{e.preventDefault();let name=state().user?.user_metadata?.display_name||'MMUST student';const {data:profile}=await db.from('profiles').select('display_name').eq('id',state().user.id).maybeSingle();if(profile?.display_name)name=profile.display_name;const ok=await formSubmit('friend',{title:name,body:'Student interest card',details:{interests:$('friendInterest').value}},'friendMessage');if(ok){e.currentTarget.reset();await loadKind('friend','friendList');}});
    $('pollForm')?.addEventListener('submit',async e=>{e.preventDefault();const opts=$('pollOptionsInput').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,10);if(opts.length<2)return msg('pollMessage','Add at least two options, one per line.',true);const ok=await formSubmit('poll',{title:$('pollQuestion').value,body:'Campus poll',details:{options:opts}},'pollMessage');if(ok){e.currentTarget.reset();await loadKind('poll','pollList');}});
    $('hustleForm')?.addEventListener('submit',async e=>{e.preventDefault();const ok=await formSubmit('hustle',{title:$('hustleTitle').value,body:$('hustleDesc').value,details:{service:$('hustleCategory').value}},'hustleMessage');if(ok){e.currentTarget.reset();await loadKind('hustle','hustleList');}});
    $('adForm')?.addEventListener('submit',async e=>{e.preventDefault();const ok=await formSubmit('ad_request',{title:$('adRequestName').value,body:$('adRequestDetails').value,details:{package:$('adPackage').value,contact:$('adRequestContact').value}},'adRequestResult');if(ok)e.currentTarget.reset();});
    document.addEventListener('click',async e=>{
      const vote=e.target.closest('[data-vote-poll]');if(vote){if(!needLogin())return;vote.disabled=true;try{const {error}=await db.from('campusmoj_poll_votes').insert({content_id:vote.dataset.votePoll,user_id:state().user.id,option_index:Number(vote.dataset.option)});if(error)throw error;const target=vote.closest('.feed-post')?.querySelector(`[data-poll-results="${CSS.escape(vote.dataset.votePoll)}"]`);if(target)await loadPollResults(vote.dataset.votePoll,target);vote.closest('.poll-options')?.querySelectorAll('button').forEach(b=>b.disabled=true);}catch(err){alert(err.message.includes('duplicate')?'You have already voted in this poll.':err.message);vote.disabled=false;}}
      const c=e.target.closest('[data-moderate-content]');if(c)await moderate('campusmoj_content',c.dataset.moderateContent,c.dataset.status,c.dataset.confession);
    });
    document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>loadSection(button.dataset.view)));
    $('adminQueueRefresh')?.addEventListener('click',loadAdminQueue);
    $('officialNoticeAudience')?.addEventListener('change',syncNoticeAudienceFields);
    $('officialNoticeStudentSearch')?.addEventListener('input',searchNoticeStudents);
    $('officialNoticeForm')?.addEventListener('submit',sendOfficialNotice);
    $('refreshOfficialNoticeHistory')?.addEventListener('click',loadOfficialNoticeHistory);
    $('refreshOfficialNoticeInbox')?.addEventListener('click',loadOfficialNoticeInbox);
    document.addEventListener('click',async e=>{
      const student=e.target.closest('[data-notice-student-id]');if(student){$('officialNoticeStudentId').value=student.dataset.noticeStudentId;$('officialNoticeSelectedStudent').textContent=`Selected: ${student.dataset.noticeStudentName}${student.dataset.noticeStudentCourse?' · '+student.dataset.noticeStudentCourse:''}`;$('officialNoticeStudentResults').innerHTML='';}
      const read=e.target.closest('[data-notice-read]');if(read)await markOfficialNoticeRead(read.dataset.noticeRead);
    });
    syncNoticeAudienceFields();
  }
  document.addEventListener('DOMContentLoaded',bind);
  window.addEventListener('campusmojaready',()=>{
    const active=document.querySelector('.panel-view.active')?.id;
    if(active)loadSection(active);
  });
  window.addEventListener('campusmojaview',e=>{
    loadSection(e.detail);
    if(e.detail==='leadership' && canModerate()) loadAdminQueue();
  });
  // Expose only UI callbacks, not database credentials or privileged capabilities.
  window.submitConfession=submitConfession;
})();
