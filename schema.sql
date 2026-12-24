begin;
create table public.kai_backup (
 owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=5000000),
 revision uuid not null default gen_random_uuid(),
 saved_at timestamptz not null default now()
);
alter table public.kai_backup enable row level security;
revoke all on public.kai_backup from public, anon, authenticated;
grant select, delete on public.kai_backup to authenticated;
grant insert(payload), update(payload) on public.kai_backup to authenticated;
create policy own_backup on public.kai_backup for all to authenticated
 using ((select auth.uid())=owner) with check ((select auth.uid())=owner);
create function public.kai_version() returns trigger language plpgsql set search_path = '' as $$
begin
 new.revision=gen_random_uuid();
 new.saved_at=now();
 return new;
end;
$$;
create trigger stamp before update on public.kai_backup for each row execute function public.kai_version();
commit;
