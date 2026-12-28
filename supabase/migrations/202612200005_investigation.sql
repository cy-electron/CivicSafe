begin;
create table public.pilot_offices(
 id uuid primary key, name text not null check(length(trim(name)) between 2 and 100),
 ward text not null check(length(trim(ward)) between 1 and 40),
 department text not null check(length(trim(department)) between 2 and 80),
 contact text not null check(length(trim(contact)) between 3 and 180),
 tier text not null check(tier in ('Ward','Supervisor','City')),
 active boolean not null default true, revision int not null default 1
);
create unique index pilot_office_key on public.pilot_offices(lower(name),lower(ward),lower(department),tier);
create table public.pilot_journal(
 id bigint generated always as identity primary key,
 incident_id uuid references public.pilot_incidents,
 actor uuid not null, office_id uuid references public.pilot_offices,
 office text, action text not null check(action in ('Office added','Office updated','Office archived','Office restored','Handoff','Reminder','Escalation','Private note')),
 note text not null check(length(trim(note)) between 1 and 1000),
 channel text, reference text check(length(reference)<=120),
 created_at timestamptz not null default now()
);
create index pilot_journal_case on public.pilot_journal(incident_id,id desc);
alter table public.pilot_offices enable row level security;
alter table public.pilot_journal enable row level security;
revoke all on public.pilot_offices,public.pilot_journal from public,anon,authenticated,service_role;
grant select on public.pilot_offices,public.pilot_journal to service_role;

-- Deadlines depend on public status changes and completed contacts only.
create function public.pilot_schedule() returns table(incident_id uuid,due_at timestamptz,next_step text,last_office uuid)
language sql stable security invoker set search_path=public,pg_temp as $$
 select i.id,coalesce(t.created_at+interval '72 hours',i.updated_at+
 case when i.status='Disputed' then interval '24 hours' else interval '168 hours' end),
 case when t.id is null then 'Reminder' else 'Escalation' end,
 (select j.office_id from pilot_journal j where j.incident_id=i.id and j.action in ('Handoff','Reminder','Escalation') order by j.id desc limit 1)
 from pilot_incidents i left join lateral
 (select j.id,j.created_at from pilot_journal j where j.incident_id=i.id and j.action in ('Reminder','Escalation') and j.created_at>=i.updated_at order by j.id desc limit 1) t on true
 where i.status in ('Forwarded','Acknowledged','In progress','Disputed')
$$;

create function public.pilot_workbench(reviewer_id uuid) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
 select pilot_desk(reviewer_id)||jsonb_build_object(
 'offices',array(select to_jsonb(o) from pilot_offices o order by active desc,ward,name),
 'journal',array(select to_jsonb(j) from pilot_journal j order by id desc),
 'schedule',array(select to_jsonb(s) from pilot_schedule() s order by due_at),
 'evidenceLog',array(select jsonb_build_object('incident_id',incident_id,'created_at',created_at,'distance_m',distance_m,'decision',decision,'publish',publish) from pilot_proofs order by created_at desc),
 'origins',coalesce((select jsonb_object_agg(id,jsonb_build_object('source',source,'created_at',created_at)) from pilot_reports where incident_id is not null),'{}'::jsonb)
 ) where exists(select 1 from pilot_staff where id=reviewer_id)
$$;

create function public.pilot_investigate(reviewer_id uuid,target_id uuid,command text,payload jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
 i pilot_incidents; o pilot_offices; task record;
 memo text:=trim(payload->>'detail'); via text:=payload->>'channel'; ref text:=trim(payload->>'reference');
begin
 if not exists(select 1 from pilot_staff where id=reviewer_id) then raise exception 'staff required'; end if;
 if command in ('Office added','Office updated','Office archived','Office restored') then
   if command='Office added' then
    insert into pilot_offices(id,name,ward,department,contact,tier)
    values(target_id,trim(payload->>'name'),upper(trim(payload->>'ward')),trim(payload->>'department'),trim(payload->>'contact'),payload->>'tier') returning * into o;
   elsif command='Office updated' then
    update pilot_offices set name=trim(payload->>'name'),ward=upper(trim(payload->>'ward')),department=trim(payload->>'department'),contact=trim(payload->>'contact'),tier=payload->>'tier',revision=revision+1
    where id=target_id and active and revision=(payload->>'revision')::int returning * into strict o;
   else
    update pilot_offices set active=(command='Office restored'),revision=revision+1
    where id=target_id and active=(command='Office archived') and revision=(payload->>'revision')::int returning * into strict o;
   end if;
   insert into pilot_journal(actor,office_id,office,action,note) values(reviewer_id,o.id,o.name,command,o.department||' · '||o.ward||' · '||o.tier);
   return;
 end if;
 select * into strict i from pilot_incidents where id=target_id for update;
 if command='Private note' then
   insert into pilot_journal(actor,incident_id,action,note) values(reviewer_id,i.id,command,memo);
   return;
 end if;
 if command is null or command not in ('Handoff','Reminder','Escalation') or via is null or via not in ('Municipal portal','Email','In person','Phone')
 or (payload->>'completed') is distinct from 'true' or (payload->>'updated')::timestamptz is distinct from i.updated_at
 or coalesce(length(memo),0)<3 then raise exception 'invalid contact'; end if;
 select * into strict o from pilot_offices where id=(payload->>'office')::uuid and active and revision=(payload->>'revision')::int for share;
 if command='Handoff' then
   if i.status<>'Verified' then raise exception 'already recorded'; end if;
   perform pilot_review(reviewer_id,i.id,'Forwarded',null,concat_ws(' · ',via,nullif(ref,''),memo),o.name);
 else
   select * into strict task from pilot_schedule() s where s.incident_id=i.id;
   if task.due_at>now() or task.next_step<>command or (command='Escalation' and o.tier='Ward') then raise exception 'wrong stage'; end if;
 end if;
 insert into pilot_journal(incident_id,actor,office_id,office,action,note,channel,reference)
 values(i.id,reviewer_id,o.id,o.name,command,memo,via,ref);
end $$;
revoke all on function public.pilot_schedule(),public.pilot_workbench(uuid),public.pilot_investigate(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.pilot_schedule(),public.pilot_workbench(uuid),public.pilot_investigate(uuid,uuid,text,jsonb) to service_role;
commit;
