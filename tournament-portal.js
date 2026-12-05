(()=>{const $=id=>document.getElementById(id);let sb;
const cfg=window.OJ_SAMUEL_CONFIG;const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const msg=(s)=>{if($('registration-message'))$('registration-message').textContent=s};
function init(){if(!window.supabase||!cfg?.SUPABASE_URL||cfg.SUPABASE_URL.includes('YOUR-')||!cfg?.SUPABASE_ANON_KEY||cfg.SUPABASE_ANON_KEY.includes('YOUR_'))return;sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);loadTournaments();$('public-register-form')?.addEventListener('submit',register);loadMyMatches();loadStandings()}
async function loadTournaments(){const {data,error}=await sb.from('tournaments').select('id,title,game,format,max_players,registration_deadline,starts_at,entry_type,prize_description,status,image_url').eq('status','registration_open').order('starts_at');const sel=$('public-tournament-id');if(sel)sel.innerHTML='<option value="">Select tournament</option>'+(data||[]).map(t=>`<option value="${t.id}">${esc(t.title)} — ${esc(t.game)} (${esc(t.format)})</option>`).join('');const host=$('tournament-list');if(host)host.innerHTML=(data||[]).map(t=>`<article class="card">${t.image_url?`<img class="content-image" src="${esc(t.image_url)}" alt="${esc(t.title)}">`:''}<span class="tag">REGISTRATION OPEN</span><h3>${esc(t.title)}</h3><p>${esc(t.game)} · ${t.max_players} player capacity</p><p>${esc(t.format.replaceAll('_',' '))} · ${esc(t.entry_type)} entry</p><p>${esc(t.prize_description||'Prize details to be announced')}</p><button class="btn primary" data-select-tournament="${t.id}">Register</button></article>`).join('')||'<div class="empty">No open tournaments at the moment. Check back soon.</div>';host?.querySelectorAll('[data-select-tournament]').forEach(b=>b.onclick=()=>{$('public-tournament-id').value=b.dataset.selectTournament;$('player-tournament-actions').scrollIntoView({behavior:'smooth'})})}

async function loadStandings(){
 const host=$('tournament-standings');if(!host)return;
 const {data:{user}}=await sb.auth.getUser();
 if(!user){host.innerHTML='<p class="muted">Sign in to view official standings.</p>';return}
 const [{data:rows,error},{data:tournaments}]=await Promise.all([
  sb.from('tournament_standings').select('*').order('tournament_id').order('position'),
  sb.from('tournaments').select('id,title,game,format')
 ]);
 if(error){host.innerHTML='<p class="muted">Standings are not available yet. Confirm that the latest Supabase SQL setup completed successfully.</p>';return}
 if(!rows?.length){host.innerHTML='<p class="muted">No approved results are available for standings yet.</p>';return}
 const names=Object.fromEntries((tournaments||[]).map(t=>[t.id,`${t.title} · ${t.game}`]));
 const groups={};rows.forEach(r=>(groups[r.tournament_id]??=[]).push(r));
 host.innerHTML=Object.entries(groups).map(([id,list])=>`<section class="standings-block"><h3>${esc(names[id]||'Tournament')}</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Player</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr></thead><tbody>${list.map(r=>`<tr><td>${r.position}</td><td>${esc(r.player_name)}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td>${r.goal_difference}</td><td><b>${r.points}</b></td></tr>`).join('')}</tbody></table></div></section>`).join('');
}

async function register(e){e.preventDefault();const {data:{user}}=await sb.auth.getUser();if(!user)return msg('Please sign in or create an OJ SAMUEL account before registering.');const id=$('public-tournament-id').value;if(!id)return msg('Choose a tournament.');const gameUsername=$('public-game-username').value.trim(),gameId=$('public-game-id').value.trim(),gameRegion=$('public-game-region').value.trim(),preferredRole=$('public-preferred-role').value.trim();if(!gameUsername||!gameId||!gameRegion)return msg('Enter your in-game username, UID and region.');const {error}=await sb.from('tournament_registrations').insert({tournament_id:id,user_id:user.id,player_name:$('public-player-name').value.trim(),game_username:gameUsername,game_player_id:gameId,game_region:gameRegion,preferred_role:preferredRole||null,status:'pending'});msg(error?error.message:'Registration submitted. Wait for admin approval.');if(!error)e.target.reset()}
async function loadMyMatches(){
 const {data:{user}}=await sb.auth.getUser();const host=$('my-tournament-matches');if(!host)return;if(!user){host.innerHTML='<p class="muted">Sign in to view your matches.</p>';return}
 const {data:regs,error:regErr}=await sb.from('tournament_registrations').select('id,player_name').eq('user_id',user.id).eq('status','approved');
 if(regErr){host.innerHTML='<p class="muted">Could not load your registrations. Please refresh.</p>';return}
 if(!regs?.length){host.innerHTML='<p class="muted">No approved tournament registrations yet.</p>';return}
 const ids=regs.map(r=>r.id);
 const [{data:a,error:ae},{data:b,error:be}]=await Promise.all([
  sb.from('tournament_matches').select('*').in('player1_registration_id',ids),
  sb.from('tournament_matches').select('*').in('player2_registration_id',ids)
 ]);
 if(ae||be){host.innerHTML='<p class="muted">Could not load match schedule. Please refresh.</p>';return}
 const matches=[...(a||[]),...(b||[])].filter((m,i,x)=>x.findIndex(y=>y.id===m.id)===i);
 if(!matches.length){host.innerHTML='<p class="muted">Fixtures have not been generated yet.</p>';return}
 const {data:subs}=await sb.from('match_submissions').select('id,match_id,status,created_at').eq('submitted_by',user.id).in('match_id',matches.map(m=>m.id)).order('created_at',{ascending:false});
 const latest={};(subs||[]).forEach(s=>{if(!latest[s.match_id])latest[s.match_id]=s});
 host.innerHTML=matches.map(m=>{const sub=latest[m.id];let action='';
  if(m.status==='completed')action='<p class="notice">Official result confirmed.</p>';
  else if(m.status==='awaiting_review')action='<p class="notice">Result submitted. Waiting for referee review; you cannot submit another result while review is pending.</p>';
  else if(sub?.status==='pending')action='<p class="notice">Your submission is awaiting review.</p>';
  else if(m.player1_registration_id&&m.player2_registration_id&&(m.status==='scheduled'||m.status==='disputed'))action=`<form class="match-submit-form" data-match="${m.id}"><div class="admin-grid"><div class="admin-field"><label>Your score</label><input name="for" type="number" min="0" max="999" required></div><div class="admin-field"><label>Opponent score</label><input name="against" type="number" min="0" max="999" required></div><div class="admin-field"><label>Screenshot evidence (JPG/PNG/WEBP, max 10 MB)</label><input name="evidence" type="file" accept="image/jpeg,image/png,image/webp" required></div></div><div class="admin-field"><label>Notes (optional)</label><textarea name="notes" rows="2" maxlength="1000"></textarea></div><button class="btn primary" type="submit">Submit result and evidence</button><small class="submission-msg"></small></form>`;
  else action=m.status==='scheduled'?'<p class="muted">Waiting for the opponent or previous round result to be assigned.</p>':'<p class="muted">This match is not currently accepting result submissions.</p>';
  return `<article class="card"><span class="tag">${esc(m.status)}</span><h3>Round ${m.round_number} · Match ${m.match_number}</h3><p>Match ID: ${esc(m.id)}</p><p>Score: ${m.score1??'—'} : ${m.score2??'—'}</p>${action}</article>`;
 }).join('');host.querySelectorAll('.match-submit-form').forEach(f=>f.addEventListener('submit',submitResult));
}
async function submitResult(e){e.preventDefault();const f=e.currentTarget,matchId=f.dataset.match,fd=new FormData(f),file=fd.get('evidence');const label=f.querySelector('.submission-msg');if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){label.textContent='Choose a JPG, PNG or WEBP screenshot no larger than 10 MB.';return}const scoreFor=Number(fd.get('for')),scoreAgainst=Number(fd.get('against'));if(!Number.isInteger(scoreFor)||!Number.isInteger(scoreAgainst)||scoreFor<0||scoreAgainst<0||scoreFor>999||scoreAgainst>999){label.textContent='Enter whole-number scores between 0 and 999.';return}const {data:{user}}=await sb.auth.getUser();if(!user)return;const path=`${user.id}/${matchId}/${crypto.randomUUID()}.${file.name.split('.').pop().toLowerCase()}`;label.textContent='Uploading evidence…';const {error:upErr}=await sb.storage.from('match-evidence').upload(path,file,{contentType:file.type,upsert:false});if(upErr){label.textContent=upErr.message;return}const {data:sub,error}=await sb.from('match_submissions').insert({match_id:matchId,submitted_by:user.id,score_for:scoreFor,score_against:scoreAgainst,notes:String(fd.get('notes')||'')}).select().single();if(error){await sb.storage.from('match-evidence').remove([path]);label.textContent=error.message;return}const {error:evErr}=await sb.from('match_evidence').insert({submission_id:sub.id,storage_path:path,file_name:file.name,mime_type:file.type});if(evErr){label.textContent='Score saved but evidence record failed: '+evErr.message;return}label.textContent='Submitted. Admin review is pending.';await loadMyMatches()}
document.addEventListener('DOMContentLoaded',init)})();
