-- ============================================================
--  Leo's Blog · 评论：管理员可以删除任意评论
--  在 Supabase Dashboard → SQL Editor 里整段执行（只需一次）
--
--  依赖 _sql/admin-rls.sql 里的 public.is_admin()。
--  本文件可以先执行：找不到函数时只跳过并提示，不报错。
-- ============================================================

do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin'
  ) then
    execute 'drop policy if exists "comments delete admin" on public.comments';
    execute 'create policy "comments delete admin" on public.comments
               for delete to authenticated using (public.is_admin())';
    raise notice '已添加：管理员可删除任意评论';
  else
    raise notice '未找到 public.is_admin()，请先执行 _sql/admin-rls.sql 再重跑本文件';
  end if;
end $$;

-- 自检：列出 comments 表当前的所有策略
select policyname, cmd, roles::text
from pg_policies
where schemaname = 'public' and tablename = 'comments'
order by cmd, policyname;
