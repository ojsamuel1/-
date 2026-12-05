(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cfg=window.OJ_SAMUEL_CONFIG;
let sb,user,profile;
function msg(s){$('dashboard-message').textContent=s}
function header(){const el=$('site-header');if(el)el.innerHTML=`<div class="topbar"><div class="wrap nav"><a class="brand" href="index.html"><img src="./oj-samuel-mg-logo.png" alt="OJ SAMUEL"><span>OJ SAMUEL</span></a><nav class="navlinks"><a href="games.html">Games</a><a href="tournaments.html">Tournaments</a><a href="live.html">Live</a><a href="rankings.html">Rankings</a><a href="players.html">Players</a></nav><div class="navactions"><a class="btn ghost" href="index.html">Website</a></div></div></div>`}
function footer(){const el=$('site-footer');if(el)el.innerHTML=`<div class="wrap footer"><div><b>OJ SAMUEL MGC</b><p class="muted">Your skill. Your stage. Your legacy.</p><small>© ${new Date().getFullYear()} OJ SAMUEL</small></div><div class="footerlinks"><a href="rules.html">Rules</a><a href="support.html">Support</a><a href="privacy.html">Privacy</a></div></div>`}
function listEmpty(t){return `<div class="empty">${esc(t)}</div>`}
async function init(){
 header();footer();
 if(!window.supabase||!cfg?.SUPABASE_URL||!cfg?.SUPABASE_ANON_KEY){msg('Account connection is not configured.');return}
 sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 const {data:{session},error}=await sb.auth.getSession();
 if(error||!session){msg('Please sign in to access your player dashboard.');$('auth-status').textContent='You are not signed in.';$('overview-registrations').innerHTML=listEmpty('Sign in to view your personal competition overview.');$('my-tournaments').innerHTML=listEmpty('Sign in to view your tournaments.');$('my-matches').innerHTML=listEmpty('Sign in to view your matches.');return}
 user=session.user;$('player-email').textContent=user.email||'';$('auth-status').textContent=`Signed in as ${user.email||'your OJ SAMUEL account'}`;$('welcome').textContent='Welcome to your command centre';msg('Your player account is connected.');
 await loadProfile();
 await Promise.all([loadAvailableTournaments(),loadRegistrations()]);
 $('profile-form').addEventListener('submit',saveProfile);
 $('signout-btn').addEventListener('click',async()=>{await sb.auth.signOut();location.href='login.html'});
 $('password-reset').addEventListener('click',async()=>{const {error}=await sb.auth.resetPasswordForEmail(user.email,{redirectTo:location.origin+location.pathname});msg(error?error.message:'Password reset email requested. Check your inbox.');});
}
async function loadProfile(){
 const {data,error}=await sb.from('profiles').select('id,player_id,display_name,country,avatar_url,created_at').eq('id',user.id).maybeSingle();
 if(error){
  $('player-id').textContent='Unavailable';
  $('profile-message').textContent='Profile load error: '+error.message;
  return;
 }
 profile=data;
 if(!data){
  $('player-id').textContent='Not assigned';
  $('profile-message').textContent='No player profile is linked to this account yet. Please contact competition support.';
  return;
 }
 $('player-id').textContent=data.player_id||'Not assigned';
 const name=data.display_name||user.user_metadata?.display_name||'OJ SAMUEL Player';
 $('player-name').textContent=name;
 $('profile-name').value=data.display_name||'';
 $('profile-country').value=data.country||'';
 if(data.avatar_url){
  $('player-avatar').innerHTML=`<img src="${esc(data.avatar_url)}" alt="Player profile picture">`;
 }else{
  $('player-avatar').textContent=(name.trim().slice(0,2)||'OJ').toUpperCase();
 }
}
async function saveProfile(e){
 e.preventDefault();
 const name=$('profile-name').value.trim();
 const country=$('profile-country').value.trim();
 const file=$('profile-avatar-file')?.files?.[0];
 if(!name){$('profile-message').textContent='Enter your display name.';return;}
 if(!profile?.id){$('profile-message').textContent='Your player profile could not be found. Your Player ID has not been changed.';return;}
 let avatarUrl=profile.avatar_url||null;
 if(file){
  if(file.size>5*1024*1024){$('profile-message').textContent='Image must be 5 MB or smaller.';return;}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){$('profile-message').textContent='Choose a JPG, PNG or WebP image.';return;}
  const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
  const path=`${user.id}/avatar-${Date.now()}.${ext}`;
  $('profile-message').textContent='Uploading your profile picture…';
  const up=await sb.storage.from('player-avatars').upload(path,file,{upsert:false,contentType:file.type});
  if(up.error){$('profile-message').textContent='Image upload failed: '+up.error.message;return;}
  const pub=sb.storage.from('player-avatars').getPublicUrl(path);
  avatarUrl=pub.data.publicUrl;
 }
 const payload={display_name:name,country:country||null,avatar_url:avatarUrl};
 const {data,error}=await sb.from('profiles').update(payload).eq('id',user.id).select('id,player_id,display_name,country,avatar_url,created_at').maybeSingle();
 if(error){$('profile-message').textContent='Could not save profile: '+error.message;return;}
 if(!data){$('profile-message').textContent='Profile was not updated. Check your profile access policy.';return;}
 profile=data;
 $('profile-message').textContent='Profile saved successfully. Your Player ID remains '+data.player_id+'.';
 if($('profile-avatar-file'))$('profile-avatar-file').value='';
 await loadProfile();
}
function dateLabel(value){if(!value)return 'To be announced';const d=new Date(value);return Number.isNaN(d.getTime())?'To be announced':d.toLocaleString([], {dateStyle:'medium',timeStyle:'short'});}
function statusTag(status){const good=status==='approved';return `<span class="tag ${good?'green':''}">${esc(String(status||'pending').replaceAll('_',' '))}</span>`;}
async function loadAvailableTournaments(){
 const host=$('available-tournaments');if(!host)return;
 const {data,error}=await sb.from('tournaments')
  .select('id,title,game,format,max_players,registration_deadline,starts_at,entry_type,entry_fee,prize_description,rules,status,image_url')
  .eq('status','registration_open').order('starts_at',{ascending:true});
 if(error){host.innerHTML=listEmpty('Available tournaments could not be loaded: '+error.message);return;}
 if(!data?.length){host.innerHTML=listEmpty('There are no open tournaments right now. Check back for the next competition.');return;}
 const {data:myRegs,error:myRegsError}=await sb.from('tournament_registrations').select('tournament_id,status').eq('user_id',user.id);
 if(myRegsError){host.innerHTML=listEmpty('Your existing registrations could not be checked safely: '+myRegsError.message);return;}
 const registrationByTournament=Object.fromEntries((myRegs||[]).map(r=>[r.tournament_id,r.status]));
 host.innerHTML=data.map(t=>{
  const deadline=t.registration_deadline?`Registration closes ${dateLabel(t.registration_deadline)}`:'Registration deadline to be announced';
  const fee=t.entry_type==='paid'?`Paid entry · ${Number(t.entry_fee||0).toLocaleString()}`:'Free entry';
  const existingStatus=registrationByTournament[t.id];
  const registrationControl=existingStatus
   ? `<p class="notice">You already have a registration for this tournament: <b>${esc(existingStatus.replaceAll('_',' '))}</b>. Contact support if you need help changing it.</p>`
   : `<form class="dashboard-register-form" data-tournament="${esc(t.id)}"><label>In-game player ID<input name="game_player_id" maxlength="100" required placeholder="Enter your game ID"></label><button class="btn primary" type="submit">Register for this tournament</button><small class="tiny muted form-status" aria-live="polite"></small></form>`;
  return `<article class="tournament-player-card">${t.image_url?`<img class="tournament-player-image" src="${esc(t.image_url)}" alt="${esc(t.title)}">`:''}<div class="tournament-player-body"><span class="tag green">REGISTRATION OPEN</span><h4>${esc(t.title)}</h4><p class="muted">${esc(t.game)} · ${esc(String(t.format||'').replaceAll('_',' '))}</p><div class="tournament-facts"><span>${esc(fee)}</span><span>Capacity: ${Number(t.max_players)||'—'} players</span><span>Starts: ${esc(dateLabel(t.starts_at))}</span><span>${esc(deadline)}</span></div>${t.prize_description?`<p><b>Prize:</b> ${esc(t.prize_description)}</p>`:''}${t.rules?`<details class="tournament-rules"><summary>View competition rules</summary><p>${esc(t.rules)}</p></details>`:''}${registrationControl}</div></article>`;
 }).join('');
 host.querySelectorAll('.dashboard-register-form').forEach(form=>form.addEventListener('submit',registerFromDashboard));
}
async function registerFromDashboard(e){
 e.preventDefault();const form=e.currentTarget;const button=form.querySelector('button');const status=form.querySelector('.form-status');
 const gameId=form.elements.game_player_id.value.trim();
 const playerName=profile?.display_name?.trim()||user.user_metadata?.display_name||user.email?.split('@')[0]||'OJ SAMUEL Player';
 if(!gameId){status.textContent='Enter your in-game ID.';return;}
 button.disabled=true;status.textContent='Submitting registration…';
 const {error}=await sb.from('tournament_registrations').insert({tournament_id:form.dataset.tournament,user_id:user.id,player_name:playerName,game_player_id:gameId,status:'pending'});
 if(error){status.textContent=error.message;button.disabled=false;return;}
 status.textContent='Registration submitted. It is pending administrator review.';form.reset();
 await Promise.all([loadRegistrations(),loadAvailableTournaments()]);
}
async function withdrawRegistration(id,button){
 if(!confirm('Withdraw this pending tournament registration?'))return;
 button.disabled=true;
 const {error}=await sb.from('tournament_registrations').update({status:'withdrawn'}).eq('id',id).eq('user_id',user.id).eq('status','pending');
 if(error){alert('Could not withdraw registration: '+error.message);button.disabled=false;return;}
 await loadRegistrations();
}
async function loadRegistrations(){
 const {data:regs,error}=await sb.from('tournament_registrations').select('id,tournament_id,player_name,game_player_id,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false});
 if(error){$('my-tournaments').innerHTML=listEmpty('Tournament records are temporarily unavailable: '+error.message);$('overview-registrations').innerHTML=listEmpty('Could not load competition overview.');return;}
 const ids=(regs||[]).map(r=>r.tournament_id);let ts=[];
 if(ids.length){const res=await sb.from('tournaments').select('id,title,game,format,starts_at,registration_deadline,prize_description,rules,status').in('id',ids);if(res.error){$('my-tournaments').innerHTML=listEmpty('Your registrations loaded, but tournament details are unavailable.');return;}ts=res.data||[];}
 const byId=Object.fromEntries(ts.map(t=>[t.id,t]));
 const cards=(regs||[]).map(r=>{const t=byId[r.tournament_id]||{};const canWithdraw=r.status==='pending';return `<article class="player-list-item tournament-registration-item"><div>${statusTag(r.status)}<h3>${esc(t.title||'Tournament')}</h3><p class="muted">${esc(t.game||'Game pending')} · ${esc(String(t.format||'').replaceAll('_',' '))}</p><p class="tiny muted">Your in-game ID: ${esc(r.game_player_id)} · Registered ${esc(new Date(r.created_at).toLocaleDateString())}</p><p class="tiny muted">Starts: ${esc(dateLabel(t.starts_at))}</p>${t.prize_description?`<p class="tiny"><b>Prize:</b> ${esc(t.prize_description)}</p>`:''}${t.rules?`<details class="tournament-rules"><summary>Competition rules</summary><p>${esc(t.rules)}</p></details>`:''}${canWithdraw?`<button class="btn ghost withdraw-registration" data-registration="${esc(r.id)}" type="button">Withdraw registration</button>`:''}</div></article>`}).join('');
 const empty=listEmpty('You have not registered for a tournament yet. Explore the available competitions above.');
 $('my-tournaments').innerHTML=cards||empty;$('overview-registrations').innerHTML=(regs||[]).length?cards.split('</article>').slice(0,3).join('</article>')+'</article>':empty;
 $('stat-tournaments').textContent=String(regs?.length||0);
 $('my-tournaments').querySelectorAll('.withdraw-registration').forEach(b=>b.addEventListener('click',()=>withdrawRegistration(b.dataset.registration,b)));
 await loadMatches(regs||[]);
}
async function loadMatches(regs){
 if(!regs.length){$('my-matches').innerHTML=listEmpty('Your assigned fixtures will appear here after tournament approval and fixture generation.');$('stat-matches').textContent='0';$('stat-wins').textContent='0';$('stat-losses').textContent='0';return}
 const approved=regs.filter(r=>r.status==='approved');const ids=approved.map(r=>r.id);
 if(!ids.length){$('my-matches').innerHTML=listEmpty('Your registrations are awaiting approval. Matches appear after approval and fixture generation.');$('stat-matches').textContent='0';$('stat-wins').textContent='0';$('stat-losses').textContent='0';return}
 const [a,b]=await Promise.all([
 sb.from('tournament_matches').select('*').in('player1_registration_id',ids),
 sb.from('tournament_matches').select('*').in('player2_registration_id',ids)
 ]);
 if(a.error||b.error){$('my-matches').innerHTML=listEmpty('Match records are not available right now.');return}
 const matches=[...(a.data||[]),...(b.data||[])].filter((m,i,arr)=>arr.findIndex(x=>x.id===m.id)===i);
 const completed=matches.filter(m=>m.status==='completed');
 const wins=completed.filter(m=>m.winner_registration_id&&ids.includes(m.winner_registration_id)).length;
 const losses=completed.filter(m=>m.winner_registration_id&&!ids.includes(m.winner_registration_id)).length;
 $('stat-matches').textContent=String(completed.length);$('stat-wins').textContent=String(wins);$('stat-losses').textContent=String(losses);
 const html=matches.map(m=>{const t=regs.find(r=>r.id===m.player1_registration_id||r.id===m.player2_registration_id);return `<article class="player-list-item"><div><span class="tag ${m.status==='completed'?'green':''}">${esc(m.status)}</span><h3>Round ${m.round_number} · Match ${m.match_number}</h3><p class="muted">${esc(t?.player_name||'Your player')} · ${m.score1??'—'} : ${m.score2??'—'}</p></div><a class="text-link" href="tournaments.html">Match centre →</a></article>`}).join('');
 $('my-matches').innerHTML=html||listEmpty('Fixtures have not been generated yet.');
}
document.addEventListener('DOMContentLoaded',init);
})();