-- ============================================================
--  Leo's Blog · 评论
--  在 Supabase Dashboard → SQL Editor 里整段执行（只需一次）
--
--  规则：谁都能看；登录后才能发；只能删自己的。
-- ============================================================

create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  page_key   text not null,                                  -- 例如 /blog/hello-world/ 或 /talk/
  user_id    uuid not null references auth.users(id) on delete cascade,
  content    text not null check (char_length(btrim(content)) between 1 and 800),
  created_at timestamptz not null default now()
);

create index if not exists comments_page_created_idx
  on public.comments (page_key, created_at desc);

alter table public.comments enable row level security;

-- 权限收紧：匿名只读；登录用户可以读、写、删自己的
revoke all on public.comments from anon;
grant select on public.comments to anon;
grant select, insert, delete on public.comments to authenticated;

drop policy if exists "comments read all" on public.comments;
create policy "comments read all" on public.comments
  for select to anon, authenticated
  using (true);

drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "comments delete own" on public.comments;
create policy "comments delete own" on public.comments
  for delete to authenticated
  using (user_id = auth.uid());

-- 自检：现在应该是 0 条
select count(*) as 评论数 from public.comments;
