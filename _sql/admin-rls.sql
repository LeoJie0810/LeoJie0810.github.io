-- ============================================================
--  Leo's Blog · 学习空间管理员
--  在 Supabase Dashboard → SQL Editor 里整段执行（只需一次）
--  执行后：leoblog_mail@163.com 对应的账号成为管理员，
--  可在 /admin/ 查看所有账号的学习进度。
-- ============================================================

-- 1) 管理员名单表（只有数据库/服务端能改，前端账号无法自我提权）
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- 收紧默认授权：匿名不可碰这张表，登录用户只读（不能自我提权）
revoke all on public.admins from anon;
revoke insert, update, delete, truncate, references, trigger on public.admins from authenticated;
grant select on public.admins to authenticated;

-- 管理员只能读到自己的那一行（用于前端判断“我是不是管理员”）
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins
  for select to authenticated
  using (user_id = auth.uid());

-- 2) 判断当前登录者是否管理员（security definer 绕过 admins 表自身的 RLS）
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- 3) 进度表：管理员可读取全部行（原有“只能读写自己”的策略保留，权限取并集）
drop policy if exists "admins read all quiz_progress" on public.quiz_progress;
create policy "admins read all quiz_progress" on public.quiz_progress
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins read all prob_progress" on public.prob_progress;
create policy "admins read all prob_progress" on public.prob_progress
  for select to authenticated
  using (public.is_admin());

-- 4) 指定管理员：leoblog_mail@163.com 对应的账号（用户名 leoblog_mail）
insert into public.admins (user_id, note)
select id, 'owner: leoblog_mail@163.com'
from public.profiles
where username = 'leoblog_mail'
on conflict (user_id) do nothing;

-- 5) 自检：应该能看到一行管理员记录
select a.user_id, p.username, p.nickname, a.note, a.created_at
from public.admins a
left join public.profiles p on p.id = a.user_id;
