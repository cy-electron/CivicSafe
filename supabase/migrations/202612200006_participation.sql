begin;
create table public.pilot_support(
 incident_id uuid not null references public.pilot_incidents, visitor text not null check(length(visitor)=64),
 created_at timestamptz not null default now(), primary key(incident_id,visitor)
);
create index on public.pilot_support(visitor);
create table public.pilot_volunteers(
 visitor text primary key check(length(visitor)=64), last_active timestamptz not null default now(), alias text not null check(length(trim(alias)) between 2 and 50),
 kind text not null check(kind in ('Individual','Group')), created_at timestamptz not null default now()
);
create index on public.pilot_volunteers(last_active);
create table public.pilot_plans(
 id uuid primary key default gen_random_uuid(), incident_id uuid not null unique references public.pilot_incidents,
 visitor text not null unique references public.pilot_volunteers on delete cascade,
 planned date not null,created_at timestamptz not null default now()
);
alter table public.pilot_support enable row level security;
alter table public.pilot_volunteers enable row level security;
alter table public.pilot_plans enable row level security;
revoke all on public.pilot_support,public.pilot_volunteers,public.pilot_plans from public,anon,authenticated,service_role;
grant select on public.pilot_support,public.pilot_volunteers,public.pilot_plans to service_role;

create function public.pilot_end_plan() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status='Confirmed resolved' then delete from pilot_plans where incident_id=new.id; end if;
 return new;
end $$;
create trigger pilot_finish_plan after update of status on public.pilot_incidents for each row execute function public.pilot_end_plan();

create function public.pilot_participate(person text, command text, target uuid, details jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare today date:=(now() at time zone 'Asia/Kolkata')::date; site pilot_incidents; selected date;
begin
 if person is null or length(person)<>64 then raise exception 'invalid session'; end if;
 if command<>'Read' then
  delete from pilot_volunteers where last_active < now()-interval '90 days';
  update pilot_volunteers set last_active=now() where visitor=person;
 end if;
 if command='Register' then
  insert into pilot_volunteers(visitor,alias,kind) values(person,trim(details->>'alias'),details->>'kind');
 elsif command='Forget' then
  delete from pilot_volunteers where visitor=person;
  delete from pilot_support where visitor=person;
 elsif command='Withdraw' then
  delete from pilot_support where visitor=person and incident_id=target;
 elsif command='Cancel' then
  delete from pilot_plans where visitor=person and incident_id=target and id=(details->>'plan')::uuid;
  if not found then raise exception 'stale plan';end if;
 elsif command in ('Support','Plan') then
  select * into strict site from pilot_incidents where id=target and status<>'Confirmed resolved' for update;
  if command='Support' then
   insert into pilot_support values(target,person,now()) on conflict do nothing;
  else
   selected:=(details->>'day')::date;
   if selected<today or selected>today+6 or site.status='Authority reports resolved' or site.latitude is null or site.longitude is null then raise exception 'unavailable';end if;
   delete from pilot_plans where (incident_id=target or visitor=person) and planned<today;
   insert into pilot_plans(incident_id,visitor,planned) values(target,person,selected);
  end if;
 elsif command is distinct from 'Read' then raise exception 'unknown action';
 end if;
 return jsonb_build_object(
  'today',today,'profile',(select jsonb_build_object('alias',alias,'kind',kind) from pilot_volunteers where visitor=person and last_active>=now()-interval '90 days'),
  'support',coalesce((select jsonb_object_agg(incident_id,jsonb_build_object('count',n,'mine',mine))
  from (select incident_id,count(*) n,bool_or(visitor=person) mine from pilot_support group by incident_id) totals),'{}'::jsonb),
  'plans',coalesce((select jsonb_object_agg(incident_id,jsonb_build_object('day',planned,'mine',visitor=person,'id',case when visitor=person then id end)) from pilot_plans where planned>=today),'{}'::jsonb));
end $$;
create function public.pilot_community_desk(reviewer_id uuid) returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select pilot_workbench(reviewer_id)||jsonb_build_object('plans',array(
 select jsonb_build_object('id',p.id,'incident_id',p.incident_id,'day',p.planned,'alias',v.alias,'kind',v.kind)
 from pilot_plans p join pilot_volunteers v using(visitor) where planned>=(now() at time zone 'Asia/Kolkata')::date order by planned),
 'support',coalesce((select jsonb_object_agg(incident_id,n) from (select incident_id,count(*) n from pilot_support group by incident_id)s),'{}'::jsonb))
 where exists(select 1 from pilot_staff where id=reviewer_id)
$$;
create function public.pilot_release_plan(reviewer_id uuid,plan_id uuid,reason text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare incident uuid;
begin
 if not exists(select 1 from pilot_staff where id=reviewer_id) or coalesce(length(trim(reason)),0) not between 3 and 500 then raise exception 'invalid release';end if;
 delete from pilot_plans where id=plan_id returning incident_id into strict incident;
 insert into pilot_journal(incident_id,actor,action,note) values(incident,reviewer_id,'Private note','Volunteer plan released · '||trim(reason));
end $$;
revoke all on function public.pilot_end_plan(),public.pilot_participate(text,text,uuid,jsonb),public.pilot_community_desk(uuid),public.pilot_release_plan(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.pilot_participate(text,text,uuid,jsonb),public.pilot_community_desk(uuid),public.pilot_release_plan(uuid,uuid,text) to service_role;
commit;
