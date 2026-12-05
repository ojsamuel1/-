const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function client(){const c=window.OJ_SAMUEL_CONFIG;if(!window.supabase||!c||!c.SUPABASE_URL||c.SUPABASE_URL.includes('YOUR-')||!c.SUPABASE_ANON_KEY||c.SUPABASE_ANON_KEY.includes('YOUR_'))return null;return window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY)}
function header(){const el=$('#site-header');if(!el)return;el.innerHTML=`<div class="topbar"><div class="wrap nav"><a class="brand" href="index.html"><img src="./oj-samuel-mg-logo.png" alt="OJ SAMUEL logo"><span>OJ SAMUEL</span></a><nav class="navlinks"><a href="games.html">Games</a><a href="tournaments.html">Tournaments</a><a href="live.html">Live</a><a href="rankings.html">Rankings</a><a href="players.html">Players</a><a href="teams.html">Teams</a><a href="news.html">News</a><a href="sponsors.html">Sponsors</a></nav><div class="navactions" id="account-nav-actions"><a class="btn ghost" href="login.html">Login</a><a class="btn primary" href="login.html">Register</a></div></div></div>`;refreshAccountNav()}
async function refreshAccountNav(){const host=$('#account-nav-actions');if(!host)return;const sb=client();if(!sb){host.innerHTML='<a class="btn ghost" href="login.html">Login</a><a class="btn primary" href="login.html">Register</a>';return}const {data:{session}}=await sb.auth.getSession();host.innerHTML=session?'<a class="btn primary" href="dashboard.html">My Profile</a>':'<a class="btn ghost" href="login.html">Login</a><a class="btn primary" href="login.html">Register</a>'}

function footer(){const el=$('#site-footer');if(el)el.innerHTML=`<div class="wrap footer"><div><a class="brand" href="index.html"><img src="./oj-samuel-mg-logo.png" alt="OJ SAMUEL logo"><span>OJ SAMUEL</span></a><p class="muted">Your skill. Your stage. Your legacy.</p><small>© ${new Date().getFullYear()} OJ SAMUEL. All rights reserved.</small></div><div class="footerlinks"><a href="about.html">About</a><a href="rules.html">Rules</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="support.html">Support</a></div></div>`}
function safeUrl(v, external=false){
 const raw=String(v??'').trim();
 if(!raw)return '#';
 try{
  const candidate=external && !/^https?:\/\//i.test(raw) ? 'https://'+raw : raw;
  const u=new URL(candidate,location.href);
  if(!['http:','https:'].includes(u.protocol))return '#';
  return u.href;
 }catch{return '#'}
}
function isPrivatePage(){
 const path=location.pathname.toLowerCase();
 return /(?:^|\/)(?:admin|dashboard)(?:\.html)?$/.test(path);
}
function renderGlobalSponsorBoard(campaigns){
 if(isPrivatePage() || !document.getElementById('site-header'))return;
 let board=document.getElementById('global-sponsor-board');
 if(!board){
  board=document.createElement('section');
  board.id='global-sponsor-board';
  board.className='global-sponsor-board';
  board.setAttribute('aria-label','Official OJ SAMUEL sponsors');
  const header=document.getElementById('site-header');
  header.insertAdjacentElement('afterend',board);
 }
 const active=(campaigns||[]).filter(c=>c.image_url);
 if(!active.length){
  board.innerHTML='<div class="sponsor-board-inner"><span class="sponsor-board-label">OFFICIAL PARTNERS</span><span class="sponsor-board-empty">Sponsor announcements coming soon</span></div>';
  return;
 }
 const items=active.map(c=>{
  const href=safeUrl(c.destination_url,true);
  const item=`<a class="global-sponsor-item" href="${href}" ${href!=='#'?'target="_blank" rel="noopener noreferrer"':''} aria-label="Visit ${esc(c.sponsor_name)}"><img src="${safeUrl(c.image_url)}" alt="${esc(c.sponsor_name)}" loading="lazy"><span>${esc(c.sponsor_name)}</span></a>`;
  return item;
 }).join('');
 board.innerHTML=`<div class="sponsor-board-inner"><span class="sponsor-board-label">OFFICIAL PARTNERS</span><div class="sponsor-marquee" role="region" aria-label="Moving sponsor logos"><div class="sponsor-marquee-track">${items}${items}</div></div></div>`;
}
function card(r,extra=''){const img=r.image_url?`<img class="content-image" src="${safeUrl(r.image_url)}" alt="${esc(r.title)}" loading="lazy">`:'';return `<article class="card">${img}<span class="tag">${esc(extra||r.section||'OJ SAMUEL')}</span><h3>${esc(r.title)}</h3>${r.summary?`<p class="muted">${esc(r.summary)}</p>`:''}${r.body?`<p>${esc(r.body)}</p>`:''}</article>`}
async function loadPublicContent(){
 const sb=client();if(!sb){document.querySelectorAll('[data-cms]').forEach(e=>e.innerHTML='<div class="empty">Public content will appear here after Supabase is configured.</div>');return}
 try{
  const {data:rows,error}=await sb.from('site_content').select('*').eq('status','published').order('sort_order',{ascending:true}).order('created_at',{ascending:false});
  if(error)throw error;const by={};(rows||[]).forEach(r=>(by[r.section]??=[]).push(r));
  const put=(id,section,limit)=>{const el=document.getElementById(id);if(el){const list=(by[section]||[]).slice(0,limit||100);el.innerHTML=list.map(r=>card(r)).join('')||'<div class="empty">No published content yet.</div>'}};
  put('featured-games','games',4);put('games-list','games');put('featured-tournaments','tournaments',3);put('home-matches','matches',4);put('live-list','matches');put('players-list','players');put('home-news','news',3);put('news-list','news');put('champions-list','champions',6);put('homepage-features','homepage',4);
  const {data:campaigns,error:campaignError}=await sb.from('sponsor_campaigns').select('id,sponsor_name,title,placement,image_url,destination_url').eq('status','active').lte('starts_at',new Date().toISOString()).gte('ends_at',new Date().toISOString());
  if(campaignError)throw campaignError;
  renderGlobalSponsorBoard(campaigns||[]);
  const sponsorHtml=(list)=>list.map(c=>{const href=safeUrl(c.destination_url,true);return `<a class="sponsor sponsor-campaign" href="${href}" ${href!=='#'?'target="_blank" rel="noopener noreferrer"':''}><img src="${safeUrl(c.image_url)}" alt="${esc(c.sponsor_name)}"><span>${esc(c.sponsor_name)}</span></a>`}).join('')||'<span class="muted">No active sponsor campaigns.</span>';
  [['sponsor-strip','homepage'],['sponsor-page','homepage'],['live-sponsors','live_arena'],['tournament-sponsors','tournament'],['product-ad-board','product_ad']].forEach(([id,p])=>{const e=document.getElementById(id);if(e)e.innerHTML=sponsorHtml((campaigns||[]).filter(c=>c.placement===p))});
 }catch(e){console.error('OJ SAMUEL public content error:',e);document.querySelectorAll('[data-cms]').forEach(el=>el.innerHTML='<div class="empty">Content is temporarily unavailable. Please try again later.</div>')}
}

