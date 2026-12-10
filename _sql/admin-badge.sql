-- ============================================================
--  Leo's Blog · 公开的「谁是管理员」标记
--  在 Supabase Dashboard → SQL Editor 里整段执行（只需一次）
--
--  为什么需要：admins 表只有管理员自己能读（防止自我提权），
--  但评论区要让所有访客看到某人名字后面的「管理员」角标，
--  所以开放一个只返回 uuid 列表的函数，不暴露任何其他信息。
-- ============================================================

create or replace function public.admin_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select user_id from public.admins;
$$;

revoke all on function public.admin_ids() from public;
grant execute on function public.admin_ids() to anon, authenticated;

-- 自检：应该只返回你那个管理员账号
select public.admin_ids() as 管理员账号;
