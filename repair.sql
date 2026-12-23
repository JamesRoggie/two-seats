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
