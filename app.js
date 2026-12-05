const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function client(){const c=window.OJ_SAMUEL_CONFIG;if(!window.supabase||!c||!c.SUPABASE_URL||c.SUPABASE_URL.includes('YOUR-')||!c.SUPABASE_ANON_KEY||c.SUPABASE_ANON_KEY.includes('YOUR_'))return null;return window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY)}
function header(){const el=$('#site-header');if(!el)return;el.innerHTML=`<div class="topbar"><div class="wrap nav"><a class="brand" href="index.html"><img src="./oj-samuel-mg-logo.png" alt="OJ SAMUEL logo"><span>OJ SAMUEL</span></a><nav class="navlinks"><a href="games.html">Games</a><a href="tournaments.html">Tournaments</a><a href="live.html">Live</a><a href="rankings.html">Rankings</a><a href="players.html">Players</a><a href="teams.html">Teams</a><a href="news.html">News</a><a href="sponsors.html">Sponsors</a></nav><div class="navactions"><a class="btn ghost" href="login.html">Login</a><a class="btn primary" href="login.html">Register</a></div></div></div>`}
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
  put('featured-games','games',4);put('games-list','games');put('featured-tournaments','tournaments',3);put('home-matches','matches',4);put('live-list','matches');put('rankings-list','rankings');put('players-list','players');put('teams-list','teams');put('home-news','news',3);put('news-list','news');put('champions-list','champions',6);put('homepage-features','homepage',4);
  const {data:campaigns,error:campaignError}=await sb.from('sponsor_campaigns').select('id,sponsor_name,title,placement,image_url,destination_url').eq('status','active').lte('starts_at',new Date().toISOString()).gte('ends_at',new Date().toISOString());
  if(campaignError)throw campaignError;
  renderGlobalSponsorBoard(campaigns||[]);
  const sponsorHtml=(list)=>list.map(c=>{const href=safeUrl(c.destination_url,true);return `<a class="sponsor sponsor-campaign" href="${href}" ${href!=='#'?'target="_blank" rel="noopener noreferrer"':''}><img src="${safeUrl(c.image_url)}" alt="${esc(c.sponsor_name)}"><span>${esc(c.sponsor_name)}</span></a>`}).join('')||'<span class="muted">No active sponsor campaigns.</span>';
  [['sponsor-strip','homepage'],['sponsor-page','homepage'],['live-sponsors','live_arena'],['tournament-sponsors','tournament'],['product-ad-board','product_ad']].forEach(([id,p])=>{const e=document.getElementById(id);if(e)e.innerHTML=sponsorHtml((campaigns||[]).filter(c=>c.placement===p))});
 }catch(e){console.error('OJ SAMUEL public content error:',e);document.querySelectorAll('[data-cms]').forEach(el=>el.innerHTML='<div class="empty">Content is temporarily unavailable. Please try again later.</div>')}
}
async function initAuth(){const sb=client(),status=$('#auth-status');if(status){if(!sb)status.textContent='Supabase is not configured. Add your project URL and public anon key in config.js.';else{const {data:{session}}=await sb.auth.getSession();status.textContent=session?`Signed in as ${session.user.email}`:'You are not signed in.';if(session&&$('#welcome'))$('#welcome').textContent='Welcome back'}}const form=$('#auth-form');if(form)form.addEventListener('submit',async e=>{e.preventDefault();await authAction('signin')});$('#signup-btn')?.addEventListener('click',()=>authAction('signup'));$('#signout-btn')?.addEventListener('click',async()=>{if(sb){await sb.auth.signOut();location.reload()}})}
async function authAction(mode){const msg=$('#auth-message'),sb=client();if(!sb){if(msg)msg.textContent='Configure Supabase in config.js first.';return}const email=$('#email')?.value,password=$('#password')?.value;if(!email||!password){if(msg)msg.textContent='Enter your email and password.';return}if(msg)msg.textContent='Please wait…';const result=mode==='signup'?await sb.auth.signUp({email,password}):await sb.auth.signInWithPassword({email,password});if(msg)msg.textContent=result.error?result.error.message:(mode==='signup'?'Account created. Check your email if confirmation is enabled.':'Signed in successfully.');if(!result.error&&mode==='signin')setTimeout(()=>location.href='dashboard.html',700)}
document.addEventListener('DOMContentLoaded',()=>{header();footer();initAuth();loadPublicContent()});
