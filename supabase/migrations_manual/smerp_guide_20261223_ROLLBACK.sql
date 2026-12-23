drop function if exists public.guide_save(bigint,text,text,text,jsonb,text,int,boolean);
drop table if exists public.smerp_guide_log; drop table if exists public.smerp_guide;
delete from app_user_perm where screen_key='guide'; delete from app_role_perm where screen_key='guide'; delete from app_screen where key='guide';