async function loadOfficialRankings(){
 const host=$('#rankings-list');
 if(!host)return;
 const sb=client();
 if(!sb){host.innerHTML='<div class="empty">Rankings are unavailable because Supabase is not configured.</div>';return}
 host.innerHTML='<div class="empty">Loading official rankings…</div>';
 const gameFilter=$('#ranking-game-filter');
 const render=async()=>{
  host.innerHTML='<div class="empty">Loading rankings…</div>';
  let q=sb.rpc('oj_public_player_rankings');
  const game=gameFilter?.value||'';
  const {data,error}=await q;
  if(error){console.error('Rankings load error:',error);host.innerHTML='<div class="empty">Official rankings could not load. Please check the Phase 2 rankings database function and permissions.</div>';return}
  const rows=(data||[]).filter(r=>!game||r.game===game);
  if(!rows.length){host.innerHTML='<div class="empty">No official results yet. Rankings appear after an administrator approves match results and the matches are marked completed.</div>';return}
  host.innerHTML=`<div class="table-wrap"><table><thead><tr><th>Rank</th><th>Player</th><th>Game</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Points</th><th>Win rate</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td><strong>${i+1}</strong></td><td>${esc(r.player_name||'Player')}</td><td>${esc(r.game||'—')}</td><td>${Number(r.played)||0}</td><td>${Number(r.wins)||0}</td><td>${Number(r.draws)||0}</td><td>${Number(r.losses)||0}</td><td><strong>${Number(r.points)||0}</strong></td><td>${Number(r.win_rate||0).toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>`;
 };
 gameFilter?.addEventListener('change',render);
 await render();
}
async function loadPublicTeams(){
 const host=$('#teams-list');
 if(!host)return;
 const sb=client();
 if(!sb){host.innerHTML='<div class="empty">Teams are unavailable because Supabase is not configured.</div>';return}
 host.innerHTML='<div class="empty">Loading teams…</div>';
 const {data,error}=await sb.from('oj_teams').select('id,name,tag,game,region,description,logo_url,created_at').eq('status','active').order('created_at',{ascending:false});
 if(error){console.error('Teams load error:',error);host.innerHTML='<div class="empty">Teams could not load. Please check team table permissions.</div>';return}
 if(!data?.length){host.innerHTML='<div class="empty">No teams have been created yet. Sign in and create the first team.</div>';return}
 host.innerHTML=data.map(t=>`<article class="card team-card">${t.logo_url?`<img class="content-image team-logo" src="${safeUrl(t.logo_url)}" alt="${esc(t.name)} logo" loading="lazy">`:''}<span class="tag">${esc(t.game)}</span><h3><a class="team-profile-link" href="team.html?id=${encodeURIComponent(t.id)}">${esc(t.name)}${t.tag?` <small>[${esc(t.tag)}]</small>`:''}</a></h3><p class="muted">${esc(t.region||'Region not specified')}</p>${t.description?`<p>${esc(t.description)}</p>`:''}<a class="btn ghost" href="team.html?id=${encodeURIComponent(t.id)}">View team profile</a></article>`).join('');
}
async function loadTeamProfile(){
 const host=$('#team-profile');
 if(!host)return;
 const id=new URLSearchParams(location.search).get('id');
 if(!id){host.innerHTML='<div class="empty">No team was selected. Return to the Teams directory.</div>';return}
 const sb=client();
 if(!sb){host.innerHTML='<div class="empty">Team profiles are unavailable because Supabase is not configured.</div>';return}
 host.innerHTML='<div class="empty">Loading team profile…</div>';
 const {data:t,error}=await sb.from('oj_teams').select('id,name,tag,game,region,description,logo_url,owner_id,created_at').eq('id',id).eq('status','active').maybeSingle();
 if(error){console.error('Team profile error:',error);host.innerHTML='<div class="empty">Could not load this team profile. Please refresh and try again.</div>';return}
 if(!t){host.innerHTML='<div class="empty">This team does not exist or is no longer active.</div>';return}
 const {data:{user}}=await sb.auth.getUser();
 let membership=null;
 if(user){
  const {data:ownMembership,error:ownMembershipError}=await sb.from('oj_team_members').select('id,status,member_role').eq('team_id',id).eq('user_id',user.id).maybeSingle();
  if(!ownMembershipError)membership=ownMembership;
 }
 let joinHtml='';
 if(!user){
  joinHtml='<section class="panel section team-join-panel"><h2>Join this team</h2><p class="muted">Sign in to your player account to request membership.</p><a class="btn primary" href="login.html">Login to join</a></section>';
 }else if(membership?.status==='active'){
  joinHtml='<section class="panel section team-join-panel"><h2>Team membership</h2><p class="tag green">You are an active member</p></section>';
 }else if(membership?.status==='pending'){
  joinHtml='<section class="panel section team-join-panel"><h2>Team membership</h2><p class="notice">Your join request is pending approval by the team owner.</p></section>';
 }else if(membership?.status==='rejected'){
  joinHtml='<section class="panel section team-join-panel"><h2>Team membership</h2><p class="muted">Your previous request was declined. Contact the team owner for assistance.</p></section>';
 }else if(t.owner_id===user.id){
  joinHtml='<section class="panel section team-join-panel"><h2>Team membership</h2><p class="tag green">You are the team owner</p></section>';
 }else{
  joinHtml='<section class="panel section team-join-panel"><h2>Join this team</h2><p class="muted">Send a membership request to the team owner.</p><button class="btn primary" id="team-join-button" type="button">Request to join</button><p id="team-join-message" class="muted" role="status" aria-live="polite"></p></section>';
 }
 let memberHtml='<p class="muted">No active members have joined this team yet.</p>';
 const {data:members,error:memberError}=await sb.from('oj_team_members').select('user_id,member_role,status').eq('team_id',id).eq('status','active');
 if(!memberError&&members?.length){
  const ids=members.map(m=>m.user_id);
  const {data:profiles}=await sb.from('profiles').select('id,display_name,player_id,avatar_url').in('id',ids);
  const byId=new Map((profiles||[]).map(p=>[p.id,p]));
  memberHtml=`<div class="grid">${members.map(m=>{const p=byId.get(m.user_id)||{};return `<article class="card team-member-card">${p.avatar_url?`<img class="team-logo" src="${safeUrl(p.avatar_url)}" alt="${esc(p.display_name||'Player')}" loading="lazy">`:''}<strong>${esc(p.display_name||p.player_id||'OJ SAMUEL player')}</strong><p class="muted">${esc(m.member_role||'player')}</p></article>`}).join('')}</div>`;
 }
 host.innerHTML=`<article class="panel section team-profile-card">${t.logo_url?`<img class="content-image team-profile-logo" src="${safeUrl(t.logo_url)}" alt="${esc(t.name)} logo">`:''}<span class="tag">${esc(t.game)}</span><h1>${esc(t.name)}${t.tag?` <small>[${esc(t.tag)}]</small>`:''}</h1><p class="muted">${esc(t.region||'Region not specified')}</p><p>${esc(t.description||'No team description has been added yet.')}</p><p class="muted">Created ${new Date(t.created_at).toLocaleDateString()}</p></article>${joinHtml}<section class="panel section"><h2>Team members</h2>${memberHtml}</section><p><a class="btn ghost" href="teams.html">Back to teams</a></p>`;
 const joinButton=$('#team-join-button');
 joinButton?.addEventListener('click',async()=>{
  const message=$('#team-join-message');
  joinButton.disabled=true;
  if(message)message.textContent='Submitting your request…';
  const {error:joinError}=await sb.from('oj_team_members').insert({team_id:id,user_id:user.id,member_role:'player',status:'pending'});
  if(joinError){
   console.error('Team join request error:',joinError);
   if(message)message.textContent=joinError.code==='23505'?'You have already requested or joined this team.':joinError.message;
   joinButton.disabled=false;
   return;
  }
  if(message)message.textContent='Your request has been submitted. It is pending approval by the team owner.';
  joinButton.textContent='Request submitted';
  await loadTeamProfile();
 });
}

