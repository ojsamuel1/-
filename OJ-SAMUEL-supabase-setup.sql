-- OJ SAMUEL Supabase installation
-- Target: Supabase PostgreSQL. Run as project owner in SQL Editor.
-- Safe to re-run for this schema. Does not create/promote an administrator.
begin;

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Core identity and authorization
-- ---------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('super_admin','admin')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create or replace function public.oj_is_admin()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid()
      and a.role in ('super_admin','admin')
  );
$$;

create or replace function public.oj_has_role(p_roles text[])
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid() and a.role = any(p_roles)
  );
$$;

revoke all on function public.oj_is_admin() from public;
revoke all on function public.oj_has_role(text[]) from public;
grant execute on function public.oj_is_admin() to authenticated;
grant execute on function public.oj_has_role(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Public CMS, media and sponsorship
-- ---------------------------------------------------------------------------
create table if not exists public.site_content (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('homepage','games','tournaments','matches','rankings','players','teams','news','champions')),
  title text not null check (char_length(title) between 1 and 140),
  summary text check (summary is null or char_length(summary) <= 280),
  body text,
  image_url text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  sort_order integer not null default 0,
  slug text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists site_content_section_slug_uq
  on public.site_content(section, slug) where slug is not null;
create index if not exists site_content_public_order_idx
  on public.site_content(status, section, sort_order, created_at desc);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 100),
  category text not null check (category in ('sponsor','product_ad','tournament','game','news','player','team','general')),
  alt_text text,
  storage_path text not null unique,
  image_url text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists media_assets_created_idx on public.media_assets(created_at desc);

create table if not exists public.sponsor_campaigns (
  id uuid primary key default gen_random_uuid(),
  sponsor_name text not null check (char_length(sponsor_name) between 1 and 100),
  title text not null check (char_length(title) between 1 and 120),
  placement text not null check (placement in ('homepage','live_arena','tournament','product_ad','news_media','player_dashboard','championship_wall')),
  media_asset_id uuid references public.media_assets(id) on delete set null,
  image_url text not null,
  destination_url text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','active','paused','completed')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint sponsor_campaign_dates_chk check (ends_at > starts_at),
  constraint sponsor_campaign_url_chk check (destination_url is null or destination_url ~* '^https?://')
);
create index if not exists sponsor_campaign_public_idx
  on public.sponsor_campaigns(status, starts_at, ends_at, placement);

-- ---------------------------------------------------------------------------
-- Tournament operations
-- ---------------------------------------------------------------------------
create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  game text not null,
  format text not null check (format in ('single_elimination','round_robin')),
  max_players integer not null check (max_players between 2 and 512),
  registration_deadline timestamptz,
  starts_at timestamptz,
  entry_type text not null default 'free' check (entry_type in ('free','paid')),
  entry_fee numeric(12,2) not null default 0 check (entry_fee >= 0),
  prize_description text,
  image_url text,
  rules text,
  status text not null default 'registration_open'
    check (status in ('draft','registration_open','registration_closed','in_progress','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint paid_fee_display_chk check (entry_type <> 'paid' or entry_fee > 0)
);
create index if not exists tournaments_public_idx on public.tournaments(status, starts_at);
create index if not exists tournaments_created_idx on public.tournaments(created_at desc);

create table if not exists public.tournament_registrations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  player_name text not null check (char_length(player_name) between 1 and 80),
  game_player_id text not null check (char_length(game_player_id) between 1 and 100),
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  unique (tournament_id, user_id)
);
create index if not exists registrations_tournament_idx
  on public.tournament_registrations(tournament_id, status, created_at);
create index if not exists registrations_user_idx
  on public.tournament_registrations(user_id, status);

