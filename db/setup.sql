create schema study;
revoke all on schema study from public,anon,authenticated;
create table study.devices (digest bytea primary key, expires timestamptz, created timestamptz default now());
create table study.items (k text primary key,v jsonb not null,rev bigint not null);
create sequence study.counter;
create function study.code() returns text language plpgsql set search_path='' as $$
declare c text:=encode(extensions.gen_random_bytes(12),'hex');
begin insert into study.devices values(sha256(convert_to(c,'UTF8')),now()+interval '10 minutes',now());return c;end$$;
create function public.study_sync(token text, op text, changes jsonb default '[]', cursor_id bigint default 0) returns jsonb language plpgsql security definer set search_path='' as $$
declare h bytea:=sha256(convert_to(token,'UTF8')); c text; x jsonb; result jsonb;
begin
if op='pair' then
 delete from study.devices where digest=h and expires>now();
 if not found then raise exception 'Invalid or expired code';end if;
 c:=encode(extensions.gen_random_bytes(32),'hex');
 insert into study.devices(digest) values(sha256(convert_to(c,'UTF8')));
 return to_jsonb(c);
end if;
if not exists(select from study.devices where digest=h and expires is null) then raise exception 'Pair device first';end if;
if op='invite' then return to_jsonb(study.code());end if;
if op='disconnect' then delete from study.devices where digest=h; return 'true';end if;
if op<>'sync' then raise exception 'Unknown operation';end if;
perform pg_advisory_xact_lock(337);
for x in select jsonb_array_elements(changes) loop
 if (x->>'k') !~ '^(mock|review|book|setting|skill):.{1,180}$' then raise exception 'Invalid key';end if;
 if coalesce((select rev from study.items where k=x->>'k'),0)<>(x->>'base')::bigint then raise exception 'Version conflict'; end if;
 insert into study.items values(x->>'k',x->'v',nextval('study.counter')) on conflict(k) do update set v=excluded.v,rev=excluded.rev;
end loop;
select coalesce(jsonb_agg(to_jsonb(t) order by rev),'[]') into result from (select * from study.items where rev>cursor_id order by rev limit 40)t;
return result;
end$$;
revoke all on function public.study_sync(text,text,jsonb,bigint) from public,authenticated;
grant execute on function public.study_sync(text,text,jsonb,bigint) to anon;
create or replace function public.study_sync(token text, op text, changes jsonb default '[]', cursor_id bigint default 0) returns jsonb language plpgsql security definer set search_path='' as $$
declare h bytea:=sha256(convert_to(token,'UTF8')); c text; x jsonb; result jsonb;
begin
if op='pair' then
 delete from study.devices where digest=h and expires>now();
 if not found then raise exception 'Invalid or expired code';end if;
 c:=encode(extensions.gen_random_bytes(32),'hex');
 insert into study.devices(digest) values(sha256(convert_to(c,'UTF8')));
 return to_jsonb(c);
end if;
if not exists(select from study.devices where digest=h and expires is null) then raise exception 'Pair device first';end if;
if op='invite' then return to_jsonb(study.code());end if;
if op='disconnect' then delete from study.devices where digest=h; return 'true';end if;
if op<>'sync' then raise exception 'Unknown operation';end if;
perform pg_advisory_xact_lock(337);
for x in select jsonb_array_elements(changes) loop
 if (x->>'k') !~ '^(mock|review|book|setting|skill):.{1,180}$' then raise exception 'Invalid key';end if;
 if coalesce((select rev from study.items where k=x->>'k'),0)<>(x->>'base')::bigint then raise exception 'Version conflict'; end if;
 insert into study.items values(x->>'k',x->'v',nextval('study.counter')) on conflict(k) do update set v=excluded.v,rev=excluded.rev;
end loop;
if cursor_id=-1 then
select coalesce(jsonb_agg(jsonb_build_object('k',k,'rev',rev)),'[]') into result from study.items where k in (select z->>'k' from jsonb_array_elements(changes)z);
return result;
end if;
select coalesce(jsonb_agg(to_jsonb(t) order by rev),'[]') into result from (select * from study.items where rev>cursor_id order by rev limit 40)t;
return result;
end$$;

