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
 await Promise.all([loadProfile(),loadRegistrations()]);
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
async function loadRegistrations(){
 const {data:regs,error}=await sb.from('tournament_registrations').select('id,tournament_id,player_name,game_player_id,status,created_at').eq('user_id',user.id).order('created_at',{ascending:false});
 if(error){$('my-tournaments').innerHTML=listEmpty('Tournament records are temporarily unavailable.');$('overview-registrations').innerHTML=listEmpty('Could not load competition overview.');return}
 const ids=(regs||[]).map(r=>r.tournament_id);
 let ts=[];
 if(ids.length){const res=await sb.from('tournaments').select('id,title,game,format,starts_at,status,prize_description').in('id',ids);ts=res.data||[]}
 const byId=Object.fromEntries(ts.map(t=>[t.id,t]));
 const cards=(regs||[]).map(r=>{const t=byId[r.tournament_id]||{};return `<article class="player-list-item"><div><span class="tag">${esc(r.status)}</span><h3>${esc(t.title||'Tournament')}</h3><p class="muted">${esc(t.game||'Game pending')} · ${esc((t.format||'').replaceAll('_',' '))}</p><small class="muted">Registered ${new Date(r.created_at).toLocaleDateString()}</small></div><a class="text-link" href="tournaments.html">Details →</a></article>`}).join('');
 const empty=listEmpty('You have not registered for a tournament yet. Explore open competitions to get started.');
 $('my-tournaments').innerHTML=cards||empty;$('overview-registrations').innerHTML=cards?cards.slice(0,3):empty;
 $('stat-tournaments').textContent=String(regs?.length||0);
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