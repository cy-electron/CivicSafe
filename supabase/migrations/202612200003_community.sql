begin;
alter table pilot_messages add column event_key text unique;
alter table pilot_reports add column source_key text unique, add column source text not null default 'Web';
alter table pilot_incidents add column latitude float8, add column longitude float8,
 add column radius_m int not null default 20 check(radius_m in (20,30)),
 add column sample boolean not null default false;
create table pilot_proofs(
 id uuid primary key default gen_random_uuid(), incident_id uuid not null references pilot_incidents,
 latitude float8 not null check(latitude between -90 and 90), longitude float8 not null check(longitude between -180 and 180),
 media text not null unique check(media like '%.jpg'), distance_m float8 not null default 0,
 consent boolean not null default false, publish boolean not null default false,
 decision text not null default 'pending' check(decision in ('pending','approved','rejected')),
 created_at timestamptz not null default now(), check(not publish or (consent and decision='approved'))
);
create index on pilot_proofs(incident_id);
alter table pilot_proofs enable row level security;
revoke all on pilot_proofs from public,anon,authenticated,service_role;
grant select,insert on pilot_proofs to service_role;
alter table pilot_incidents add column proof_id uuid references pilot_proofs;
-- The first accepted report fixes the public incident location. Subsequent links cannot move it.
create function pilot_pin() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.incident_id is not null and old.incident_id is null then
 update pilot_incidents set latitude=new.latitude,longitude=new.longitude where id=new.incident_id and latitude is null;
 if not found then
   -- A duplicate must describe the same issue and be close to the original location.
   update pilot_incidents set radius_m=30 where id=new.incident_id and category=new.category and
     12742000*asin(sqrt(least(1.0,power(sin(radians(new.latitude-latitude)/2),2)+cos(radians(latitude))*cos(radians(new.latitude))*power(sin(radians(new.longitude-longitude)/2),2))))<=20;
   if not found then raise exception 'not the same location'; end if;
 end if;
 end if;
 return new;
end $$;
create trigger pin_case after update of incident_id on pilot_reports for each row execute function pilot_pin();
create function pilot_distance() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare i pilot_incidents;
begin
 select * into strict i from pilot_incidents where id=new.incident_id for update;
 if i.latitude is null or i.longitude is null or i.status='Confirmed resolved' then raise exception 'case unavailable'; end if;
 new.distance_m:=12742000*asin(sqrt(least(1.0,power(sin(radians(new.latitude-i.latitude)/2),2)+cos(radians(i.latitude))*cos(radians(new.latitude))*power(sin(radians(new.longitude-i.longitude)/2),2))));
 if new.distance_m>i.radius_m then raise exception 'outside radius'; end if;
 return new;
end $$;
create trigger check_location before insert on pilot_proofs for each row execute function pilot_distance();
create function pilot_guard_closure() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='Confirmed resolved' and not exists(select from pilot_proofs where id=new.proof_id and incident_id=new.id and decision='approved' and distance_m<=new.radius_m) then
 raise exception 'matching reviewed photograph required';
 end if;
 if new.status='Disputed' then new.proof_id=null; end if;
 return new;
end $$;
create trigger closure_guard before insert or update on pilot_incidents for each row execute function pilot_guard_closure();
create function pilot_decide_proof(staff uuid, proof uuid, accepted boolean, share boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare p pilot_proofs; i pilot_incidents;
begin
 if not exists(select from pilot_staff where id=staff) then raise exception 'unauthorized'; end if;
 select * into strict i from pilot_incidents where id=(select incident_id from pilot_proofs where id=proof) for update;
 select * into strict p from pilot_proofs where id=proof and decision='pending' for update;
 if accepted then
 if i.status='Confirmed resolved' or p.distance_m>i.radius_m or (i.status='Disputed' and p.created_at<i.updated_at) then raise exception 'stale proof'; end if;
 update pilot_proofs set decision='approved',publish=share and consent where id=proof;
 update pilot_incidents set status='Confirmed resolved',proof_id=proof,updated_at=now() where id=i.id;
 update pilot_proofs set decision='rejected' where incident_id=i.id and decision='pending';
 else update pilot_proofs set decision='rejected' where id=proof;
 end if;
 insert into pilot_events(actor,incident_id,action,note) values(staff,i.id,case when accepted then 'Confirmed resolved' else 'Proof rejected' end, 'Photo review '||proof::text);
end $$;
revoke all on function pilot_decide_proof(uuid,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function pilot_decide_proof(uuid,uuid,boolean,boolean) to service_role;
commit;



