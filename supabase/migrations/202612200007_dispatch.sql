begin;
-- A reservation never expires into a fresh submission. Resolve unknown outcomes first.
create table public.pilot_dispatches (
 id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.pilot_incidents,
 actor uuid not null, office_id uuid not null references public.pilot_offices,
 route text not null check(route in ('bmc','rail','state')),
 site text not null, office text not null, revision int not null,
 phase text not null check(phase in ('Reserved','Uncertain','Failed','Filed')),
 reference text, reason text not null, created_at timestamptz not null default now(),
 changed_at timestamptz not null default now(), checked_at timestamptz
);
create unique index pilot_dispatch_live on public.pilot_dispatches(incident_id) where phase <> 'Failed';
create unique index pilot_dispatch_receipt on public.pilot_dispatches(route,upper(reference)) where reference is not null;
alter table public.pilot_dispatches enable row level security;
revoke all on public.pilot_dispatches from public,anon,authenticated,service_role;
grant select on public.pilot_dispatches to service_role;

create function public.pilot_forwarding_desk(reviewer_id uuid) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
select pilot_community_desk(reviewer_id)||jsonb_build_object('dispatches',
array(select to_jsonb(d) from pilot_dispatches d order by created_at desc))
where exists(select 1 from pilot_staff where id=reviewer_id)
$$;

create function public.pilot_dispatch(reviewer_id uuid,target_id uuid,command text,payload jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
 i pilot_incidents; d pilot_dispatches; o pilot_offices;
 memo text:=trim(coalesce(payload->>'detail',''));
 ref text:=upper(trim(coalesce(payload->>'reference','')));
 dest text:=payload->>'route'; kind text:=payload->>'site';
 portal text; outcome text:=payload->>'outcome';
begin
 if not exists(select from pilot_staff where id=reviewer_id) then raise exception 'staff required'; end if;
 select * into strict i from pilot_incidents where id=target_id for update;
 select * into d from pilot_dispatches where incident_id=target_id and phase<>'Failed' for update;
 if command='Handoff' then
   if d.id is not null or payload->>'channel'='Municipal portal' then raise exception 'reserved'; end if;
   perform pilot_investigate(reviewer_id,target_id,command,payload);
   return;
 end if;
 if length(memo) not between 3 and 600 or (payload->>'confirmed') is distinct from 'true' then raise exception 'confirmation required'; end if;
 if command='Reserve' then
   portal:=case dest when 'bmc' then 'https://marg.mcgm.gov.in/MARG/welcomePage.html'
     when 'rail' then 'https://railmadad.indianrailways.gov.in/madad/final/ComplaintOnStation.jsp'
     when 'state' then 'https://grievances.maharashtra.gov.in/en' end;
   if i.status<>'Verified' or d.id is not null or i.latitude is null or i.longitude is null or
     i.updated_at is distinct from (payload->>'updated')::timestamptz or portal is null
     or kind is null or kind not in ('Street','Station','State asset','Other') or
     (kind<>case dest when 'bmc' then 'Street' when 'rail' then 'Station' else 'State asset' end and length(memo)<15)
     then raise exception 'invalid route'; end if;
   select * into strict o from pilot_offices where id=(payload->>'office')::uuid and active
   and revision=(payload->>'revision')::int and contact=portal for share;
   insert into pilot_dispatches(incident_id,actor,office_id,office,revision,route,site,phase,reason)
     values(i.id,reviewer_id,o.id,o.name,o.revision,dest,kind,'Reserved',memo) returning * into d;
 else
   if d.id is null or d.id is distinct from (payload->>'attempt')::uuid or d.changed_at is distinct from (payload->>'changed')::timestamptz
     then raise exception 'refresh'; end if;
   if command='Reconcile' then
     if d.phase<>'Filed' or ref<>d.reference or outcome is null or outcome not in ('No change','Acknowledged','In progress','Authority reports resolved','Disputed')
      or i.status is distinct from (payload->>'status') then raise exception 'check reference'; end if;
     if outcome<>'No change' then perform pilot_review(reviewer_id,i.id,outcome,null,memo,null); end if;
     update pilot_dispatches set checked_at=now(),changed_at=now() where id=d.id;
     memo:=outcome||' - '||memo;
   elsif d.phase='Filed' or i.status<>'Verified' then raise exception 'closed';
   elsif command='Take over' and d.actor<>reviewer_id and d.changed_at<now()-interval '30 minutes' then
     update pilot_dispatches set actor=reviewer_id,phase='Uncertain',changed_at=now() where id=d.id;
   elsif d.actor<>reviewer_id then raise exception 'reserved by another reviewer';
   elsif command in ('Failed','Uncertain') then
     update pilot_dispatches set phase=command,changed_at=now() where id=d.id;
   elsif command='File' then
     if ref !~ '^[A-Z0-9][A-Z0-9_/-]{3,59}$' or ref in ('NONE','NULL','UNKNOWN','PENDING','TEST','NOTAVAILABLE') or ref !~ '[0-9]' then raise exception 'receipt required'; end if;
     if exists(select from pilot_journal j where j.action='Handoff' and upper(trim(j.reference))=ref and j.office_id=d.office_id) then raise exception 'receipt already used'; end if;
     -- Honour the office snapshot even if a directory entry changed during filing.
     update pilot_dispatches set phase='Filed',reference=ref,changed_at=now() where id=d.id;
     perform pilot_review(reviewer_id,i.id,'Forwarded',null,memo,d.office);
     insert into pilot_journal(incident_id,actor,office_id,office,action,note,channel,reference)
       values(i.id,reviewer_id,d.office_id,d.office,'Handoff',memo,'Municipal portal',ref);
     return;
   else raise exception 'unknown operation'; end if;
 end if;
 insert into pilot_journal(incident_id,actor,action,note) values
 (i.id,reviewer_id,'Private note','Portal '||d.route||' / '||command||' - '||memo);
end $$;
revoke all on function public.pilot_forwarding_desk(uuid),public.pilot_dispatch(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.pilot_forwarding_desk(uuid),public.pilot_dispatch(uuid,uuid,text,jsonb) to service_role;
commit;
