-- Run in the CivicSafe SQL editor only after verifying the first staff email.
-- Replace this placeholder with the verified reviewer address in the private dashboard.
insert into public.pilot_staff(id)
select id from auth.users
where lower(email)=lower('REPLACE_WITH_VERIFIED_EMAIL')
  and email_confirmed_at is not null
  and deleted_at is null
on conflict do nothing
returning 'Verified reviewer enrolled' as result;
