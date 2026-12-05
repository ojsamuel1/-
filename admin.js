(()=>{const $=id=>document.getElementById(id);let sb=null,assets=[];const status=(id,msg,kind='')=>{const e=$(id);if(e){e.textContent=msg;e.className='admin-status '+kind}};const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));function init(){const c=window.OJ_SAMUEL_CONFIG;if(window.supabase&&c?.SUPABASE_URL&&!c.SUPABASE_URL.includes('YOUR-')&&c?.SUPABASE_ANON_KEY&&!c.SUPABASE_ANON_KEY.includes('YOUR_'))sb=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);$('admin-login-form')?.addEventListener('submit',login);$('admin-signout')?.addEventListener('click',async()=>{await sb?.auth.signOut();location.reload()});$('media-form')?.addEventListener('submit',upload);$('campaign-form')?.addEventListener('submit',saveCampaign);$('tournament-form')?.addEventListener('submit',createTournament);$('matchday-refresh')?.addEventListener('click',loadMatchday);$('matchday-filter')?.addEventListener('change',renderMatchday);$('match-review-refresh')?.addEventListener('click',loadMatchReviews);$('match-review-search')?.addEventListener('input',filterMatchReviews);$('content-media-select')?.addEventListener('change',()=>{const a=assets.find(x=>x.id===$('content-media-select').value);if(a)$('content-image').value=a.image_url});if(!sb){status('admin-login-status','Add your Supabase URL and public anon key to config.js.','error');return}sb.auth.getSession().then(({data})=>checkAdmin(data.session));sb.auth.onAuthStateChange((_e,session)=>checkAdmin(session))}async function login(e){e.preventDefault();if(!sb)return;status('admin-login-status','Signing in…');const {error}=await sb.auth.signInWithPassword({email:$('admin-email').value,password:$('admin-password').value});if(error)status('admin-login-status',error.message,'error')}async function checkAdmin(session){if(!session){$('admin-workspace').hidden=true;$('admin-login').hidden=false;return}const {data,error}=await sb.from('admin_users').select('user_id,role').eq('user_id',session.user.id).maybeSingle();if(error||!data){$('admin-workspace').hidden=true;$('admin-login').hidden=false;status('admin-login-status',error?.message||'This account is not an authorized OJ SAMUEL administrator.','error');return}$('admin-login').hidden=true;$('admin-workspace').hidden=false;status('admin-login-status','Admin verified.','ok');await Promise.all([loadAssets(),loadCampaigns(),loadContent(),loadTournaments(),loadMatchReviews(),loadMatchday()])}async function upload(e){e.preventDefault();const file=$('media-file').files[0];if(!file)return status('media-status','Choose an image first.','error');if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>5*1024*1024)return status('media-status','Use JPG, PNG, WEBP or GIF up to 5 MB.','error');const path=`${Date.now()}-${crypto.randomUUID()}.${file.name.split('.').pop().toLowerCase()}`;status('media-status','Uploading image…');const {error:upErr}=await sb.storage.from('site-media').upload(path,file,{contentType:file.type,upsert:false});if(upErr)return status('media-status',upErr.message,'error');const {data:{publicUrl}}=sb.storage.from('site-media').getPublicUrl(path);const {error}=await sb.from('media_assets').insert({title:$('media-title').value.trim(),category:$('media-category').value,alt_text:$('media-alt').value.trim(),storage_path:path,image_url:publicUrl,created_by:(await sb.auth.getUser()).data.user.id,is_published:true});if(error){await sb.storage.from('site-media').remove([path]);return status('media-status',error.message,'error')}$('media-form').reset();status('media-status','Image uploaded successfully.','ok');await loadAssets()}async function loadAssets(){const {data,error}=await sb.from('media_assets').select('*').order('created_at',{ascending:false});if(error)return status('media-status',error.message,'error');assets=data||[];$('media-library').innerHTML=assets.map(a=>`<article class="media-item"><img src="${esc(a.image_url)}" alt="${esc(a.alt_text||a.title)}"><b>${esc(a.title)}</b><small>${esc(a.category)}</small><div class="admin-actions"><button class="btn" data-copy="${esc(a.image_url)}">Copy URL</button><button class="btn" data-delete="${a.id}">Delete</button></div></article>`).join('')||'<p class="muted">No images uploaded yet.</p>';$('campaign-image').innerHTML='<option value="">Choose media image</option>'+assets.map(a=>`<option value="${a.id}">${esc(a.title)} · ${esc(a.category)}</option>`).join('');const opts='<option value="">Choose uploaded image</option>'+assets.map(a=>`<option value="${a.id}">${esc(a.title)} · ${esc(a.category)}</option>`).join('');if($('t-image-asset'))$('t-image-asset').innerHTML='<option value="">No image selected</option>'+assets.map(a=>`<option value="${a.id}">${esc(a.title)} · ${esc(a.category)}</option>`).join('');if($('content-media-select'))$('content-media-select').innerHTML=opts;$('media-library').querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>navigator.clipboard?.writeText(b.dataset.copy));$('media-library').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteAsset(b.dataset.delete))}async function deleteAsset(id){if(!confirm('Delete this image? Campaigns using it may lose their image.'))return;const a=assets.find(x=>x.id===id);const {error}=await sb.from('media_assets').delete().eq('id',id);if(error)return status('media-status',error.message,'error');if(a?.storage_path)await sb.storage.from('site-media').remove([a.storage_path]);await loadAssets()}async function saveCampaign(e){e.preventDefault();const a=assets.find(x=>x.id===$('campaign-image').value);if(!a)return status('campaign-status-message','Select an image from the media library.','error');const start=new Date($('campaign-start').value),end=new Date($('campaign-end').value);if(!(start<end))return status('campaign-status-message','End date must be after start date.','error');const row={sponsor_name:$('campaign-sponsor').value.trim(),title:$('campaign-title').value.trim(),placement:$('campaign-placement').value,media_asset_id:a.id,image_url:a.image_url,destination_url:$('campaign-url').value.trim()||null,starts_at:start.toISOString(),ends_at:end.toISOString(),status:$('campaign-status').value,created_by:(await sb.auth.getUser()).data.user.id};const {error}=await sb.from('sponsor_campaigns').insert(row);if(error)return status('campaign-status-message',error.message,'error');$('campaign-form').reset();status('campaign-status-message','Campaign saved. Active campaigns appear in their placement during the scheduled dates.','ok');await loadCampaigns()}async function loadCampaigns(){const {data,error}=await sb.from('sponsor_campaigns').select('*').order('created_at',{ascending:false});if(error)return status('campaign-status-message',error.message,'error');$('campaign-list').innerHTML=(data||[]).map(c=>`<div class="table-row"><b>${esc(c.sponsor_name)}</b><span>${esc(c.placement)}</span><span class="tag">${esc(c.status)}</span><button class="btn" data-pause="${c.id}" data-state="${c.status}">${c.status==='active'?'Pause':'Activate'}</button><button class="btn" data-remove="${c.id}">Delete</button></div>`).join('')||'<p class="muted">No sponsor campaigns created yet.</p>';$('campaign-list').querySelectorAll('[data-pause]').forEach(b=>b.onclick=()=>setCampaign(b.dataset.pause,b.dataset.state==='active'?'paused':'active'));$('campaign-list').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>removeCampaign(b.dataset.remove))}async function setCampaign(id,state){const {error}=await sb.from('sponsor_campaigns').update({status:state}).eq('id',id);if(error)return status('campaign-status-message',error.message,'error');await loadCampaigns()}async function removeCampaign(id){if(!confirm('Delete this sponsor campaign?'))return;const {error}=await sb.from('sponsor_campaigns').delete().eq('id',id);if(error)return status('campaign-status-message',error.message,'error');await loadCampaigns()}
async function loadContent(){
 const filter=$('content-filter')?.value||'all';let q=sb.from('site_content').select('*').order('sort_order',{ascending:true}).order('created_at',{ascending:false});
 if(filter!=='all')q=q.eq('section',filter);
 const {data,error}=await q;if(error)return status('content-status-message',error.message,'error');
 const rows=data||[];const host=$('content-records');if(!host)return;
 host.innerHTML=rows.map(r=>`<div class="table-row content-row"><div><b>${esc(r.title)}</b><small>${esc(r.section)} · ${esc(r.status)}</small><p>${esc(r.summary||'')}</p></div><div class="admin-actions"><button class="btn" data-edit-content="${r.id}">Edit</button><button class="btn" data-toggle-content="${r.id}" data-status="${r.status}">${r.status==='published'?'Unpublish':'Publish'}</button><button class="btn" data-delete-content="${r.id}">Delete</button></div></div>`).join('')||'<p class="muted">No content created yet. Use the form above to publish your first item.</p>';
 host.querySelectorAll('[data-edit-content]').forEach(b=>b.onclick=()=>editContent(rows.find(r=>r.id===b.dataset.editContent)));
 host.querySelectorAll('[data-toggle-content]').forEach(b=>b.onclick=()=>changeContentStatus(b.dataset.toggleContent,b.dataset.status==='published'?'draft':'published'));
 host.querySelectorAll('[data-delete-content]').forEach(b=>b.onclick=()=>deleteContent(b.dataset.deleteContent));
}
function editContent(r){if(!r)return;$('content-id').value=r.id;$('content-section').value=r.section;$('content-title').value=r.title||'';$('content-summary').value=r.summary||'';$('content-image').value=r.image_url||'';$('content-status').value=r.status||'draft';$('content-order').value=r.sort_order||0;$('content-slug').value=r.slug||'';$('content-body').value=r.body||'';$('content-metadata').value=JSON.stringify(r.metadata||{});$('content-save').textContent='Update content';$('content-form').scrollIntoView({behavior:'smooth',block:'start'});}
async function saveContent(e){e.preventDefault();let metadata={};try{metadata=JSON.parse($('content-metadata').value||'{}');if(!metadata||Array.isArray(metadata)||typeof metadata!=='object')throw new Error('JSON must be an object');}catch(err){return status('content-status-message','Extra details must be valid JSON object syntax.','error')}
 const row={section:$('content-section').value,title:$('content-title').value.trim(),summary:$('content-summary').value.trim()||null,image_url:$('content-image').value.trim()||null,status:$('content-status').value,sort_order:Number($('content-order').value)||0,slug:$('content-slug').value.trim()||null,body:$('content-body').value.trim()||null,metadata,updated_at:new Date().toISOString()};
 const id=$('content-id').value;let result;
 if(id)result=await sb.from('site_content').update(row).eq('id',id);else{row.created_by=(await sb.auth.getUser()).data.user.id;result=await sb.from('site_content').insert(row)}
 if(result.error)return status('content-status-message',result.error.message,'error');
 $('content-form').reset();$('content-id').value='';$('content-order').value='0';$('content-save').textContent='Save content';status('content-status-message','Saved. Published content is now available to the public website.','ok');await loadContent();
}
async function changeContentStatus(id,state){const {error}=await sb.from('site_content').update({status:state,updated_at:new Date().toISOString()}).eq('id',id);if(error)return status('content-status-message',error.message,'error');await loadContent()}
async function deleteContent(id){if(!confirm('Permanently delete this public content item?'))return;const {error}=await sb.from('site_content').delete().eq('id',id);if(error)return status('content-status-message',error.message,'error');status('content-status-message','Content deleted.','ok');await loadContent()}

