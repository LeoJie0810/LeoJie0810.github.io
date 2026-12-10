# Supabase 数据库脚本

在 Supabase Dashboard → **SQL Editor** 里整段执行，每个文件只需跑一次（都可以重复执行）。

## 执行顺序

1. `admin-rls.sql` —— 管理员名单表 `admins` + `is_admin()` 函数 + 管理员读取进度表/学习进度表的策略
2. `study-progress.sql` —— 通用学习进度表
3. `study-data-bucket.sql` —— 私有 bucket `study-data`（题库从公开文件改成登录后可下载）
4. `comments.sql` —— 评论表 `comments`（匿名可读、登录可发、只能删自己的）
5. `comments-admin.sql` —— 让管理员能删除任意一条评论
6. `admin-badge.sql` —— 公开的 admin_ids()，让访客也能看到「管理员」角标

> `study-progress.sql` 里「管理员可读全部」这条策略依赖 `is_admin()`。如果先跑它，只会 `raise notice`
> 跳过这一条，不报错；等 1 跑完再跑一次 2 就补上了。

## 这些脚本没有覆盖的部分（当时是在面板里手建的）

换新环境时，下面这些对象需要另外重建，否则登录 / 刷题 / 管理后台会报错：

| 对象 | 用途 | 用到的列（来自前端代码） |
|---|---|---|
| 表 `profiles` | 用户资料，注册时由触发器写入 | `id`(→auth.users)、`username`(唯一)、`nickname`、`bio`、`avatar_url`、`created_at` |
| 表 `quiz_progress` | 毛概刷题进度，一人一行 | `user_id`、`data`(jsonb)、`updated_at` |
| 表 `prob_progress` | 概率论复习进度，一人一行 | `user_id`、`data`(jsonb)、`updated_at` |
| Storage bucket `avatars` | `/me/` 页上传头像 | 路径 `{user_id}/avatar.{jpg,png,webp}`，公开可读 |
| auth 触发器 | 注册后自动 insert `profiles`（`username` 冲突时报 "Database error saving new user"） | 从 `raw_user_meta_data` 取 `username` / `nickname` |

三张进度表的 RLS 都是「本人可读写自己的行」，`_sql/admin-rls.sql` 在此基础上叠加了「管理员可读全部」。

## 客户端用的 key

`themes/aurora/source/js/auth.js` 里的 `SB_KEY` 是 **publishable / anon key**，本来就是放在前端的，
真正的权限边界全在 RLS 上。**不要**把 `service_role` key 放进任何前端文件。