create table if not exists public.tournament_matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  round_number integer not null check (round_number >= 1),
  match_number integer not null check (match_number >= 1),
  player1_registration_id uuid references public.tournament_registrations(id) on delete set null,
  player2_registration_id uuid references public.tournament_registrations(id) on delete set null,
  winner_registration_id uuid references public.tournament_registrations(id) on delete set null,
  score1 integer check (score1 between 0 and 999),
  score2 integer check (score2 between 0 and 999),
  status text not null default 'scheduled'
    check (status in ('scheduled','awaiting_review','disputed','completed','bye')),
  next_match_number integer,
  next_slot smallint check (next_slot in (1,2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, round_number, match_number),
  constraint match_players_distinct_chk check (
    player1_registration_id is null or player2_registration_id is null
    or player1_registration_id <> player2_registration_id
  ),
  constraint match_score_pair_chk check (
    (score1 is null and score2 is null) or (score1 is not null and score2 is not null)
  )
);
create index if not exists matches_tournament_round_idx on public.tournament_matches(tournament_id, round_number, match_number);
create index if not exists matches_player1_idx on public.tournament_matches(player1_registration_id);
create index if not exists matches_player2_idx on public.tournament_matches(player2_registration_id);
create index if not exists matches_status_idx on public.tournament_matches(status);

