begin;
-- Private staff metadata stays out of the public case and tracking APIs.
alter table public.pilot_staff add column display_name text check(length(display_name) between 1 and 60);
create table public.pilot_assignments (
 id bigint generated always as identity primary key,
 incident_id uuid not null references public.pilot_incidents,
 actor uuid not null, owner_id uuid, priority text not null check(priority in ('Normal','High','Urgent')),
 created_at timestamptz not null default now()
);
create index on public.pilot_assignments(incident_id,id desc);
alter table public.pilot_assignments enable row level security;
revoke all on public.pilot_assignments from public,anon,authenticated,service_role;
grant select on public.pilot_assignments to service_role;

create function public.pilot_assign(reviewer_id uuid,case_id uuid,assignee uuid,level_name text,revision bigint)
returns void language plpgsql security definer set search_path = public,pg_temp as $$
begin
 if not exists(select 1 from pilot_staff where id=reviewer_id)
 or (assignee is not null and not exists(select 1 from pilot_staff where id=assignee))
 then raise exception 'unknown reviewer'; end if;
 perform 1 from pilot_incidents where id=case_id and status <> 'Confirmed resolved' for update;
 if not found or revision is distinct from coalesce((select max(id) from pilot_assignments where incident_id=case_id),0)
 then raise exception 'stale case'; end if;
 insert into pilot_assignments(incident_id,actor,owner_id,priority) values(case_id,reviewer_id,assignee,level_name);
end $$;

-- A single consistent snapshot for the Mumbai pilot, without PostgREST row truncation.
create function public.pilot_desk(reviewer_id uuid) returns jsonb
language sql stable security invoker set search_path = public,pg_temp as $$
 select jsonb_build_object(
 'staff',reviewer_id,
 'team',array(select jsonb_build_object('id',id,'name',coalesce(display_name,'Reviewer '||left(id::text,6))) from pilot_staff order by display_name,id),
 'messages',array(select jsonb_build_object('id',id,'topic',topic,'body',body) from pilot_messages where handled_at is null order by created_at),
 'reports',array(select to_jsonb(r) from (select id,area,category,latitude,longitude,description,created_at,owner_id,source from pilot_reports where not rejected and incident_id is null order by created_at) r),
 'proofs',array(select to_jsonb(p) from (select id,incident_id,distance_m,consent from pilot_proofs where decision='pending' order by created_at) p),
 'incidents',array(select jsonb_build_object('id',i.id,'status',i.status,'authority',i.authority,'area',i.area,'sample',i.sample,
 'created_at',i.created_at,'updated_at',i.updated_at,'latitude',i.latitude,'longitude',i.longitude,'radius_m',i.radius_m,'category',i.category,
 'priority',coalesce(a.priority,'Normal'),'owner_id',s.id,'revision',coalesce(a.id,0),
 'pilot_reports',array(select jsonb_build_object('id',r.id,'latitude',r.latitude,'longitude',r.longitude,'description',r.description) from pilot_reports r where r.incident_id=i.id order by r.created_at))
 from pilot_incidents i left join lateral (select * from pilot_assignments where incident_id=i.id order by id desc limit 1) a on true
 left join pilot_staff s on s.id=a.owner_id order by i.updated_at desc,i.id),
 'events',array(select to_jsonb(e) from (
 select incident_id,action,note,created_at,actor from pilot_events
 union all
 select a.incident_id,'Assignment',a.priority||' · '||case when a.owner_id is null then 'Unassigned' else coalesce(s.display_name,'Reviewer '||left(a.owner_id::text,6)) end,a.created_at,a.actor
 from pilot_assignments a left join pilot_staff s on s.id=a.owner_id
 ) e order by created_at desc)
 ) where exists(select 1 from pilot_staff where id=reviewer_id)
$$;
revoke all on function public.pilot_desk(uuid),public.pilot_assign(uuid,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.pilot_desk(uuid),public.pilot_assign(uuid,uuid,uuid,text,bigint) to service_role;
commit;
