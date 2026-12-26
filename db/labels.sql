create or replace function public.study_labels(token text, ids text[]) returns jsonb language plpgsql security definer set search_path='' as $$
begin
if not exists(select from study.devices where digest=sha256(convert_to(token,'UTF8')) and expires is null) then raise exception 'Pair device first';end if;
return (select coalesce(jsonb_object_agg(k,jsonb_build_object('category',v->>'category','rev',rev,'stamp',coalesce(v->>'updatedAt',v->>'savedAt',v->>'extractedAt','original'),'url',v->>'url')),'{}'::jsonb) from study.items where k like 'mock:%' and k=any(ids));
end$$;
revoke all on function public.study_labels(text,text[]) from public,authenticated;
grant execute on function public.study_labels(text,text[]) to anon;