create table if not exists public.match_submissions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.tournament_matches(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete cascade,
  score_for integer not null check (score_for between 0 and 999),
  score_against integer not null check (score_against between 0 and 999),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  rejection_reason text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create unique index if not exists one_pending_submission_per_match
  on public.match_submissions(match_id) where status = 'pending';
create index if not exists submissions_status_created_idx on public.match_submissions(status, created_at);
create index if not exists submissions_submitter_idx on public.match_submissions(submitted_by, created_at desc);

create table if not exists public.match_evidence (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.match_submissions(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  created_at timestamptz not null default now()
);
create index if not exists match_evidence_submission_idx on public.match_evidence(submission_id);

create table if not exists public.tournament_standings (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  registration_id uuid not null references public.tournament_registrations(id) on delete cascade,
  player_name text not null,
  played integer not null default 0 check (played >= 0),
  wins integer not null default 0 check (wins >= 0),
  draws integer not null default 0 check (draws >= 0),
  losses integer not null default 0 check (losses >= 0),
  goal_difference integer not null default 0,
  points integer not null default 0 check (points >= 0),
  position integer not null default 0 check (position >= 0),
  updated_at timestamptz not null default now(),
  unique (tournament_id, registration_id)
);
create index if not exists standings_tournament_position_idx on public.tournament_standings(tournament_id, position);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);

-- ---------------------------------------------------------------------------
-- Timestamp and workflow triggers
-- ---------------------------------------------------------------------------
create or replace function public.oj_touch_updated_at()
returns trigger language plpgsql set search_path = pg_catalog, public
as $$ begin new.updated_at := now(); return new; end $$;

drop trigger if exists tournaments_touch_updated_at on public.tournaments;
create trigger tournaments_touch_updated_at before update on public.tournaments
for each row execute function public.oj_touch_updated_at();

create or replace function public.oj_tournament_status_guard()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.status='registration_open' and old.status is distinct from new.status
     and exists(select 1 from public.tournament_matches where tournament_id=new.id) then
    raise exception 'Registration cannot be reopened after fixtures have been generated';
  end if;
  return new;
end $$;
drop trigger if exists tournament_status_guard on public.tournaments;
create trigger tournament_status_guard before update of status on public.tournaments
for each row execute function public.oj_tournament_status_guard();
drop trigger if exists site_content_touch_updated_at on public.site_content;
create trigger site_content_touch_updated_at before update on public.site_content
for each row execute function public.oj_touch_updated_at();
drop trigger if exists matches_touch_updated_at on public.tournament_matches;
create trigger matches_touch_updated_at before update on public.tournament_matches
for each row execute function public.oj_touch_updated_at();

create or replace function public.oj_registration_guard()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare t public.tournaments%rowtype; approved_count integer;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'You may only register your own signed-in account';
  end if;
  select * into t from public.tournaments where id = new.tournament_id for update;
  if not found or t.status <> 'registration_open' then
    raise exception 'Registration is not open for this tournament';
  end if;
  if t.registration_deadline is not null and now() > t.registration_deadline then
    raise exception 'The registration deadline has passed';
  end if;
  select count(*) into approved_count from public.tournament_registrations
    where tournament_id = new.tournament_id and status in ('pending','approved');
  if approved_count >= t.max_players then
    raise exception 'Tournament capacity has been reached';
  end if;
  if new.status <> 'pending' then
    raise exception 'New registrations must begin as pending';
  end if;
  return new;
end $$;

drop trigger if exists tournament_registration_guard on public.tournament_registrations;
create trigger tournament_registration_guard before insert on public.tournament_registrations
for each row execute function public.oj_registration_guard();

create or replace function public.oj_registration_review_guard()
returns trigger language plpgsql
set search_path = pg_catalog, public
as $$
declare t_id uuid; cap integer; cnt integer;
begin
  if new.status is distinct from old.status then
    if not public.oj_is_admin() then raise exception 'Administrator permission required'; end if;
    if new.status not in ('approved','rejected','withdrawn') then raise exception 'Invalid review status'; end if;
    if new.status = 'approved' then
      select tournament_id into t_id from public.tournament_registrations where id = new.id;
      if exists(select 1 from public.tournament_matches where tournament_id=t_id) then
        raise exception 'Registrations cannot be approved after fixtures have been generated';
      end if;
      select max_players into cap from public.tournaments where id = t_id for update;
      select count(*) into cnt from public.tournament_registrations
        where tournament_id = t_id and status = 'approved' and id <> new.id;
      if cnt >= cap then raise exception 'Tournament capacity has been reached'; end if;
    end if;
    new.reviewed_at := now();
    new.reviewed_by := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists tournament_registration_review_guard on public.tournament_registrations;
create trigger tournament_registration_review_guard before update on public.tournament_registrations
for each row execute function public.oj_registration_review_guard();

create or replace function public.oj_submission_guard()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare m public.tournament_matches%rowtype; r1 public.tournament_registrations%rowtype; r2 public.tournament_registrations%rowtype;
begin
  if auth.uid() is null or new.submitted_by <> auth.uid() then raise exception 'Invalid submitter'; end if;
  select * into m from public.tournament_matches where id = new.match_id for update;
  if not found or m.status not in ('scheduled','disputed') then
    raise exception 'This match is not accepting submissions';
  end if;
  if m.player1_registration_id is null or m.player2_registration_id is null then
    raise exception 'This match is waiting for its opponent or previous round result';
  end if;
  select * into r1 from public.tournament_registrations where id = m.player1_registration_id;
  select * into r2 from public.tournament_registrations where id = m.player2_registration_id;
  if not (
    (r1.user_id = auth.uid() and r1.status = 'approved')
    or (r2.user_id = auth.uid() and r2.status = 'approved')
  ) then raise exception 'You are not an approved participant in this match'; end if;
  if new.status <> 'pending' then raise exception 'New submissions must be pending'; end if;
  if exists(select 1 from public.match_submissions s where s.match_id = new.match_id and s.status = 'pending') then
    raise exception 'A result submission is already awaiting review';
  end if;
  update public.tournament_matches set status = 'awaiting_review' where id = m.id;
  return new;
end $$;
drop trigger if exists match_submission_guard on public.match_submissions;
create trigger match_submission_guard before insert on public.match_submissions
for each row execute function public.oj_submission_guard();

create or replace function public.oj_evidence_guard()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare s public.match_submissions%rowtype;
begin
  select * into s from public.match_submissions where id = new.submission_id;
  if not found or s.submitted_by <> auth.uid() or s.status <> 'pending' then
    raise exception 'Evidence must belong to your pending submission';
  end if;
  if split_part(new.storage_path,'/',1) <> auth.uid()::text
     or split_part(new.storage_path,'/',2) <> (select match_id::text from public.match_submissions where id = new.submission_id) then
    raise exception 'Evidence path does not match your account and match';
  end if;
  return new;
end $$;
drop trigger if exists match_evidence_guard on public.match_evidence;
create trigger match_evidence_guard before insert on public.match_evidence
for each row execute function public.oj_evidence_guard();

-- ---------------------------------------------------------------------------
-- Standings calculation
-- ---------------------------------------------------------------------------
create or replace function public.oj_recalculate_standings(p_tournament_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  delete from public.tournament_standings where tournament_id = p_tournament_id;
  if not exists(select 1 from public.tournaments where id=p_tournament_id and format='round_robin') then return; end if;
  insert into public.tournament_standings
    (tournament_id,registration_id,player_name,played,wins,draws,losses,goal_difference,points,position)
  with approved_players as (
    select r.id,r.player_name from public.tournament_registrations r
    where r.tournament_id=p_tournament_id and r.status='approved'
  ), played as (
    select m.player1_registration_id as rid, m.score1 as gf, m.score2 as ga
      from public.tournament_matches m where m.tournament_id=p_tournament_id and m.status='completed'
    union all
    select m.player2_registration_id, m.score2, m.score1
      from public.tournament_matches m where m.tournament_id=p_tournament_id and m.status='completed'
  ), stats as (
    select p.id,p.player_name,
      count(pl.rid)::integer as played,
      count(*) filter(where pl.gf>pl.ga)::integer as wins,
      count(*) filter(where pl.gf=pl.ga)::integer as draws,
      count(*) filter(where pl.gf<pl.ga)::integer as losses,
      coalesce(sum(pl.gf-pl.ga),0)::integer as gd,
      (count(*) filter(where pl.gf>pl.ga)*3 + count(*) filter(where pl.gf=pl.ga))::integer as pts
    from approved_players p left join played pl on pl.rid=p.id
    group by p.id,p.player_name
  ), ranked as (
    select *, row_number() over(order by pts desc,gd desc,wins desc,player_name asc)::integer as pos from stats
  )
  select p_tournament_id,id,player_name,played,wins,draws,losses,gd,pts,pos from ranked;
end $$;

-- ---------------------------------------------------------------------------
-- Fixture generation: admin only; idempotently refuses duplicate generation
-- ---------------------------------------------------------------------------
create or replace function public.generate_tournament_fixtures(p_tournament_id uuid)
returns integer language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare t public.tournaments%rowtype; regs uuid[]; n integer; i integer; j integer; total_rounds integer; match_no integer; round_no integer; created_count integer:=0; next_no integer; slots integer;
begin
  if not public.oj_is_admin() then raise exception 'Administrator permission required'; end if;
  select * into t from public.tournaments where id=p_tournament_id for update;
  if not found then raise exception 'Tournament not found'; end if;
  if exists(select 1 from public.tournament_matches where tournament_id=p_tournament_id) then
    raise exception 'Fixtures already exist for this tournament';
  end if;
  select array_agg(id order by created_at,id) into regs
    from public.tournament_registrations where tournament_id=p_tournament_id and status='approved';
  n := coalesce(array_length(regs,1),0);
  if n < 2 then raise exception 'At least two approved registrations are required'; end if;
  if n > t.max_players then raise exception 'Approved registrations exceed tournament capacity'; end if;
  if t.format='round_robin' then
    match_no:=0;
    for i in 1..n-1 loop
      for j in i+1..n loop
        match_no:=match_no+1;
        insert into public.tournament_matches(tournament_id,round_number,match_number,player1_registration_id,player2_registration_id)
        values(p_tournament_id,i,match_no,regs[i],regs[j]);
        created_count:=created_count+1;
      end loop;
    end loop;
  elsif t.format='single_elimination' then
    slots:=1;
    while slots<n loop slots:=slots*2; end loop;
    total_rounds:=0; i:=slots;
    while i>1 loop total_rounds:=total_rounds+1; i:=i/2; end loop;
    -- Create all bracket slots first so byes can feed forward.
    for round_no in 1..total_rounds loop
      match_no:=1;
      while match_no <= slots/(2^round_no) loop
        insert into public.tournament_matches(tournament_id,round_number,match_number,player1_registration_id,player2_registration_id,next_match_number,next_slot)
        values(p_tournament_id,round_no,match_no,null,null,
          case when round_no<total_rounds then ceil(match_no::numeric/2)::integer else null end,
          case when round_no<total_rounds then case when mod(match_no,2)=1 then 1 else 2 end else null end);
        created_count:=created_count+1;
        match_no:=match_no+1;
      end loop;
    end loop;
    -- Populate first round with entrants; empty slots are BYEs.
    for match_no in 1..slots/2 loop
      declare a uuid; b uuid; mid uuid; begin
        if match_no <= slots-n then
          a:=regs[match_no];
          b:=null;
        else
          a:=regs[(slots-n)+2*(match_no-(slots-n))-1];
          b:=regs[(slots-n)+2*(match_no-(slots-n))];
        end if;
        update public.tournament_matches set player1_registration_id=a,player2_registration_id=b,
          status=case when a is not null and b is null then 'bye' else 'scheduled' end,
          winner_registration_id=case when a is not null and b is null then a else null end,
          score1=case when a is not null and b is null then 1 else null end,
          score2=case when a is not null and b is null then 0 else null end
        where tournament_id=p_tournament_id and round_number=1 and tournament_matches.match_number=match_no
        returning id into mid;
        if a is not null and b is null then
          update public.tournament_matches nx set
            player1_registration_id=case when mod(match_no,2)=1 then a else nx.player1_registration_id end,
            player2_registration_id=case when mod(match_no,2)=0 then a else nx.player2_registration_id end
          where nx.tournament_id=p_tournament_id and nx.round_number=2 and nx.match_number=ceil(match_no::numeric/2)::integer;
        end if;
      end;
    end loop;
    -- Later rounds remain scheduled until both feeder matches produce winners; do not mistake a pending feeder for a bye.
  else
    raise exception 'Unsupported tournament format';
  end if;
  update public.tournaments set status='in_progress' where id=p_tournament_id;
  perform public.oj_recalculate_standings(p_tournament_id);
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),'fixtures_generated','tournament',p_tournament_id,jsonb_build_object('format',t.format,'approved_players',n,'matches_created',created_count));
  return created_count;
