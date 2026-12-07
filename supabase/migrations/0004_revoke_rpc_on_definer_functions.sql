-- Revoke public/anon/authenticated RPC execution on SECURITY DEFINER trigger & cron functions
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.run_midnight_carryover() from public, anon, authenticated;
grant execute on function public.run_midnight_carryover() to service_role;
