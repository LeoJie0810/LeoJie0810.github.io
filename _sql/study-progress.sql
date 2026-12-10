-- ============================================================
--  Leo's Blog · 通用学习进度（所有学习模块共用一张表）
--  页面通过 /js/study-sync.js 自动上报：
--    { v, title, stats:[{label,value,total?,unit?}], detail:[...], raw:{...} }
--  管理后台 /admin/ 会自动识别新模块并加列，不需要改后台代码。
--  在 Supabase Dashboard → SQL Editor 里整段执行（只需一次）
-- ============================================================

create table if not exists public.study_progress (
  user_id    uuid not null references auth.users(id) on delete cascade,
  module     text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, module)
);

alter table public.study_progress enable row level security;

-- 默认权限收紧：匿名不可碰；登录用户可读、可增、可改（都受 RLS 限制在自己身上）
revoke all on public.study_progress from anon;
revoke delete, truncate, references, trigger on public.study_progress from authenticated;
grant select, insert, update on public.study_progress to authenticated;

-- 本人只能读写自己的进度
drop policy if exists "study own read" on public.study_progress;
create policy "study own read" on public.study_progress
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "study own insert" on public.study_progress;
create policy "study own insert" on public.study_progress
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "study own update" on public.study_progress;
create policy "study own update" on public.study_progress
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 管理员可以读全部
-- is_admin() 定义在 _sql/admin-rls.sql 里。本文件可以在它之前执行：
-- 没找到函数时只跳过这一条策略，不报错；执行完 admin-rls.sql 后再跑一次本文件即可补上。
do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin'
  ) then
    execute 'drop policy if exists "admins read all study_progress" on public.study_progress';
    execute 'create policy "admins read all study_progress" on public.study_progress
               for select to authenticated using (public.is_admin())';
  else
    raise notice '未找到 public.is_admin()，跳过管理员读权限；请先执行 _sql/admin-rls.sql 再重跑本文件。';
  end if;
end $$;

create index if not exists study_progress_module_idx on public.study_progress (module);

-- 自检
select module, count(*) as rows, max(updated_at) as last_at
from public.study_progress
group by module
order by module;