end $$;

-- ---------------------------------------------------------------------------
-- Admin review RPCs. The admin may not approve a match involving their own account.
-- ---------------------------------------------------------------------------
create or replace function public.admin_confirm_match(
  p_match_id uuid, p_score1 integer, p_score2 integer, p_winner_registration_id uuid
) returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare m public.tournament_matches%rowtype; t public.tournaments%rowtype; s public.match_submissions%rowtype;
begin
  if not public.oj_is_admin() then raise exception 'Administrator permission required'; end if;
  if p_score1 is null or p_score2 is null or p_score1 not between 0 and 999 or p_score2 not between 0 and 999 then
    raise exception 'Scores must be whole numbers from 0 to 999';
  end if;
  select * into m from public.tournament_matches where id=p_match_id for update;
  if not found or m.status<>'awaiting_review' then raise exception 'Match is not awaiting review'; end if;
  select * into t from public.tournaments where id=m.tournament_id;
  if exists(select 1 from public.tournament_registrations r where r.id in (m.player1_registration_id,m.player2_registration_id) and r.user_id=auth.uid()) then
    raise exception 'An administrator cannot approve a result for their own match';
  end if;
  if t.format='round_robin' and p_score1=p_score2 then
    if p_winner_registration_id is not null then raise exception 'A drawn match must have no winner'; end if;
  else
    if p_score1=p_score2 then raise exception 'Elimination matches cannot end in a draw'; end if;
    if p_winner_registration_id is distinct from case when p_score1>p_score2 then m.player1_registration_id else m.player2_registration_id end then
      raise exception 'Winner does not match the official score';
    end if;
  end if;
  if p_winner_registration_id is not null and p_winner_registration_id not in (m.player1_registration_id,m.player2_registration_id) then
    raise exception 'Winner must be one of the assigned players';
  end if;
  select * into s from public.match_submissions where match_id=p_match_id and status='pending' order by created_at desc limit 1 for update;
  if not found then raise exception 'No pending submission exists for this match'; end if;
  update public.match_submissions set status='approved',reviewed_at=now(),reviewed_by=auth.uid() where id=s.id;
  update public.tournament_matches set score1=p_score1,score2=p_score2,winner_registration_id=p_winner_registration_id,status='completed' where id=p_match_id;
  if t.format='single_elimination' and p_winner_registration_id is not null and m.next_match_number is not null then
    update public.tournament_matches nx set
      player1_registration_id=case when m.next_slot=1 then p_winner_registration_id else nx.player1_registration_id end,
      player2_registration_id=case when m.next_slot=2 then p_winner_registration_id else nx.player2_registration_id end,
      status=case when (case when m.next_slot=1 then nx.player2_registration_id else nx.player1_registration_id end) is null then 'scheduled' else nx.status end
    where nx.tournament_id=m.tournament_id and nx.round_number=m.round_number+1 and nx.match_number=m.next_match_number;
  elsif t.format='single_elimination' and m.next_match_number is null then
    update public.tournaments set status='completed' where id=m.tournament_id;
  end if;
  perform public.oj_recalculate_standings(m.tournament_id);
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),'match_result_approved','match',p_match_id,jsonb_build_object('submission_id',s.id,'score1',p_score1,'score2',p_score2,'winner_registration_id',p_winner_registration_id));
end $$;