document.addEventListener('DOMContentLoaded',()=>{init();$('content-form')?.addEventListener('submit',saveContent);$('content-cancel')?.addEventListener('click',()=>{$('content-form').reset();$('content-id').value='';$('content-save').textContent='Save content'});$('content-filter')?.addEventListener('change',loadContent)});
function tournamentFormRow(){
 const selectedMode=$('t-game-mode')?.value||'';const defaultTeamSize=selectedMode.includes('Free Fire')||selectedMode.includes('Battle Royale')?4:selectedMode.includes('COD Mobile Multiplayer')?5:null;
 return {title:$('t-name').value.trim(),game:$('t-game').value.trim(),...(selectedMode?{game_mode:selectedMode}:{}),...(defaultTeamSize?{team_size:defaultTeamSize}:{}),format:$('t-format').value,max_players:Number($('t-capacity').value),registration_deadline:$('t-deadline').value?new Date($('t-deadline').value).toISOString():null,starts_at:$('t-start').value?new Date($('t-start').value).toISOString():null,entry_type:$('t-entry').value,entry_fee:Number($('t-fee').value)||0,prize_description:$('t-prize').value.trim()||null,image_url:(assets.find(a=>a.id===$('t-image-asset')?.value)?.image_url)||null,rules:$('t-rules').value.trim()||null,match_duration_minutes:Number($('t-match-duration')?.value||30),break_between_matches_minutes:Number($('t-match-break')?.value||10),daily_start_time:$('t-daily-start')?.value||'09:00',daily_end_time:$('t-daily-end')?.value||'21:00',max_concurrent_matches:Number($('t-max-concurrent')?.value||4),timezone:'Africa/Lagos'};
}
function toLocalDateTime(value){if(!value)return '';const d=new Date(value);if(Number.isNaN(d.getTime()))return '';const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;}
async function createTournament(e){
 e.preventDefault();const row=tournamentFormRow();
 if(row.entry_type==='paid'&&row.entry_fee<=0)return status('tournament-admin-status','Enter a valid display fee or choose Free. Payments are not collected by this version.','error');
 const editingId=$('tournament-edit-id')?.value;
 let result;
 if(editingId){result=await sb.from('tournaments').update(row).eq('id',editingId);}
 else {const user=(await sb.auth.getUser()).data.user;result=await sb.from('tournaments').insert({...row,status:'registration_open',created_by:user.id});}
 if(result.error)return status('tournament-admin-status',result.error.message,'error');
 $('tournament-form').reset();if($('tournament-edit-id'))$('tournament-edit-id').value='';$('t-capacity').value=16;$('t-fee').value=0;$('t-match-duration').value=30;$('t-match-break').value=10;$('t-daily-start').value='09:00';$('t-daily-end').value='21:00';$('t-max-concurrent').value=4;$('tournament-save').textContent='Create tournament';$('tournament-cancel-edit').hidden=true;status('tournament-admin-status',editingId?'Tournament updated successfully.':'Tournament created. Players can now register.','ok');await loadTournaments();
}
function editTournament(t){if(!t)return;const set=(id,v)=>{const e=$(id);if(e)e.value=v??''};set('tournament-edit-id',t.id);set('t-name',t.title);set('t-game',t.game);set('t-game-mode',t.game_mode||'');set('t-format',t.format);set('t-capacity',t.max_players);set('t-deadline',toLocalDateTime(t.registration_deadline));set('t-start',toLocalDateTime(t.starts_at));set('t-entry',t.entry_type);set('t-fee',t.entry_fee);set('t-prize',t.prize_description);set('t-rules',t.rules);set('t-match-duration',t.match_duration_minutes||30);set('t-match-break',t.break_between_matches_minutes??10);set('t-daily-start',t.daily_start_time||'09:00');set('t-daily-end',t.daily_end_time||'21:00');set('t-max-concurrent',t.max_concurrent_matches||4);const asset=assets.find(a=>a.image_url===t.image_url);set('t-image-asset',asset?.id||'');$('tournament-save').textContent='Save tournament changes';$('tournament-cancel-edit').hidden=false;$('tournament-form').scrollIntoView({behavior:'smooth',block:'start'});status('tournament-admin-status',`Editing: ${t.title}`,'ok');}
function cancelTournamentEdit(){$('tournament-form').reset();$('tournament-edit-id').value='';$('t-capacity').value=16;$('t-fee').value=0;$('t-match-duration').value=30;$('t-match-break').value=10;$('t-daily-start').value='09:00';$('t-daily-end').value='21:00';$('t-max-concurrent').value=4;$('tournament-save').textContent='Create tournament';$('tournament-cancel-edit').hidden=true;status('tournament-admin-status','Edit cancelled.','');}
async function deleteTournament(id){
 const [{count:registrations, error:re},{count:matches,error:me}] = await Promise.all([sb.from('tournament_registrations').select('id',{count:'exact',head:true}).eq('tournament_id',id),sb.from('tournament_matches').select('id',{count:'exact',head:true}).eq('tournament_id',id)]);
 if(re||me)return status('tournament-admin-status',(re||me).message,'error');
 if((registrations||0)>0||(matches||0)>0)return status('tournament-admin-status','This tournament has registrations or fixtures. For safety, deletion is blocked. Close registration or cancel it instead; existing player and match history is protected.','error');
 if(!confirm('Permanently delete this empty tournament? This cannot be undone.'))return;
 const {error}=await sb.from('tournaments').delete().eq('id',id);if(error)return status('tournament-admin-status',error.message,'error');status('tournament-admin-status','Empty tournament deleted.','ok');await loadTournaments();
}
async function loadTournaments(){
 const host=$('tournament-admin-list');if(!host)return;
 const {data:ts,error}=await sb.from('tournaments').select('*').order('created_at',{ascending:false});
 if(error)return status('tournament-admin-status',error.message,'error');
 if(!ts?.length){host.innerHTML='<p class="muted">No tournaments created yet.</p>';return}
 let out='';
 for(const t of ts){
  const [{data:regs},{data:matches}]=await Promise.all([
   sb.from('tournament_registrations').select('*').eq('tournament_id',t.id).order('created_at'),
   sb.from('tournament_matches').select('id,status,round_number,match_number').eq('tournament_id',t.id)
  ]);
  const approved=(regs||[]).filter(r=>r.status==='approved').length;
  out+=`<div class="table-row tournament-admin-row"><div><b>${esc(t.title)}</b><small>${esc(t.game)} · ${esc(t.format)} · ${esc(t.status)} · ${approved}/${t.max_players} approved</small><p>${esc(t.prize_description||'No prize details')}</p></div><div class="admin-actions">
  <button class="btn" data-edit-tournament="${t.id}">Edit tournament</button><button class="btn" data-delete-tournament="${t.id}">Delete empty tournament</button><button class="btn" data-regs="${t.id}">Registrations (${(regs||[]).length})</button>
  <button class="btn" data-gen="${t.id}" ${matches?.length?'disabled':''}>Generate fixtures</button>
  ${matches?.length?`<button class="btn primary" data-schedule="${t.id}">Generate match dates & times</button>`:''}
  ${isSquadGame(t.game)?`<button class="btn" data-generate-squads="${t.id}">Generate tournament squads</button>`:''}
  <button class="btn" data-tstatus="${t.id}" data-state="${t.status}">${t.status==='registration_open'?'Close registration':'Open registration'}</button>
  </div><div class="registration-list" id="regs-${t.id}"></div><small>${(matches||[]).length} matches generated · ${Number(t.match_duration_minutes)||30} min per match · ${Number(t.break_between_matches_minutes)||0} min break · ${esc(t.timezone||'Africa/Lagos')}</small></div>`;
 }
 host.innerHTML=out;
 host.querySelectorAll('[data-gen]').forEach(b=>b.onclick=()=>generateFixtures(b.dataset.gen));
 host.querySelectorAll('[data-schedule]').forEach(b=>b.onclick=()=>scheduleMatches(b.dataset.schedule));
 host.querySelectorAll('[data-generate-squads]').forEach(b=>b.onclick=()=>generateTournamentSquads(b.dataset.generateSquads));
 host.querySelectorAll('[data-tstatus]').forEach(b=>b.onclick=()=>setTournamentStatus(b.dataset.tstatus,b.dataset.state==='registration_open'?'registration_closed':'registration_open'));
 host.querySelectorAll('[data-regs]').forEach(b=>b.onclick=()=>toggleRegistrations(b.dataset.regs,ts.find(t=>t.id===b.dataset.regs)));
 host.querySelectorAll('[data-edit-tournament]').forEach(b=>b.onclick=()=>editTournament(ts.find(t=>t.id===b.dataset.editTournament)));
 host.querySelectorAll('[data-delete-tournament]').forEach(b=>b.onclick=()=>deleteTournament(b.dataset.deleteTournament));
}
async function toggleRegistrations(id,t){
 const box=$('regs-'+id);if(!box)return;
 if(box.dataset.loaded==='1'){box.dataset.loaded='0';box.innerHTML='';return}
 const {data,error}=await sb.from('tournament_registrations').select('*').eq('tournament_id',id).order('created_at');
 if(error)return status('tournament-admin-status',error.message,'error');
 box.dataset.loaded='1';box.innerHTML=(data||[]).map(r=>`<div class="registration-line"><span>${esc(r.player_name)} · ${esc(r.game_player_id)} · ${esc(r.status)}</span>${r.status==='pending'?`<button class="btn" data-approve-reg="${r.id}">Approve</button><button class="btn" data-reject-reg="${r.id}">Reject</button>`:''}</div>`).join('')||'<p>No registrations.</p>';
 box.querySelectorAll('[data-approve-reg]').forEach(b=>b.onclick=()=>reviewRegistration(b.dataset.approveReg,'approved',id));
 box.querySelectorAll('[data-reject-reg]').forEach(b=>b.onclick=()=>reviewRegistration(b.dataset.rejectReg,'rejected',id));
}
async function reviewRegistration(id,state,tournamentId){
 const {error}=await sb.from('tournament_registrations').update({status:state}).eq('id',id);
 if(error)return status('tournament-admin-status',error.message,'error');
 status('tournament-admin-status',`Registration ${state}.`,'ok');await loadTournaments();
}
async function setTournamentStatus(id,state){
 const {error}=await sb.from('tournaments').update({status:state}).eq('id',id);
 if(error)return status('tournament-admin-status',error.message,'error');await loadTournaments();
}
async function generateFixtures(id){
 if(!confirm('Generate fixtures from approved registrations? This cannot be repeated after matches are created.'))return;
 const {data,error}=await sb.rpc('generate_tournament_fixtures',{p_tournament_id:id});
 if(error)return status('tournament-admin-status',error.message,'error');
 status('tournament-admin-status',`${data} match slots generated successfully.`,'ok');await loadTournaments();await loadMatchReviews();
}

