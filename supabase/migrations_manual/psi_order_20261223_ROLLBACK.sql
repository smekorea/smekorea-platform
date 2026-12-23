delete from app_user_perm where screen_key='psi';
delete from app_role_perm where screen_key='psi';
delete from app_screen where key='psi';
drop function if exists public.psi_smart_order_data();
drop function if exists public._psi_smart_order_build();