create or replace function public.admin_reject_match_submission(p_submission_id uuid,p_reason text)
returns void language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare s public.match_submissions%rowtype; m public.tournament_matches%rowtype; reason text;
begin
  if not public.oj_is_admin() then raise exception 'Administrator permission required'; end if;
  reason:=nullif(btrim(coalesce(p_reason,'')),'');
  if reason is null or char_length(reason)>1000 then raise exception 'Provide a rejection reason up to 1000 characters'; end if;
  select * into s from public.match_submissions where id=p_submission_id for update;
  if not found or s.status<>'pending' then raise exception 'Pending submission not found'; end if;
  select * into m from public.tournament_matches where id=s.match_id for update;
  if exists(select 1 from public.tournament_registrations r where r.id in (m.player1_registration_id,m.player2_registration_id) and r.user_id=auth.uid()) then
    raise exception 'An administrator cannot reject a result for their own match';
  end if;
  update public.match_submissions set status='rejected',rejection_reason=reason,reviewed_at=now(),reviewed_by=auth.uid() where id=s.id;
  update public.tournament_matches set status='disputed' where id=m.id and status='awaiting_review';
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details)
  values(auth.uid(),'match_submission_rejected','match_submission',s.id,jsonb_build_object('match_id',s.match_id,'reason',reason));