async function scheduleMatches(id){
 if(!confirm('Generate dates and kick-off times for all eligible matches using this tournament’s duration, breaks and Nigeria-time window?'))return;
 status('tournament-admin-status','Generating match dates and kick-off times…');
 const {data,error}=await sb.rpc('schedule_tournament_matches',{p_tournament_id:id});
 if(error)return status('tournament-admin-status',error.message,'error');
 status('tournament-admin-status',`${data.scheduled_matches} matches scheduled. ${data.unscheduled_matches} matches still need scheduling. Times use ${data.timezone||'Africa/Lagos'}.`,'ok');
 await loadTournaments();
}

function isSquadGame(game){const g=String(game||'').toLowerCase();return g.includes('free fire')||g.includes('call of duty')||g.includes('cod mobile')||g.includes('codm')}
async function generateTournamentSquads(id){
 if(!confirm('Automatically create tournament-only squads from approved registrations? Free Fire uses 4 players per squad and Call of Duty Mobile uses 5 players per team unless a valid tournament team size was configured. Players will be assigned randomly for this first version.'))return;
 status('tournament-admin-status','Generating balanced tournament squads…');
 const {data,error}=await sb.rpc('generate_tournament_squads',{p_tournament_id:id});
 if(error)return status('tournament-admin-status',error.message,'error');
 status('tournament-admin-status',`${data.squad_count} tournament squads created with ${data.member_count} approved players (${data.squad_size} players per squad). Review the teams before sharing them with players.`,'ok');
 await loadTournaments();
}


