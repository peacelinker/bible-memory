-- Data API is service-only. Browser bearer tokens are opaque, not Auth JWTs.
create schema if not exists heaven_private;
revoke all on schema heaven_private from public, anon, authenticated;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 username text not null check(username ~ '^[A-Za-z0-9_]{4,24}$'),
 login_key text generated always as (lower(username)) stored unique,
 auth_email text unique not null,
 nickname text not null check(char_length(nickname) between 1 and 32),
 suspended boolean not null default false,
 must_change boolean not null default false,
 created_at timestamptz not null default now(),
 last_active timestamptz,
 version integer not null default 0, session_epoch uuid not null default gen_random_uuid(), unique(id,session_epoch)
);
create table public.user_roles (
 user_id uuid primary key references public.profiles on delete cascade,
 role text not null check(role in ('user','super_admin'))
);
create table public.gateway_sessions (
 token_hash text primary key, session_epoch uuid not null,
 foreign key(user_id,session_epoch) references public.profiles(id,session_epoch) on delete cascade,
 user_id uuid not null references public.profiles on delete cascade,
 expires_at timestamptz not null
);
create index session_owner on public.gateway_sessions(user_id);
create index session_expiry on public.gateway_sessions(expires_at);
create table public.rate_limits (bucket text primary key, hits integer not null, expires_at timestamptz not null);
create index rate_expiry on public.rate_limits(expires_at);
create table public.announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 1 and 120),
 body text not null check(char_length(body) between 1 and 5000),
 pinned boolean not null default false, important boolean not null default false,
 visible boolean not null default true,
 starts_at timestamptz, ends_at timestamptz,
 created_at timestamptz not null default now(),
 check(starts_at < ends_at)
);
create table public.admin_audit_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid, target_id uuid,
 action text not null, result text not null, reason text not null default '',
 created_at timestamptz not null default now()
);
create index audit_recent on public.admin_audit_logs(created_at desc);
create table public.verse_similarity (verse_id text, related_id text, score real not null, primary key(verse_id,related_id));
-- Each document is keyed by its owner. All parts share one profiles.version.
do $$
declare t text;
begin
 foreach t in array array['learning_plans','milestones','verse_progress','memorization_attempts','error_records','study_sessions','user_settings','verse_notes'] loop
  execute format('create table public.%I(user_id uuid primary key references public.profiles on delete cascade, data jsonb not null)', t);
 end loop;
 foreach t in array array['profiles','user_roles','gateway_sessions','rate_limits','announcements','admin_audit_logs','verse_similarity','learning_plans','milestones','verse_progress','memorization_attempts','error_records','study_sessions','user_settings','verse_notes'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end $$;
revoke update,delete on public.admin_audit_logs from service_role;

-- Trusted Auth Admin API metadata only. Never read raw_user_meta_data.
create function heaven_private.provision() returns trigger
language plpgsql security definer set search_path='' as $$
declare login text := new.raw_app_meta_data->>'login';
 admin boolean := coalesce(new.raw_app_meta_data->>'bootstrap'='true',false);
begin
 if login is null or exists(select from public.profiles where id=new.id) then return new; end if;
 if lower(login)='sdm_04a' and not admin then raise exception 'reserved'; end if;
 insert into public.profiles(id,username,nickname,auth_email,must_change)
 values(new.id,login,coalesce(new.raw_app_meta_data->>'nickname',login),new.email,admin);
 insert into public.user_roles values(new.id,case when admin then 'super_admin' else 'user' end);
 if admin then insert into public.admin_audit_logs(actor_id,target_id,action,result) values(new.id,new.id,'bootstrap','ok'); end if;
 return new;
end $$;
create trigger heaven_signup after insert or update of raw_app_meta_data on auth.users for each row execute function heaven_private.provision();

create function heaven_private.revoke_sessions() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from public.gateway_sessions where user_id=new.id;
 update public.profiles set session_epoch=gen_random_uuid() where id=new.id;
 return new;
end $$;
create trigger heaven_rotation after update of encrypted_password on auth.users for each row
 when (old.encrypted_password is distinct from new.encrypted_password) execute function heaven_private.revoke_sessions();
create trigger heaven_suspend after update of suspended on public.profiles for each row
 when (new.suspended) execute function heaven_private.revoke_sessions();
revoke all on all functions in schema heaven_private from public,anon,authenticated;

create function public.allowed(k text,lim integer) returns boolean
language plpgsql set search_path=public,pg_temp as $$
declare n integer;
begin
 delete from rate_limits where expires_at<=now();
 delete from gateway_sessions where expires_at<=now();
 insert into rate_limits values(k,1,now()+interval '10 minutes')
 on conflict(bucket) do update set hits=rate_limits.hits+1 returning hits into n;
 return n<=lim;
end $$;

create function public.load_state(uid uuid) returns jsonb language sql stable set search_path=public,pg_temp as $$
select jsonb_build_object('version',p.version,'state',case when l.data is not null then
 jsonb_build_object('plan',l.data,'attempts',a.data,'progress',v.data,'errors',e.data,'settings',s.data,'notes',n.data) end)
from profiles p left join learning_plans l on l.user_id=p.id
left join memorization_attempts a on a.user_id=p.id left join verse_progress v on v.user_id=p.id
left join error_records e on e.user_id=p.id left join user_settings s on s.user_id=p.id
left join verse_notes n on n.user_id=p.id where p.id=uid
$$;
create function public.save_state(uid uuid,previous integer,s jsonb) returns integer language plpgsql set search_path=public,pg_temp as $$
declare rev integer;
begin
 update profiles set version=version+1,last_active=now() where id=uid and version=previous returning version into rev;
 if not found then return null; end if;
 if s is null then
  delete from learning_plans where user_id=uid;
  delete from milestones where user_id=uid;
  delete from memorization_attempts where user_id=uid;
  delete from verse_progress where user_id=uid;
  delete from error_records where user_id=uid;
  delete from user_settings where user_id=uid;
  delete from verse_notes where user_id=uid;
  delete from study_sessions where user_id=uid;
  return rev;
 end if;
 insert into learning_plans values(uid,s->'plan') on conflict(user_id) do update set data=excluded.data;
 insert into milestones values(uid,coalesce(s#>'{plan,milestones}','[]')) on conflict(user_id) do update set data=excluded.data;
 insert into memorization_attempts values(uid,s->'attempts') on conflict(user_id) do update set data=excluded.data;
 insert into verse_progress values(uid,s->'progress') on conflict(user_id) do update set data=excluded.data;
 insert into error_records values(uid,s->'errors') on conflict(user_id) do update set data=excluded.data;
 insert into user_settings values(uid,s->'settings') on conflict(user_id) do update set data=excluded.data;
 insert into verse_notes values(uid,s->'notes') on conflict(user_id) do update set data=excluded.data;
 insert into study_sessions values(uid,(select coalesce(jsonb_object_agg(day,seconds),'{}') from
  (select (to_timestamp((item->>'at')::bigint/1000.0) at time zone 'Asia/Seoul')::date as day,sum((item->>'seconds')::numeric) seconds from jsonb_array_elements(s->'attempts') item group by 1) d))
 on conflict(user_id) do update set data=excluded.data;
 return rev;
end $$;

create function public.verse_number(ref text) returns int language sql immutable strict set search_path=pg_catalog as $$
 select (array[0,20,49,71,82,96,113,130,143,164,175,194,211,229,249,257,278,296,320,341,356,383])[split_part(ref,':',1)::int]+split_part(ref,':',2)::int
$$;
revoke all on function public.verse_number(text) from public,anon,authenticated;
grant execute on function public.verse_number(text) to service_role;

create view public.member_metrics with(security_invoker=true) as
select p.id,p.username,p.nickname,p.created_at,p.last_active,p.suspended,r.role,
 coalesce(l.data->>'type','regular') as course,
 coalesce(l.data->>'start',case when l.data->>'type' is null or l.data->>'type'='regular' then '2027-01-01' end) as start_date,
 coalesce(l.data->>'end',l.data#>>'{milestones,3}',case when l.data->>'type' is null or l.data->>'type'='regular' then '2027-12-31' end) as end_date,
 coalesce(verse_number(l.data->>'to'),404)-coalesce(verse_number(l.data->>'from'),1)+1 goal_count,
 case when (now() at time zone 'Asia/Seoul')::date<=coalesce((l.data#>>'{milestones,0}')::date,date '2027-03-31') then 1
      when (now() at time zone 'Asia/Seoul')::date<=coalesce((l.data#>>'{milestones,1}')::date,date '2027-06-30') then 2
      when (now() at time zone 'Asia/Seoul')::date<=coalesce((l.data#>>'{milestones,2}')::date,date '2027-09-30') then 3 else 4 end quarter,
 v.*,a.*,coalesce(jsonb_array_length(e.data),0) as errors
from public.profiles p join public.user_roles r on r.user_id=p.id
left join public.learning_plans l on l.user_id=p.id
left join public.error_records e on e.user_id=p.id
left join public.verse_progress vp on vp.user_id=p.id
left join public.memorization_attempts ma on ma.user_id=p.id
cross join lateral (select count(*) filter(where level>0) studied,
 count(*) filter(where level>=3 and ordinal between coalesce(verse_number(l.data->>'from'),1) and coalesce(verse_number(l.data->>'to'),404)) goal_complete,
 max(last_study) latest_progress,
 count(*) filter(where level>=3) lv3,count(*) filter(where level>=4) lv4,
 count(*) filter(where level>=5) lv5,count(*) filter(where level>=6) lv6
 from (select verse_number(key) ordinal, (value->>'last')::bigint last_study,(value->>'level')::int level from jsonb_each(vp.data)) x) v
cross join lateral (select count(*) attempts,coalesce(sum((item->>'seconds')::numeric),0) seconds,
 round(avg((item->>'accuracy')::numeric),1) accuracy,max((item->>'at')::bigint) recent
 from jsonb_array_elements(ma.data) item) a;
revoke all on public.member_metrics from public,anon,authenticated;
grant select on public.member_metrics to service_role;
revoke all on function public.allowed(text,integer), public.load_state(uuid), public.save_state(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.allowed(text,integer), public.load_state(uuid), public.save_state(uuid,integer,jsonb) to service_role;



create function public.overview() returns jsonb language sql stable set search_path=public,pg_temp as $$
with members as (select * from member_metrics where role='user'),
quarters as (
 select case when chapter<=6 then 1 when chapter<=11 then 2 when chapter<=17 then 3 else 4 end q,
 count(*) filter(where level>=3) lv3, count(*) filter(where level>=4) lv4
 from (select split_part(key,':',1)::int chapter,(value->>'level')::int level
 from verse_progress cross join lateral jsonb_each(data)
 where user_id in(select id from members)) x group by 1
)
select jsonb_build_object('members',count(*),'studiedToday',count(*) filter(where to_timestamp(greatest(latest_progress,recent)/1000.0)>=date_trunc('day',now(),'Asia/Seoul')),'today',count(*) filter(where last_active>=date_trunc('day',now(),'Asia/Seoul')),
 'week',count(*) filter(where last_active>=now()-interval '7 days'),
 'new',count(*) filter(where created_at>=now()-interval '7 days'),
 'dormant',count(*) filter(where coalesce(last_active,created_at)<now()-interval '30 days'),
 'suspended',count(*) filter(where suspended),'seconds',coalesce(sum(seconds),0),'avgSeconds',coalesce(avg(seconds),0),
 'lv3',coalesce(sum(lv3),0),'lv4',coalesce(sum(lv4),0),'accuracy',round(avg(accuracy),1),
 'quarters',coalesce((select jsonb_object_agg(q,jsonb_build_object('lv3',lv3,'lv4',lv4)) from quarters),'{}'))
from members
$$;
create function public.member_detail(uid uuid) returns jsonb language sql stable set search_path=public,pg_temp as $$
select jsonb_build_object(
 'chapters',(select jsonb_object_agg(chapter,n) from (
 select split_part(key,':',1) chapter,count(*) n from verse_progress cross join lateral jsonb_each(data)
 where user_id=uid and (value->>'level')::int>=3 group by 1) x),
 'days',(select jsonb_object_agg(key,value) from (select key,value from study_sessions cross join lateral jsonb_each(data) where user_id=uid order by key desc limit 7) x),
 'types',(select jsonb_object_agg(kind,total) from (select item->>'type' kind,sum((item->>'count')::int) total from error_records cross join lateral jsonb_array_elements(data) item where user_id=uid group by 1) counts),
 'mistakes',(select coalesce(sum((item->>'count')::int),0) from error_records cross join lateral jsonb_array_elements(data) item where user_id=uid)
)
$$;
revoke all on function public.overview(),public.member_detail(uuid) from public,anon,authenticated;
grant execute on function public.overview(),public.member_detail(uuid) to service_role;