async function createPublicTeam(e){
 e.preventDefault();
 const form=e.currentTarget, message=$('#team-form-message'), sb=client();
 if(!sb){if(message)message.textContent='Supabase is not configured.';return}
 if(message)message.textContent='Creating team…';
 const {data:{user},error:authError}=await sb.auth.getUser();
 if(authError||!user){if(message)message.textContent='Please sign in through your player account before creating a team.';return}
 const fd=new FormData(form);
 const payload={name:String(fd.get('name')||'').trim(),tag:String(fd.get('tag')||'').trim().toUpperCase(),game:String(fd.get('game')||''),region:String(fd.get('region')||'').trim(),description:String(fd.get('description')||'').trim(),logo_url:String(fd.get('logo_url')||'').trim()||null,owner_id:user.id};
 const {error}=await sb.from('oj_teams').insert(payload);
 if(error){console.error('Team create error:',error);if(message)message.textContent=error.message;return}
 if(message)message.textContent='Team created successfully.';
 form.reset();
 await loadPublicTeams();
}

async function initAuth(){const sb=client(),status=$('#auth-status');if(status){if(!sb)status.textContent='Supabase is not configured. Add your project URL and public anon key in config.js.';else{const {data:{session}}=await sb.auth.getSession();status.textContent=session?`Signed in as ${session.user.email}`:'You are not signed in.';if(session&&$('#welcome'))$('#welcome').textContent='Welcome back'}}if(sb){await refreshAccountNav();sb.auth.onAuthStateChange((_event,_session)=>{refreshAccountNav()})}const form=$('#auth-form');if(form)form.addEventListener('submit',async e=>{e.preventDefault();await authAction('signin')});$('#signup-btn')?.addEventListener('click',()=>authAction('signup'));$('#signout-btn')?.addEventListener('click',async()=>{if(sb){await sb.auth.signOut();location.href='index.html'}})}
async function authAction(mode){const msg=$('#auth-message'),sb=client();if(!sb){if(msg)msg.textContent='Configure Supabase in config.js first.';return}const email=$('#email')?.value,password=$('#password')?.value;if(!email||!password){if(msg)msg.textContent='Enter your email and password.';return}if(msg)msg.textContent='Please wait…';const result=mode==='signup'?await sb.auth.signUp({email,password}):await sb.auth.signInWithPassword({email,password});if(msg)msg.textContent=result.error?result.error.message:(mode==='signup'?'Account created. Check your email if confirmation is enabled.':'Signed in successfully.');if(!result.error&&mode==='signin')setTimeout(()=>location.href='index.html',700)}
document.addEventListener('DOMContentLoaded',()=>{header();footer();initAuth();loadPublicContent();loadOfficialRankings();loadPublicTeams();loadTeamProfile();$('#team-create-form')?.addEventListener('submit',createPublicTeam)});