end $$;

revoke all on function public.oj_recalculate_standings(uuid) from public, anon, authenticated;

-- Prevent clients from calling privileged RPCs as anonymous users.
revoke all on function public.generate_tournament_fixtures(uuid) from public, anon;
revoke all on function public.admin_confirm_match(uuid,integer,integer,uuid) from public, anon;
revoke all on function public.admin_reject_match_submission(uuid,text) from public, anon;
grant execute on function public.generate_tournament_fixtures(uuid) to authenticated;
grant execute on function public.admin_confirm_match(uuid,integer,integer,uuid) to authenticated;
grant execute on function public.admin_reject_match_submission(uuid,text) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.admin_users enable row level security;
alter table public.site_content enable row level security;
alter table public.media_assets enable row level security;
alter table public.sponsor_campaigns enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_registrations enable row level security;
alter table public.tournament_matches enable row level security;
alter table public.match_submissions enable row level security;
alter table public.match_evidence enable row level security;
alter table public.tournament_standings enable row level security;
alter table public.audit_logs enable row level security;

-- Remove only policies owned by this installation so re-running is deterministic.
do $$ declare p record; begin
  for p in select schemaname,tablename,policyname from pg_policies
    where schemaname='public' and tablename in
    ('admin_users','site_content','media_assets','sponsor_campaigns','tournaments','tournament_registrations','tournament_matches','match_submissions','match_evidence','tournament_standings','audit_logs')
  loop execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;

create policy admin_users_read_self on public.admin_users for select to authenticated using (user_id=auth.uid() or public.oj_is_admin());
create policy site_content_public_read on public.site_content for select to anon,authenticated using (status='published');
create policy site_content_admin_all on public.site_content for all to authenticated using (public.oj_has_role(array['super_admin','admin'])) with check (public.oj_has_role(array['super_admin','admin']));
create policy media_assets_admin_all on public.media_assets for all to authenticated using (public.oj_has_role(array['super_admin','admin'])) with check (public.oj_has_role(array['super_admin','admin']));
create policy sponsor_campaigns_public_read on public.sponsor_campaigns for select to anon,authenticated using (status='active' and starts_at<=now() and ends_at>=now());
create policy sponsor_campaigns_admin_all on public.sponsor_campaigns for all to authenticated using (public.oj_has_role(array['super_admin','admin'])) with check (public.oj_has_role(array['super_admin','admin']));
create policy tournaments_public_read on public.tournaments for select to anon,authenticated using (status in ('registration_open','registration_closed','in_progress','completed'));
create policy tournaments_admin_all on public.tournaments for all to authenticated using (public.oj_has_role(array['super_admin','admin'])) with check (public.oj_has_role(array['super_admin','admin']));
create policy registrations_player_read on public.tournament_registrations for select to authenticated using (user_id=auth.uid() or public.oj_is_admin());
create policy registrations_player_insert on public.tournament_registrations for insert to authenticated with check (user_id=auth.uid() and status='pending');
create policy registrations_admin_update on public.tournament_registrations for update to authenticated using (public.oj_has_role(array['super_admin','admin'])) with check (public.oj_has_role(array['super_admin','admin']));
create policy matches_assigned_read on public.tournament_matches for select to authenticated using (
  public.oj_is_admin() or exists(select 1 from public.tournament_registrations r where r.id in (player1_registration_id,player2_registration_id) and r.user_id=auth.uid())
);
create policy submissions_participant_read on public.match_submissions for select to authenticated using (
  submitted_by=auth.uid() or public.oj_is_admin()
);
create policy submissions_player_insert on public.match_submissions for insert to authenticated with check (submitted_by=auth.uid() and status='pending');
create policy submissions_admin_update on public.match_submissions for update to authenticated using (public.oj_is_admin()) with check (public.oj_is_admin());
create policy evidence_participant_read on public.match_evidence for select to authenticated using (
  public.oj_is_admin() or exists(select 1 from public.match_submissions s where s.id=submission_id and s.submitted_by=auth.uid())
);
create policy evidence_player_insert on public.match_evidence for insert to authenticated with check (
  exists(select 1 from public.match_submissions s where s.id=submission_id and s.submitted_by=auth.uid() and s.status='pending')
);
create policy standings_signed_in_read on public.tournament_standings for select to authenticated using (true);
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using (public.oj_is_admin());