// Stage 6: administrator matchday operations
let matchdayRows=[];
const localDateTime=value=>{if(!value)return '';const d=new Date(value);if(Number.isNaN(d.getTime()))return '';const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`};
const nigeriaDate=value=>value?new Intl.DateTimeFormat('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'}).format(new Date(value)):'Kick-off pending';
function lagosInputToIso(value){const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);if(!m)return null;const target=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5]);const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(target));const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));const represented=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);return new Date(target-(represented-target)).toISOString();}
async function loadMatchday(){
 const host=$('matchday-list');if(!host||!sb)return;
 host.innerHTML='<p class="muted">Loading fixtures…</p>';
 const {data:matches,error}=await sb.from('tournament_matches').select('*').order('scheduled_at',{ascending:true,nullsFirst:true}).order('round_number').order('match_number');
 if(error){host.innerHTML='';return status('matchday-status',error.message,'error')}
 const rows=[];
 for(const m of (matches||[])){
  const [{data:t},{data:r1},{data:r2},{data:room}]=await Promise.all([
   sb.from('tournaments').select('title,game,match_duration_minutes,timezone').eq('id',m.tournament_id).maybeSingle(),
   m.player1_registration_id?sb.from('tournament_registrations').select('player_name,game_player_id').eq('id',m.player1_registration_id).maybeSingle():Promise.resolve({data:null}),
   m.player2_registration_id?sb.from('tournament_registrations').select('player_name,game_player_id').eq('id',m.player2_registration_id).maybeSingle():Promise.resolve({data:null}),
   sb.from('match_connection_details').select('room_code,room_password,connection_note').eq('match_id',m.id).maybeSingle()
  ]);
  rows.push({...m,tournament:t,player1:r1,player2:r2,room:room||null});
 }
 matchdayRows=rows;renderMatchday();
}
function renderMatchday(){
 const host=$('matchday-list');if(!host)return;
 const filter=$('matchday-filter')?.value||'all';
 const rows=matchdayRows.filter(m=>filter==='all'||(filter==='unscheduled'&&!m.scheduled_at)||(filter!=='unscheduled'&&m.status===filter));
 const total=matchdayRows.length,scheduled=matchdayRows.filter(m=>m.scheduled_at).length,completed=matchdayRows.filter(m=>m.status==='completed').length,disputed=matchdayRows.filter(m=>m.status==='disputed').length;
 $('matchday-summary').innerHTML=`<div class="matchday-stat"><b>${total}</b><span>Total fixtures</span></div><div class="matchday-stat"><b>${scheduled}</b><span>Scheduled</span></div><div class="matchday-stat"><b>${completed}</b><span>Completed</span></div><div class="matchday-stat"><b>${disputed}</b><span>Disputed</span></div>`;
 if(!rows.length){host.innerHTML='<p class="muted">No fixtures match this filter yet. Generate fixtures and schedule them in Tournament Control.</p>';return}
 host.innerHTML=rows.map(m=>{const locked=['completed','cancelled','bye'].includes(String(m.status||'').toLowerCase());const room=m.room||{};return `<article class="matchday-card"><div class="matchday-card-head"><div><span class="tag">${esc(String(m.status||'pending').toUpperCase())}</span><h3>${esc(m.tournament?.title||'Tournament')} · Match ${esc(m.match_number??'—')}</h3><p class="muted">${esc(m.tournament?.game||'')} · Round ${esc(m.round_number??'—')}</p></div><div class="matchday-kickoff"><small>NIGERIA TIME</small><b>${esc(nigeriaDate(m.scheduled_at))}</b></div></div><div class="matchday-versus"><div><small>PLAYER 1</small><b>${esc(m.player1?.player_name||'TBD')}</b><span>${esc(m.player1?.game_player_id||'')}</span></div><strong>VS</strong><div><small>PLAYER 2</small><b>${esc(m.player2?.player_name||'TBD')}</b><span>${esc(m.player2?.game_player_id||'')}</span></div></div>${!locked?`<div class="matchday-tools"><form class="matchday-reschedule" data-reschedule="${m.id}"><label>New kick-off (Nigeria time)<input type="datetime-local" name="scheduled_at" value="${localDateTime(m.scheduled_at)}" required></label><button class="btn" type="submit">Save new time</button></form><form class="matchday-room-form" data-room="${m.id}"><div class="admin-grid"><div class="admin-field"><label>Room code</label><input name="room_code" maxlength="120" value="${esc(room.room_code||'')}" required></div><div class="admin-field"><label>Room password (optional)</label><input name="room_password" maxlength="120" value="${esc(room.room_password||'')}"></div><div class="admin-field"><label>Instructions (optional)</label><input name="connection_note" maxlength="500" value="${esc(room.connection_note||'')}"></div></div><button class="btn primary" type="submit">Publish private room details</button></form></div>`:'<p class="muted">This fixture is closed for schedule and room changes.</p>'}</article>`}).join('');
 host.querySelectorAll('[data-reschedule]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const value=new FormData(form).get('scheduled_at');const iso=lagosInputToIso(value);if(!iso)return status('matchday-status','Enter a valid kick-off date and time.','error');status('matchday-status','Checking schedule conflicts and saving…');const {error}=await sb.rpc('oj_admin_reschedule_match',{p_match_id:form.dataset.reschedule,p_scheduled_at:iso});if(error)return status('matchday-status',error.message,'error');status('matchday-status','Kick-off time updated successfully.','ok');await loadMatchday()}));
 host.querySelectorAll('[data-room]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(form);status('matchday-status','Publishing private room details…');const {error}=await sb.rpc('oj_publish_match_room',{p_match_id:form.dataset.room,p_room_code:String(f.get('room_code')||'').trim(),p_room_password:String(f.get('room_password')||'').trim()||null,p_connection_note:String(f.get('connection_note')||'').trim()||null});if(error)return status('matchday-status',error.message,'error');status('matchday-status','Private room details published for the assigned players.','ok');await loadMatchday()}));
}

let matchReviewCards=[];
function filterMatchReviews(){
 const q=String($('match-review-search')?.value||'').trim().toLowerCase();
 document.querySelectorAll('#match-review-list [data-review-card]').forEach(card=>{
  card.hidden=!!q&&!String(card.dataset.search||'').includes(q);
 });
}
async function loadMatchReviews(){
 const host=$('match-review-list');if(!host||!sb)return;
 host.innerHTML='<p class="muted">Loading referee queue…</p>';
 status('match-review-status','Loading pending submissions…');
 const {data:subs,error}=await sb.from('match_submissions').select('*').eq('status','pending').order('created_at',{ascending:true});
 if(error){host.innerHTML='';return status('match-review-status',error.message,'error')}
 matchReviewCards=[];
 const {data:{user:currentUser}}=await sb.auth.getUser();
 for(const s of (subs||[])){
  const {data:m,error:matchError}=await sb.from('tournament_matches').select('*').eq('id',s.match_id).maybeSingle();
  if(matchError||!m)continue;
  const [{data:t},{data:r1},{data:r2},{data:ev}]=await Promise.all([
   sb.from('tournaments').select('title,format,game').eq('id',m.tournament_id).maybeSingle(),
   m.player1_registration_id?sb.from('tournament_registrations').select('player_name,user_id,game_username,game_player_id,game_region').eq('id',m.player1_registration_id).maybeSingle():Promise.resolve({data:null}),
   m.player2_registration_id?sb.from('tournament_registrations').select('player_name,user_id,game_username,game_player_id,game_region').eq('id',m.player2_registration_id).maybeSingle():Promise.resolve({data:null}),
   sb.from('match_evidence').select('*').eq('submission_id',s.id)
  ]);
  const submittedByP1=!!r1?.user_id&&r1.user_id===s.submitted_by;
  const submittedByP2=!!r2?.user_id&&r2.user_id===s.submitted_by;
  const ownMatch=!!currentUser?.id&&(r1?.user_id===currentUser.id||r2?.user_id===currentUser.id);
  let p1Score=s.score_for,p2Score=s.score_against,orientation='Submitter perspective could not be confirmed — verify the evidence carefully.';
  if(submittedByP1){orientation=`Submitted by ${r1.player_name}; score is already in Player 1 / Player 2 order.`}
  else if(submittedByP2){p1Score=s.score_against;p2Score=s.score_for;orientation=`Submitted by ${r2.player_name}; score has been converted into Player 1 / Player 2 order.`}
  const evidence=[];
  for(const f of (ev||[])){
   const {data:u,error:urlError}=await sb.storage.from('match-evidence').createSignedUrl(f.storage_path,3600);
   if(!urlError&&u?.signedUrl){
    const imageType=String(f.mime_type||'').startsWith('image/');
    evidence.push(imageType?`<a class="evidence-preview" href="${esc(u.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(u.signedUrl)}" alt="${esc(f.file_name)}"><span>Open ${esc(f.file_name)}</span></a>`:`<a href="${esc(u.signedUrl)}" target="_blank" rel="noopener">View evidence: ${esc(f.file_name)}</a>`);
   }
  }
  const defaultWinner=p1Score===p2Score?'draw':(p1Score>p2Score?m.player1_registration_id:m.player2_registration_id);
  const search=[t?.title,m.match_number,r1?.player_name,r2?.player_name,r1?.game_username,r2?.game_username,s.notes,s.id].join(' ').toLowerCase();
  const ownBadge=ownMatch?'<span class="tag own-match-tag">YOUR MATCH — ADMIN REVIEW ENABLED</span>':'';
  const card=`<article class="card review-card" data-review-card data-search="${esc(search)}">
   <div class="review-card-top"><span class="tag">PENDING REVIEW</span>${ownBadge}</div>
   <h3>${esc(t?.title||'Tournament')} · Match ${esc(m.match_number??'—')}</h3>
   <p class="muted">${esc(t?.game||'')} · Round ${esc(m.round_number??'—')} · Submitted ${esc(new Date(s.created_at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'}))}</p>
   <div class="review-versus"><div><small>PLAYER 1</small><b>${esc(r1?.player_name||'TBD')}</b><span>${esc(r1?.game_username||r1?.game_player_id||'Game ID unavailable')}</span></div><strong>VS</strong><div><small>PLAYER 2</small><b>${esc(r2?.player_name||'TBD')}</b><span>${esc(r2?.game_username||r2?.game_player_id||'Game ID unavailable')}</span></div></div>
   <p>Submitted score (player perspective): <b>${s.score_for} – ${s.score_against}</b></p>
   <p class="review-orientation">${esc(orientation)}</p><p>${esc(s.notes||'No additional player notes.')}</p>
   <div class="review-evidence">${evidence.join('')||'<span class="muted">No evidence file attached.</span>'}</div>
   <div class="admin-grid"><div class="admin-field"><label>Official Player 1 score</label><input type="number" min="0" max="999" step="1" inputmode="numeric" id="sc1-${s.id}" value="${p1Score}"></div><div class="admin-field"><label>Official Player 2 score</label><input type="number" min="0" max="999" step="1" inputmode="numeric" id="sc2-${s.id}" value="${p2Score}"></div><div class="admin-field"><label>Official winner</label><select id="win-${s.id}">${t?.format==='round_robin'?'<option value="draw" '+(defaultWinner==='draw'?'selected':'')+'>Draw</option>':''}<option value="${esc(m.player1_registration_id||'')}" ${defaultWinner===m.player1_registration_id?'selected':''}>${esc(r1?.player_name||'Player 1')}</option><option value="${esc(m.player2_registration_id||'')}" ${defaultWinner===m.player2_registration_id?'selected':''}>${esc(r2?.player_name||'Player 2')}</option></select></div></div>
   <div class="admin-actions"><button class="btn primary" data-approve-match="${s.id}" data-mid="${m.id}">Approve official result</button><button class="btn" data-reject-match="${s.id}">Reject with reason</button></div>
  </article>`;
  matchReviewCards.push({html:card,ownMatch});
 }
 const ownCount=matchReviewCards.filter(x=>x.ownMatch).length;
 if($('match-review-summary'))$('match-review-summary').innerHTML=`<div class="match-review-stat"><b>${matchReviewCards.length}</b><span>Pending decisions</span></div><div class="match-review-stat"><b>${ownCount}</b><span>Your own matches</span></div><div class="match-review-stat"><b>${matchReviewCards.length-ownCount}</b><span>Other matches</span></div>`;
 host.innerHTML=matchReviewCards.map(x=>x.html).join('')||'<div class="empty">No pending match submissions. New player submissions will appear here.</div>';
 host.querySelectorAll('[data-approve-match]').forEach(b=>b.onclick=()=>approveMatch(b.dataset.approveMatch,b.dataset.mid));
 host.querySelectorAll('[data-reject-match]').forEach(b=>b.onclick=()=>rejectMatch(b.dataset.rejectMatch));
 filterMatchReviews();
 status('match-review-status',`Referee queue loaded: ${matchReviewCards.length} pending submission(s). Your own matches are included.`,'ok');
}
async function approveMatch(submissionId,matchId){
 const s1=Number($('sc1-'+submissionId).value),s2=Number($('sc2-'+submissionId).value),winnerValue=$('win-'+submissionId).value;
 if(!Number.isInteger(s1)||!Number.isInteger(s2)||s1<0||s2<0||s1>999||s2>999)return status('match-review-status','Enter whole-number scores from 0 to 999.','error');
 if(s1===s2&&winnerValue!=='draw')return status('match-review-status','For a drawn round-robin match, choose Draw. Single-elimination matches cannot be tied.','error');
 if(s1!==s2&&winnerValue==='draw')return status('match-review-status','Choose the player who won according to the official score.','error');
 if(!confirm('Confirm this official result? This will update the match, bracket progression and standings.'))return;
 const winner=winnerValue==='draw'?null:winnerValue;
 status('match-review-status','Saving official decision…');
 const {error}=await sb.rpc('admin_confirm_match',{p_match_id:matchId,p_score1:s1,p_score2:s2,p_winner_registration_id:winner});
 if(error)return status('match-review-status',error.message,'error');
 status('match-review-status','Official result approved. Match record and tournament standings have been updated.','ok');
 await Promise.all([loadMatchReviews(),loadTournaments(),loadMatchday()]);
}
async function rejectMatch(id){
 const reason=prompt('Enter the reason for rejecting this result (maximum 1000 characters):');if(reason===null)return;
 if(!reason.trim()||reason.trim().length>1000)return status('match-review-status','A rejection reason is required (up to 1000 characters).','error');
 const {error}=await sb.rpc('admin_reject_match_submission',{p_submission_id:id,p_reason:reason.trim()});
 if(error)return status('match-review-status',error.message,'error');
 status('match-review-status','Submission rejected. The match has been flagged for dispute/re-submission.','ok');
 await Promise.all([loadMatchReviews(),loadMatchday()]);
}

})();
