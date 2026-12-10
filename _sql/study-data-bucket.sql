-- ============================================================
--  Leo's Blog · 学习空间题库私有存储
--  在 Supabase Dashboard → SQL Editor 里整段执行（只需一次）
--
--  目的：把 4 个题库文件从「公开静态文件」改成「登录后才能下载」，
--        匿名用户即使知道路径也拿不到内容。
-- ============================================================

-- 1) 建一个私有 bucket（public = false，不走 CDN 公开地址）
insert into storage.buckets (id, name, public, file_size_limit)
values ('study-data', 'study-data', false, 10485760)
on conflict (id) do update set public = false;

-- 2) 只有登录用户可以读（涵盖 download 与 signed url）
drop policy if exists "study-data read authenticated" on storage.objects;
create policy "study-data read authenticated" on storage.objects
  for select to authenticated
  using (bucket_id = 'study-data');

-- 3) 匿名显式拒绝（RLS 默认就是拒绝，这条只是把意图写明白）
drop policy if exists "study-data deny anon" on storage.objects;
create policy "study-data deny anon" on storage.objects
  as restrictive for all to anon
  using (false)
  with check (false);

-- 4) 自检：应该看到 public = false
select id, name, public, file_size_limit from storage.buckets where id = 'study-data';

-- 5) 上传完文件后再跑这句，确认 4 个对象都在
--    （现在还没传，返回空是正常的）
select name, (metadata->>'size')::int as bytes, updated_at
from storage.objects
where bucket_id = 'study-data'
order by name;