-- Explicit least-privilege grants (RLS remains the row-level authority).
revoke all on public.admin_users,public.site_content,public.media_assets,public.sponsor_campaigns,
  public.tournaments,public.tournament_registrations,public.tournament_matches,
  public.match_submissions,public.match_evidence,public.tournament_standings,public.audit_logs from anon,authenticated;
grant select on public.site_content,public.sponsor_campaigns,public.tournaments to anon,authenticated;
grant select on public.admin_users to authenticated;
grant select,insert,update,delete on public.site_content to authenticated;
grant select,insert,delete on public.media_assets to authenticated;
grant select,insert,delete on public.sponsor_campaigns to authenticated;
grant update(status) on public.sponsor_campaigns to authenticated;
grant select,insert on public.tournaments to authenticated;
grant update(status) on public.tournaments to authenticated;
grant select,insert on public.tournament_registrations to authenticated;
grant update(status) on public.tournament_registrations to authenticated;
grant select on public.tournament_matches to authenticated;
grant select,insert on public.match_submissions to authenticated;
grant select,insert on public.match_evidence to authenticated;
grant select on public.tournament_standings,public.audit_logs to authenticated;
grant usage,select on all sequences in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets: evidence private; CMS media public-read.
-- ---------------------------------------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('match-evidence','match-evidence',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('site-media','site-media',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public=excluded.public,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='storage' and tablename='objects'
    and policyname in ('oj_evidence_player_upload','oj_evidence_participant_read','oj_evidence_admin_read','oj_site_media_public_read','oj_site_media_admin_write')
  loop execute format('drop policy if exists %I on storage.objects',p.policyname); end loop;
end $$;

create policy oj_evidence_player_upload on storage.objects for insert to authenticated
with check (
  bucket_id='match-evidence'
  and (storage.foldername(name))[1]=auth.uid()::text
  and exists (
    select 1 from public.tournament_matches m
    join public.tournament_registrations r on r.id in (m.player1_registration_id,m.player2_registration_id)
    where m.id::text=(storage.foldername(name))[2]
      and r.user_id=auth.uid() and r.status='approved'
      and m.status in ('scheduled','disputed')
  )
);
create policy oj_evidence_participant_read on storage.objects for select to authenticated
using (
  bucket_id='match-evidence' and (
    public.oj_is_admin() or (storage.foldername(name))[1]=auth.uid()::text
  )
);
create policy oj_evidence_admin_read on storage.objects for delete to authenticated
using (bucket_id='match-evidence' and public.oj_is_admin());
create policy oj_site_media_public_read on storage.objects for select to anon,authenticated
using (bucket_id='site-media');
create policy oj_site_media_admin_write on storage.objects for all to authenticated
using (bucket_id='site-media' and public.oj_has_role(array['super_admin','admin']))
with check (bucket_id='site-media' and public.oj_has_role(array['super_admin','admin']));

commit;

-- First administrator creation is deliberately NOT automated.
-- Follow ADMIN_SETUP_GUIDE.txt and insert the first admin from the SQL Editor
-- after creating and confirming the account in Supabase Auth.
