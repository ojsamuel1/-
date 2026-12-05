(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cfg=window.OJ_SAMUEL_CONFIG;
let sb,user,profile;
function msg(s){$('dashboard-message').textContent=s}
function header(){const el=$('site-header');if(el)el.innerHTML=`<div class="topbar"><div class="wrap nav"><a class="brand" href="index.html"><img src="./oj-samuel-mg-logo.png" alt="OJ SAMUEL"><span>OJ SAMUEL</span></a><nav class="navlinks"><a href="games.html">Games</a><a href="tournaments.html">Tournaments</a><a href="live.html">Live</a><a href="rankings.html">Rankings</a><a href="players.html">Players</a></nav><div class="navactions"><a class="btn primary" href="index.html">Return to Public Website</a></div></div></div>`}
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
 await Promise.all([loadAvailableTournaments(),loadRegistrations(),loadTeamManagement()]);
 $('profile-form').addEventListener('submit',saveProfile);
 $('refresh-matches')?.addEventListener('click',()=>loadRegistrations());
 $('refresh-notifications')?.addEventListener('click',()=>loadRegistrations());
 $('refresh-teams')?.addEventListener('click',loadTeamManagement);
 $('dashboard-team-create')?.addEventListener('submit',createDashboardTeam);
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
function renderTournamentProgress(regs,tournaments,matches=[]){
 const host=$('my-tournament-progress');if(!host)return;
 if(!regs?.length){host.innerHTML=listEmpty('Register for a competition to start tracking your tournament progress.');return;}
 const tById=Object.fromEntries((tournaments||[]).map(t=>[t.id,t]));
 const grouped=new Map();
 regs.forEach(r=>{if(!grouped.has(r.tournament_id))grouped.set(r.tournament_id,[]);grouped.get(r.tournament_id).push(r);});
 host.innerHTML=[...grouped.entries()].map(([tid,entries])=>{
  const t=tById[tid]||{};const approved=entries.some(r=>r.status==='approved');
  const pending=entries.some(r=>r.status==='pending');const rejected=entries.some(r=>r.status==='rejected');
  const tm=(matches||[]).filter(m=>m.tournament_id===tid);
  const completed=tm.filter(m=>m.status==='completed').length;
  const total=tm.length;const pct=total?Math.round(completed/total*100):0;
  const maxRound=tm.length?Math.max(...tm.map(m=>Number(m.round_number)||0)):0;
  let stage=!approved?(pending?'Awaiting registration approval':rejected?'Registration rejected':'Registration not approved'):!total?'Awaiting fixture generation':completed===total?'All assigned fixtures completed':`Round ${maxRound||1} · ${completed} of ${total} fixtures completed`;
  const regLabel=approved?'Approved':pending?'Pending approval':rejected?'Rejected':String(entries[0].status||'Unknown').replaceAll('_',' ');
  const start=t.starts_at?dateLabel(t.starts_at):'Not announced';
  return `<article class="tournament-progress-card"><div class="tournament-progress-card-head"><div><span class="tag ${approved?'green':''}">${esc(regLabel)}</span><h4>${esc(t.title||'Tournament')}</h4><p class="muted">${esc(t.game||'Game not listed')} · Starts: ${esc(start)}</p></div><span class="progress-count">${completed}/${total}</span></div><div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div><div class="progress-meta"><span>${esc(stage)}</span><b>${total?pct+'%':'—'}</b></div></article>`;
 }).join('');
}


function renderPlayerNotifications(regs=[],tournaments=[],matches=[]){
 const host=$('player-notifications');if(!host)return;
 const tById=Object.fromEntries((tournaments||[]).map(t=>[t.id,t]));
 const items=[];
 (regs||[]).forEach(r=>{
  const t=tById[r.tournament_id]||{};
  const title=t.title||'Your tournament';
  const status=String(r.status||'').toLowerCase();
  const detail=status==='approved'?'Your tournament registration has been approved.':
   status==='pending'?'Your registration is awaiting administrator review.':
   status==='rejected'?'Your tournament registration was not approved.':
   status==='withdrawn'?'Your tournament registration is withdrawn.':
   `Registration status: ${status.replaceAll('_',' ')||'unavailable'}.`;
  items.push({time:r.created_at,kind:'REGISTRATION',title,detail,href:'tournaments.html'});
 });
 (matches||[]).forEach(m=>{
  const t=tById[m.tournament_id]||{};
  const completed=String(m.status||'').toLowerCase()==='completed';
  items.push({time:m.updated_at||m.created_at,kind:completed?'OFFICIAL RESULT':'FIXTURE',title:t.title||'Tournament match',
   detail:completed?'An official completed match result is recorded in your Match History.':`A fixture is assigned · Round ${Number(m.round_number)||'—'} · Match ${Number(m.match_number)||'—'}.`,
   href:'#matches'});
 });
 items.sort((a,b)=>new Date(b.time||0)-new Date(a.time||0));
 if(!items.length){host.innerHTML=listEmpty('No personal competition updates yet. Your registration and fixture updates will appear here.');return;}
 host.innerHTML=items.slice(0,20).map(item=>{
  const date=item.time&&!Number.isNaN(new Date(item.time).getTime())?new Date(item.time).toLocaleString():'Date unavailable';
  return `<article class="player-notification-item"><div class="player-notification-top"><span class="tag">${esc(item.kind)}</span><time class="tiny muted">${esc(date)}</time></div><h3>${esc(item.title)}</h3><p class="muted">${esc(item.detail)}</p><a class="text-link" href="${esc(item.href)}">View details →</a></article>`;
 }).join('');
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
 renderTournamentProgress(regs||[],ts,[]);
 renderPlayerNotifications(regs||[],ts,[]);
 $('my-tournaments').querySelectorAll('.withdraw-registration').forEach(b=>b.addEventListener('click',()=>withdrawRegistration(b.dataset.registration,b)));
 await loadMatches(regs||[]);
}
async function loadMatches(regs){
 const host=$('my-matches');
 if(!regs.length){renderTournamentProgress(regs,[],[]);host.innerHTML=listEmpty('Your assigned fixtures will appear here after tournament approval and fixture generation.');$('my-match-history').innerHTML=listEmpty('No officially completed matches yet.');$('stat-matches').textContent='0';$('stat-wins').textContent='0';$('stat-losses').textContent='0';$('stat-winrate').textContent='0%';return}
 const approved=regs.filter(r=>r.status==='approved');const ids=approved.map(r=>r.id);
 if(!ids.length){host.innerHTML=listEmpty('Your registrations are awaiting approval. Matches appear after approval and fixture generation.');$('my-match-history').innerHTML=listEmpty('No officially completed matches yet.');$('stat-matches').textContent='0';$('stat-wins').textContent='0';$('stat-losses').textContent='0';$('stat-winrate').textContent='0%';return}
 const [a,b]=await Promise.all([
  sb.from('tournament_matches').select('*').in('player1_registration_id',ids),
  sb.from('tournament_matches').select('*').in('player2_registration_id',ids)
 ]);
 if(a.error||b.error){host.innerHTML=listEmpty('Match records could not be loaded: '+(a.error?.message||b.error?.message));return}
 const matches=[...(a.data||[]),...(b.data||[])].filter((m,i,arr)=>arr.findIndex(x=>x.id===m.id)===i).sort((x,y)=>new Date(x.created_at)-new Date(y.created_at)||x.round_number-y.round_number||x.match_number-y.match_number);
 if(!matches.length){host.innerHTML=listEmpty('Your fixtures have not been generated yet. Once the administrator creates the bracket, your matches will appear here.');$('my-match-history').innerHTML=listEmpty('No officially completed matches yet.');$('stat-matches').textContent='0';$('stat-wins').textContent='0';$('stat-losses').textContent='0';$('stat-winrate').textContent='0%';return}
 const matchIds=matches.flatMap(m=>[m.player1_registration_id,m.player2_registration_id]).filter(Boolean);
 const tournamentIds=[...new Set(matches.map(m=>m.tournament_id))];
 const [{data:players,error:playersError},{data:tournaments,error:tournamentsError}]=await Promise.all([
  sb.from('tournament_registrations').select('id,player_name,game_player_id,game_username,game_region,preferred_role,status').in('id',matchIds),
  sb.from('tournaments').select('id,title,game,format').in('id',tournamentIds)
 ]);
 if(playersError){host.innerHTML=listEmpty('Opponent details could not be loaded. Please refresh or contact support: '+playersError.message);return}
 const playerById=Object.fromEntries((players||[]).map(r=>[r.id,r]));
 const {data:roomRows,error:roomError}=await sb.from('match_connection_details').select('match_id,room_code,room_password,connection_note,updated_at').in('match_id',matches.map(m=>m.id));
 const roomByMatch=Object.fromEntries((roomRows||[]).map(r=>[r.match_id,r]));
 const tournamentById=Object.fromEntries((tournaments||[]).map(t=>[t.id,t]));
 renderTournamentProgress(regs,tournaments||[],matches);
 renderPlayerNotifications(regs,tournaments||[],matches);
 const history=(matches||[]).filter(m=>m.status==='completed');
 const historyHost=$('my-match-history');
 if(historyHost){
  if(!history.length) historyHost.innerHTML=listEmpty('No officially completed matches yet. Your approved results will appear here.');
  else historyHost.innerHTML=history.slice().reverse().map(m=>{
   const ownId=ids.includes(m.player1_registration_id)?m.player1_registration_id:m.player2_registration_id;
   const ownIsP1=ownId===m.player1_registration_id;
   const opponentId=ownIsP1?m.player2_registration_id:m.player1_registration_id;
   const own=playerById[ownId]||regs.find(r=>r.id===ownId)||{};
   const opponent=playerById[opponentId]||{};
   const t=tournamentById[m.tournament_id]||{};
   const mine=ownIsP1?m.score1:m.score2,opp=ownIsP1?m.score2:m.score1;
   const outcome=m.winner_registration_id===ownId?'WIN':m.winner_registration_id===opponentId?'LOSS':'DRAW';
   const outcomeClass=outcome==='WIN'?'green':outcome==='LOSS'?'red':'';
   return `<article class="match-history-item"><div class="match-history-main"><div><span class="tag ${outcomeClass}">${outcome}</span><h4>${esc(opponent.player_name||'Opponent')}</h4><p class="muted">${esc(t.title||'Tournament')} · ${esc(t.game||'Game not listed')}</p><small class="tiny muted">Round ${Number(m.round_number)||'—'} · Match ${Number(m.match_number)||'—'}</small></div><div class="match-history-score"><strong>${mine??'—'} – ${opp??'—'}</strong><small>Official score</small></div></div></article>`;
  }).join('');
 }
 const submissionResults=await Promise.all(matches.map(m=>sb.from('match_submissions').select('id,submitted_by,score_for,score_against,notes,status,rejection_reason,created_at').eq('match_id',m.id).order('created_at',{ascending:false}).limit(5)));
 const completed=matches.filter(m=>m.status==='completed');
 const wins=completed.filter(m=>m.winner_registration_id&&ids.includes(m.winner_registration_id)).length;
 const losses=completed.filter(m=>m.winner_registration_id&&!ids.includes(m.winner_registration_id)).length;
 const winRate=completed.length?Math.round((wins/completed.length)*100):0;
 $('stat-matches').textContent=String(completed.length);$('stat-wins').textContent=String(wins);$('stat-losses').textContent=String(losses);$('stat-winrate').textContent=winRate+'%';
 let html='';
 for(let i=0;i<matches.length;i++){
  const m=matches[i],ownId=ids.includes(m.player1_registration_id)?m.player1_registration_id:m.player2_registration_id;
  const ownIsP1=ownId===m.player1_registration_id,opponentId=ownIsP1?m.player2_registration_id:m.player1_registration_id;
  const own=playerById[ownId]||regs.find(r=>r.id===ownId)||{};const opponent=playerById[opponentId]||{};const t=tournamentById[m.tournament_id]||{};
  const subs=submissionResults[i]?.data||[];const mySubs=subs.filter(x=>x.submitted_by===user.id);const latestMine=mySubs[0];
  const pendingMine=mySubs.some(x=>x.status==='pending');
  const statusClass=m.status==='completed'?'green':m.status==='disputed'?'red':'';
  let result='';
  if(m.status==='completed'){
   const mine=ownIsP1?m.score1:m.score2,opp=ownIsP1?m.score2:m.score1;
   const outcome=m.winner_registration_id===ownId?'VICTORY':m.winner_registration_id===opponentId?'DEFEAT':'DRAW';
   result=`<div class="match-result"><b>${outcome}</b><strong>${mine??'—'} – ${opp??'—'}</strong><span>Official result</span></div>`;
  }else if(pendingMine){result='<p class="notice">Your result report is awaiting referee review. You cannot submit another result while it is pending.</p>';}
  else if(m.status==='awaiting_review'){
   result='<p class="notice">A result has been submitted for this match. It is awaiting referee review.</p>';
  }else if(latestMine?.status==='rejected'){
   result=`<p class="notice match-rejection"><b>Previous report rejected:</b> ${esc(latestMine.rejection_reason||'Please check the match details and submit the correct result again.')}</p>`;
  }
  let form='';
  if(['scheduled','disputed'].includes(m.status)&&!pendingMine){
   form=`<form class="match-submit-form" data-match="${esc(m.id)}" data-format="${esc(t.format||'single_elimination')}">
    <div class="match-form-heading"><b>Submit match result</b><span class="tiny muted">Enter the score from your perspective</span></div>
    <div class="match-score-fields"><label>Your score<input name="score_for" type="number" min="0" max="999" step="1" required inputmode="numeric"></label><label>Opponent score<input name="score_against" type="number" min="0" max="999" step="1" required inputmode="numeric"></label></div>
    <label>Match evidence (optional, up to 3 images)<input name="evidence" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
    <small class="tiny muted">JPG, PNG or WebP · maximum 10 MB per image. Upload clear score/result screenshots.</small>
    <label>Notes (optional)<textarea name="notes" rows="2" maxlength="1000" placeholder="Add any useful match details"></textarea></label>
    <button class="btn primary" type="submit">Submit result for review</button><span class="tiny muted form-status" aria-live="polite"></span>
   </form>`;
  }
  const room=roomByMatch[m.id];
  const roomPanel=room?`<div class="match-room-panel"><div class="match-room-head"><b>PRIVATE MATCH CONNECTION</b><span class="tag green">ROOM PUBLISHED</span></div><div class="match-room-code"><span>ROOM CODE</span><strong>${esc(room.room_code)}</strong></div>${room.room_password?`<div class="match-room-code"><span>ROOM PASSWORD</span><strong>${esc(room.room_password)}</strong></div>`:''}${room.connection_note?`<p>${esc(room.connection_note)}</p>`:''}<small class="tiny muted">Only players assigned to this fixture and authorised administrators can view these details.</small></div>`:'';
  const roomForm=['scheduled','disputed'].includes(m.status)?`<form class="match-room-form" data-match="${esc(m.id)}"><div class="match-form-heading"><b>${room?'Update room details':'Publish room details'}</b><span class="tiny muted">Visible only to assigned players</span></div><label>Game room code<input name="room_code" maxlength="120" required value="${esc(room?.room_code||'')}" placeholder="Enter room code"></label><label>Room password (optional)<input name="room_password" maxlength="120" value="${esc(room?.room_password||'')}" placeholder="Enter room password"></label><label>Instructions (optional)<textarea name="connection_note" rows="2" maxlength="500" placeholder="e.g. Add opponent in-game and join the room">${esc(room?.connection_note||'')}</textarea></label><button class="btn ghost" type="submit">${room?'Update connection details':'Publish connection details'}</button><span class="tiny muted form-status" aria-live="polite"></span></form>`:'';
  const connectionError=roomError?'<p class="tiny muted">Private room details are temporarily unavailable. Refresh this match later.</p>':'';
  const gameIdentity=(p)=>[p.game_username?`Username: ${p.game_username}`:'',p.game_player_id?`UID: ${p.game_player_id}`:'',p.game_region?`Region: ${p.game_region}`:'',p.preferred_role?`Role: ${p.preferred_role}`:''].filter(Boolean).map(esc).join(' · ');
  const scoreLine=m.status==='completed'?`<p class="muted">Official score: ${m.score1??'—'} – ${m.score2??'—'}</p>`:'';
  const kickoff=m.scheduled_at?`<div class="match-kickoff"><b>Scheduled kick-off</b><strong>${esc(new Date(m.scheduled_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'full',timeStyle:'short'}))}</strong><small>Nigeria time · Africa/Lagos</small></div>`:`<div class="match-kickoff pending"><b>Kick-off time pending</b><small>The administrator has not published a match time yet.</small></div>`;
  html+=`<article class="match-player-card"><div class="match-card-top"><div><span class="tag ${statusClass}">${esc(m.status.replaceAll('_',' '))}</span><p class="eyebrow">${esc(t.title||'Tournament')}</p><h3>Round ${m.round_number} · Match ${m.match_number}</h3></div><span class="match-game-label">${esc(t.game||'Competition match')}</span></div>${kickoff}
   <div class="match-versus"><div><small>YOU</small><b>${esc(own.player_name||profile?.display_name||'Your player')}</b><span>${gameIdentity(own)||'Game identity not supplied'}</span></div><strong>VS</strong><div><small>OPPONENT</small><b>${esc(opponent.player_name||'Opponent pending')}</b><span>${gameIdentity(opponent)||'Opponent identity pending'}</span></div></div>
   ${connectionError}${roomPanel}${roomForm}${scoreLine}${result}${form}</article>`;
 }
 host.innerHTML=html;
 host.querySelectorAll('.match-submit-form').forEach(form=>form.addEventListener('submit',submitMatchResult));
 host.querySelectorAll('.match-room-form').forEach(form=>form.addEventListener('submit',publishMatchRoom));
}
async function loadTeamManagement(){
 const mineHost=$('dashboard-my-teams'),discoverHost=$('dashboard-discover-teams'),requestsHost=$('dashboard-owned-requests');
 if(!mineHost||!discoverHost||!requestsHost||!sb||!user)return;
 mineHost.innerHTML=listEmpty('Loading your teams…');discoverHost.innerHTML=listEmpty('Loading active teams…');requestsHost.innerHTML=listEmpty('Loading membership requests…');
 const [teamsResult,membersResult]=await Promise.all([
  sb.from('oj_teams').select('id,name,tag,game,region,description,logo_url,owner_id,status,created_at').eq('status','active').order('created_at',{ascending:false}),
  sb.from('oj_team_members').select('id,team_id,user_id,member_role,status,created_at').eq('user_id',user.id)
 ]);
 if(teamsResult.error){discoverHost.innerHTML=listEmpty('Active teams could not be loaded: '+teamsResult.error.message);}
 if(membersResult.error){mineHost.innerHTML=listEmpty('Your team memberships could not be loaded: '+membersResult.error.message);}
 const teams=teamsResult.data||[],members=membersResult.data||[],teamById=new Map(teams.map(t=>[t.id,t]));
 const owned=teams.filter(t=>t.owner_id===user.id);
 const mine=members.map(m=>({membership:m,team:teamById.get(m.team_id)})).filter(x=>x.team||x.membership.status!=='left');
 const ownedIds=owned.map(t=>t.id);
 if(mineHost){
  if(!mine.length&&!owned.length)mineHost.innerHTML=listEmpty('You have not joined or created a team yet. Create a team or request to join one below.');
  else mineHost.innerHTML=[...owned.map(t=>`<article class="team-dashboard-card"><div><span class="tag green">OWNER</span><h4>${esc(t.name)} ${t.tag?`<small>[${esc(t.tag)}]</small>`:''}</h4><p class="muted">${esc(t.game)} · ${esc(t.region||'Region not specified')}</p></div><a class="btn ghost" href="team.html?id=${encodeURIComponent(t.id)}">View team</a></article>`),...mine.map(({membership:m,team:t})=>`<article class="team-dashboard-card"><div><span class="tag ${m.status==='active'?'green':''}">${esc(m.status.toUpperCase())} · ${esc(m.member_role||'PLAYER')}</span><h4>${esc(t?.name||'Team')}</h4><p class="muted">${esc(t?.game||'Game unavailable')} · ${esc(t?.region||'Region not specified')}</p></div>${t?`<a class="btn ghost" href="team.html?id=${encodeURIComponent(t.id)}">View team</a>`:''}</article>`)].join('');
 }
 if(discoverHost){
  if(teamsResult.error){}else if(!teams.length)discoverHost.innerHTML=listEmpty('No active teams are available yet.');
  else discoverHost.innerHTML=teams.map(t=>{
   const existing=members.find(m=>m.team_id===t.id);
   const isOwner=t.owner_id===user.id;
   let action=isOwner?'<span class="tag green">YOUR TEAM</span>':existing?.status==='active'?'<span class="tag green">MEMBER</span>':existing?.status==='pending'?'<span class="tag">REQUEST PENDING</span>':existing?.status==='rejected'?'<span class="tag red">REQUEST DECLINED</span>':existing?.status==='left'?'<span class="tag">PREVIOUS MEMBER</span>':`<button class="btn primary team-request-join" data-team-id="${esc(t.id)}" type="button">Request to join</button>`;
   return `<article class="team-dashboard-card"><div><span class="tag">${esc(t.game)}</span><h4>${esc(t.name)} ${t.tag?`<small>[${esc(t.tag)}]</small>`:''}</h4><p class="muted">${esc(t.region||'Region not specified')}</p>${t.description?`<p>${esc(t.description)}</p>`:''}</div><div class="team-dashboard-actions"><a class="btn ghost" href="team.html?id=${encodeURIComponent(t.id)}">View team</a>${action}</div></article>`;
  }).join('');
  discoverHost.querySelectorAll('.team-request-join').forEach(btn=>btn.addEventListener('click',()=>requestDashboardTeamJoin(btn)));
 }
 if(requestsHost){
  if(!ownedIds.length)requestsHost.innerHTML=listEmpty('You do not own an active team with membership requests.');
  else{
   const {data:reqs,error}=await sb.from('oj_team_members').select('id,team_id,user_id,member_role,status,created_at').in('team_id',ownedIds).eq('status','pending').order('created_at',{ascending:true});
   if(error)requestsHost.innerHTML=listEmpty('Membership requests could not be loaded: '+error.message);
   else if(!reqs?.length)requestsHost.innerHTML=listEmpty('There are no pending membership requests for your teams.');
   else{
    const ids=[...new Set(reqs.map(r=>r.user_id))];
    const {data:profiles}=await sb.from('profiles').select('id,display_name,player_id').in('id',ids);
    const profileById=new Map((profiles||[]).map(p=>[p.id,p]));
    requestsHost.innerHTML=reqs.map(r=>{const t=teamById.get(r.team_id),p=profileById.get(r.user_id)||{};return `<article class="team-dashboard-card"><div><span class="tag">PENDING REQUEST</span><h4>${esc(p.display_name||p.player_id||'OJ SAMUEL Player')}</h4><p class="muted">Request to join ${esc(t?.name||'your team')}</p></div><div class="team-dashboard-actions"><button class="btn primary team-request-review" data-request-id="${esc(r.id)}" data-decision="active" type="button">Approve</button><button class="btn ghost team-request-review" data-request-id="${esc(r.id)}" data-decision="rejected" type="button">Reject</button></div></article>`}).join('');
    requestsHost.querySelectorAll('.team-request-review').forEach(btn=>btn.addEventListener('click',()=>reviewDashboardTeamRequest(btn)));
   }
  }
 }
}
async function createDashboardTeam(e){
 e.preventDefault();const form=e.currentTarget,notice=$('dashboard-team-create-message'),button=form.querySelector('button[type="submit"]');
 const fd=new FormData(form),name=String(fd.get('name')||'').trim(),game=String(fd.get('game')||'');
 if(name.length<2||!game){notice.textContent='Enter a team name and choose a game.';return;}
 button.disabled=true;notice.textContent='Creating your team…';
 const payload={name,tag:String(fd.get('tag')||'').trim().toUpperCase(),game,region:String(fd.get('region')||'').trim(),description:String(fd.get('description')||'').trim(),logo_url:String(fd.get('logo_url')||'').trim()||null,owner_id:user.id};
 const {error}=await sb.from('oj_teams').insert(payload);
 if(error){notice.textContent='Team creation failed: '+error.message;button.disabled=false;return;}
 notice.textContent='Team created successfully. You are its owner.';form.reset();button.disabled=false;await loadTeamManagement();
}
async function requestDashboardTeamJoin(button){
 const teamId=button.dataset.teamId;button.disabled=true;button.textContent='Sending…';
 const {error}=await sb.from('oj_team_members').insert({team_id:teamId,user_id:user.id,member_role:'player',status:'pending'});
 if(error){button.disabled=false;button.textContent='Request to join';alert(error.code==='23505'?'You already have a membership record for this team.':`Join request failed: ${error.message}`);return;}
 await loadTeamManagement();
}
async function reviewDashboardTeamRequest(button){
 const requestId=button.dataset.requestId,decision=button.dataset.decision;button.disabled=true;button.textContent=decision==='active'?'Approving…':'Rejecting…';
 const {error}=await sb.from('oj_team_members').update({status:decision}).eq('id',requestId).eq('status','pending');
 if(error){button.disabled=false;button.textContent=decision==='active'?'Approve':'Reject';alert('Could not update membership request: '+error.message);return;}
 await loadTeamManagement();
}

async function publishMatchRoom(e){
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),status=form.querySelector('.form-status');
 const roomCode=form.elements.room_code.value.trim(),roomPassword=form.elements.room_password.value.trim(),note=form.elements.connection_note.value.trim();
 if(!roomCode||roomCode.length>120){status.textContent='Enter a valid room code.';return;}
 button.disabled=true;status.textContent='Publishing private room details…';
 const {error}=await sb.rpc('oj_publish_match_room',{p_match_id:form.dataset.match,p_room_code:roomCode,p_room_password:roomPassword||null,p_connection_note:note||null});
 if(error){status.textContent='Could not publish room details: '+error.message;button.disabled=false;return;}
 status.textContent='Room details published securely. Refreshing match…';
 await loadRegistrations();
}
async function submitMatchResult(e){
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),status=form.querySelector('.form-status');
 const scoreFor=Number(form.elements.score_for.value),scoreAgainst=Number(form.elements.score_against.value),notes=form.elements.notes.value.trim();
 const files=[...(form.elements.evidence.files||[])];
 if(!Number.isInteger(scoreFor)||!Number.isInteger(scoreAgainst)||scoreFor<0||scoreAgainst<0||scoreFor>999||scoreAgainst>999){status.textContent='Enter whole-number scores from 0 to 999.';return;}
 if(form.dataset.format==='single_elimination'&&scoreFor===scoreAgainst){status.textContent='Elimination matches cannot end in a draw.';return;}
 if(files.length>3){status.textContent='Choose no more than 3 evidence images.';return;}
 for(const file of files){if(file.size>10*1024*1024){status.textContent='Each image must be 10 MB or smaller.';return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)){status.textContent='Evidence must be JPG, PNG or WebP.';return;}}
 button.disabled=true;status.textContent='Uploading evidence and submitting your result…';
 const matchId=form.dataset.match,uploaded=[];
 for(const file of files){
  const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-90)||'evidence';
  const path=`${user.id}/${matchId}/${Date.now()}-${Math.random().toString(36).slice(2,8)}-${safeName}`;
  const up=await sb.storage.from('match-evidence').upload(path,file,{upsert:false,contentType:file.type});
  if(up.error){if(uploaded.length)await sb.storage.from('match-evidence').remove(uploaded.map(x=>x.path));status.textContent='Evidence upload failed: '+up.error.message;button.disabled=false;return;}
  uploaded.push({path,file});
 }
 const {data:submission,error}=await sb.from('match_submissions').insert({match_id:matchId,submitted_by:user.id,score_for:scoreFor,score_against:scoreAgainst,notes:notes||null,status:'pending'}).select('id').single();
 if(error){if(uploaded.length)await sb.storage.from('match-evidence').remove(uploaded.map(x=>x.path));status.textContent='Result could not be submitted: '+error.message;button.disabled=false;return;}
 if(uploaded.length){
  const rows=uploaded.map(x=>({submission_id:submission.id,storage_path:x.path,file_name:x.file.name,mime_type:x.file.type}));
  const {error:evidenceError}=await sb.from('match_evidence').insert(rows);
  if(evidenceError){status.textContent='Your result was submitted, but evidence records could not be attached. Contact support and quote match '+matchId+'.';await loadRegistrations();return;}
 }
 status.textContent='Result submitted successfully. The referee team will review it.';
 await loadRegistrations();
}
document.addEventListener('DOMContentLoaded',init);
})();