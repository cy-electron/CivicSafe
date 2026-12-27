begin;
-- Independent of legacy reports. Only server-side service_role may access these tables.
create table public.pilot_staff (id uuid primary key references auth.users);
create table public.pilot_incidents (
 id uuid primary key default gen_random_uuid(),
 area text not null, category text not null,
 status text not null default 'Verified' check(status in ('Verified','Forwarded','Acknowledged','In progress','Authority reports resolved','Confirmed resolved','Disputed')),
 authority text, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.pilot_reports (
 id uuid primary key default gen_random_uuid(),
 receipt_hash text unique not null,
 area text not null, category text not null,
 description text not null check(length(description) between 8 and 1000),
 latitude float8 not null check(latitude between -90 and 90),
 longitude float8 not null check(longitude between -180 and 180),
 media text unique not null, owner_id uuid,
 rejected boolean not null default false,
 incident_id uuid references public.pilot_incidents,
 created_at timestamptz not null default now(),
 check(not rejected or incident_id is null)
);
create table public.pilot_events (
 id bigint generated always as identity primary key,
 actor uuid not null, report_id uuid references public.pilot_reports,
 incident_id uuid references public.pilot_incidents,
 action text not null, note text not null,
 created_at timestamptz not null default now()
);
create index on public.pilot_reports(incident_id);
create index on public.pilot_reports(created_at) where not rejected and incident_id is null;
alter table public.pilot_staff enable row level security;
alter table public.pilot_incidents enable row level security;
alter table public.pilot_reports enable row level security;
alter table public.pilot_events enable row level security;
revoke all on public.pilot_staff, public.pilot_incidents, public.pilot_reports, public.pilot_events from public, anon, authenticated, service_role;
grant select on public.pilot_staff, public.pilot_incidents, public.pilot_reports, public.pilot_events to service_role;
grant insert on public.pilot_reports to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('pilot-evidence','pilot-evidence',false,20971520,array['image/jpeg','video/mp4']);
-- Existing permissive policies must not grant access to this new bucket.
create policy pilot_private on storage.objects as restrictive for all to anon, authenticated
 using (bucket_id <> 'pilot-evidence') with check (bucket_id <> 'pilot-evidence');

create function public.pilot_review(staff uuid, target uuid, operation text, related uuid, detail text, office text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare r pilot_reports; i pilot_incidents; destination uuid;
begin
 if not exists(select from pilot_staff where id=staff) or operation is null then raise exception 'unauthorized'; end if;
 if operation in ('Claim','Release','Approve','Reject','Link') then
   select * into strict r from pilot_reports where id=target and not rejected and incident_id is null for update;
   if operation='Claim' and r.owner_id is null then
     update pilot_reports set owner_id=staff where id=target;
   elsif r.owner_id is distinct from staff then raise exception 'claim required';
   elsif operation='Release' then update pilot_reports set owner_id=null where id=target;
   elsif operation='Reject' and length(trim(detail))>0 then update pilot_reports set rejected=true where id=target;
   elsif operation='Approve' then
     insert into pilot_incidents(area,category) values(r.area,r.category) returning id into destination;
   elsif operation='Link' then
     select id into strict destination from pilot_incidents where id=related and area=r.area and category=r.category and status<>'Confirmed resolved' for update;
   else raise exception 'invalid decision'; end if;
   if destination is not null then update pilot_reports set incident_id=destination where id=target; end if;
 else
   select * into strict i from pilot_incidents where id=target for update;
   if coalesce(length(trim(detail)),0)=0 or not (case i.status
     when 'Verified' then operation='Forwarded' and coalesce(length(trim(office)),0)>0
     when 'Forwarded' then operation in ('Acknowledged','In progress','Authority reports resolved')
     when 'Acknowledged' then operation in ('In progress','Authority reports resolved')
     when 'In progress' then operation='Authority reports resolved'
     when 'Authority reports resolved' then operation in ('Confirmed resolved','Disputed')
     when 'Confirmed resolved' then operation='Disputed'
     when 'Disputed' then operation in ('In progress','Authority reports resolved')
     else false end) then raise exception 'invalid transition'; end if;
   destination:=target;
   update pilot_incidents set status=operation,updated_at=now(),
     authority=case when operation='Forwarded' then trim(office) else authority end where id=target;
 end if;
 insert into pilot_events(actor,report_id,incident_id,action,note) values(staff,r.id,destination,operation,coalesce(detail,''));
 return destination;
end $$;
revoke all on function public.pilot_review(uuid,uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.pilot_review(uuid,uuid,text,uuid,text,text) to service_role;
commit;
