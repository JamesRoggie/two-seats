begin;
create schema if not exists seats_private;
revoke all on schema seats_private from public, anon, authenticated;
create table if not exists seats_private.vault (
 singleton boolean primary key check(singleton), digest bytea not null,
 rev bigint not null default 0, movies jsonb not null default '[]'
);
alter table seats_private.vault enable row level security;
create or replace function public.seats_sync(pin text, seen bigint, incoming jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v seats_private.vault;
begin
 select * into v from seats_private.vault where digest=sha256(convert_to(pin,'UTF8')) for update;
 if not found then raise exception 'invalid pairing code'; end if;
 if seen<>v.rev or seen is null then
   return jsonb_build_object('rev',v.rev,'movies',v.movies);
 end if;
 if incoming is not null then
   if jsonb_typeof(incoming)<>'array' then raise exception 'invalid data'; end if;
   update seats_private.vault set movies=incoming,rev=rev+1 where singleton=true and digest=v.digest and rev=v.rev returning rev into strict v.rev;
 end if;
 return jsonb_build_object('rev',v.rev);
end $$;
revoke all on function public.seats_sync(text,bigint,jsonb) from public;
grant execute on function public.seats_sync(text,bigint,jsonb) to anon, authenticated;
notify pgrst,'reload schema';
commit;
with code as materialized (select replace(gen_random_uuid()::text,'-','') as pin),
created as (
 insert into seats_private.vault(singleton,digest)
 select true,sha256(convert_to(pin,'UTF8')) from code
 on conflict do nothing returning singleton
)
select case when exists(select from created) then pin else '已有配对码，未更改' end as "配对码（请私下保存）" from code;
