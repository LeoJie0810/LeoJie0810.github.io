# Leo's Blog

个人博客：**Hexo 7.3 + 自研 Aurora 主题**，静态托管在 GitHub Pages。
在此之上挂了一层 Supabase 账号体系，用来承载「学习空间」里的复习 / 刷题工具。

- 线上地址：<https://leojie0810.github.io>
- 部署仓库（产物，勿手改）：`git@github.com:LeoJie0810/leojie0810.github.io.git`

---

## 技术栈

| 层 | 用什么 |
|---|---|
| 生成器 | Hexo 7.3 |
| 主题 | `themes/aurora`（自写，EJS + 原生 CSS/JS，无框架） |
| 账号 | Supabase Auth（邮箱 + 6 位验证码） |
| 进度存储 | Supabase Postgres + RLS |
| 部署 | `scripts/deployer-git-incremental.js`（robocopy 增量镜像 → `git push --force`） |

## 目录结构

```
_config.yml              Hexo 站点配置
themes/aurora/           主题（layout/*.ejs、source/css、source/js）
  _config.yml            主题配置：菜单、副标题、首页卡片、音乐、Live2D
source/
  _posts/                文章（permalink 为 /blog/:title/）
  about|talk|link|Gallery/   独立页面
  admin/                 管理后台（skip_render，纯静态 + Supabase 客户端校验）
  me/                    个人主页（skip_render）
  study/                 学习空间（skip_render，4 个子应用）
  media/                 站点图片（背景、头像、favicon）
  live2d_models/poi/     唯一被发布的看板娘模型
  music/                 42 首本地音乐（不进 git）
scripts/                 自定义部署器
_sql/                    Supabase 表结构与 RLS 脚本
live2d_models/           本地模型库（不进 git，仅 poi 会复制进 source）
_archive/                归档区（旧主题、一次性工具、备用图；不进 git）
```

## 日常操作

双击 `博客管理.bat`，或直接用命令：

```bash
npm run server     # 本地预览 http://localhost:4000
npm run build      # 生成到 public/
npm run deploy     # 生成 + 增量部署到 GitHub Pages
npm run clean      # 清缓存（删 public/ 与 db.json）
```

> 部署脚本只会把 `public/` 增量镜像进 `.deploy_git` 再强推，**不会**清空目录，
> 所以不会往回收站里塞几千个文件。改动文件后必须先 `generate`（`deploy` 已包含）。

## 几个刻意的设计

- **首页没有文章列表**。首页 = Hero + 4 张快捷入口卡，文章统一从「文章」→ `/archives/` 进入。
  这是设计选择，不是漏了。
- **换页用 PJAX**（`spa.js`）只替换 `#main`，音乐播放器和看板娘不中断。
- **音乐跨页续播**：曲目 / 播放进度存在 `sessionStorage`，换页后接着放。
- **主题三态**：跟随系统 → 浅色 → 深色，`localStorage` 的 `aurora_theme` 全站共用。
- **学习空间藏得比较深**：登录后点头像 8 下进 `/study/`；`/admin/` 只有管理员账号能看。

## 体积约定（重要）

GitHub Pages 单站点发布上限 **1 GB**，部署仓库现在约 **305 MB**，其中：

| 内容 | 体积 |
|---|---|
| `source/music`（42 首，192 kbps，已剥离内嵌封面） | 266 MB |
| `source/study`（题目图、公式图） | 35 MB |
| 其余（主题、页面、图片） | < 5 MB |

所以：

- **加图片前先压**，题目截图单张控制在 100 KB 以内；
- 音乐按 192 kbps 算，一首约 6–8 MB，还能再加 80 首以上；
- `live2d_models/` 只留 `poi` 一套发布，其余 60 套留在本地库里备选。

### 音乐维护

`source/music/*.mp3` 是 192 kbps 单声道封面已剥离线，播放器封面走 `source/music/thumbs/*.jpg`（42 张，共 1 MB）。
加新歌时用同一条命令处理，别把 320 kbps + 内嵌 960×960 PNG 的原文件直接扔进去（一首多占 3 MB）：

```bash
ffmpeg -i "原文件.mp3" -map 0:a -c:a libmp3lame -b:a 192k -id3v2_version 3 -map_metadata 0 "输出.mp3"
```

封面另外压一张 300×300 的 jpg 放进 `thumbs/`，然后往 `themes/aurora/source/js/music-data.js` 里加一条。

## 账号与学习空间

- `themes/aurora/source/js/auth.js`：全站账号模块，暴露 `window.LeoAuth`；Supabase 的
  publishable key 就写在这里（本来就可以公开，权限全靠 RLS）。
- `themes/aurora/source/js/study-guard.js`：`/study/**` 的登录门禁。
- `themes/aurora/source/js/study-sync.js`：`window.StudySync.save(module, payload)` 上报进度，
  管理后台会自动多出一列，不需要改后台代码。
- 数据库脚本与「哪些对象是在面板里手建的」见 [`_sql/README.md`](_sql/README.md)。

### 门禁的真实强度

`/study/` 的保护是**前端遮罩**：未登录时 `body` 被 `visibility:hidden` 挡住。HTML、JS 这些文件本身
仍然是公开的（页面骨架谁都能看），但**题目和答案不在 HTML 里** —— 它们存在 Supabase 私有 bucket，
登录后才由 `/js/study-data.js` 下载，所以匿名用户拿不到题库内容。

> **已知残留（已确认保留，非待办）**
>
> 1. 模电的 `study/img/`（488 张）和 `study/figq/`（236 张原题截图）仍是公开图片。没有 JSON 无法把
>    图文对应起来，但图片本身能单独下载。要彻底堵需要把图也搬进私有 bucket。
> 2. 任何**注册登录**的账号都能读到全部 4 个题库。这是当前设计的边界；按人控制需要再加表级权限。

### 题库在哪里、怎么改

4 个题库不再是静态文件，存在 Supabase 私有 bucket `study-data`，页面通过 `/js/study-data.js` 在登录后下载：

| bucket 里的文件名 | 模块 | 页面 |
|---|---|---|
| `maogai.json` | 毛概刷题 286 题 | `/study/maogai_quiz/` |
| `gailyulun.json` | 概率论知识树 + 精练 | `/study/gailyulun_review/` |
| `modian.json` | 电子线路 411 题 | `/study/modian_review/` |
| `shudian.json` | 数字电路 57 题 | `/study/shudian_review/` |
| `gaojiyuedu.json` | 高级阅读：7 篇 Cloze（答案已嵌入原文）+ 185 句翻译（中英对照） | `/study/gaojiyuedu_review/` |

改题库 = 在 Supabase Dashboard → Storage → `study-data` 里覆盖同名文件，**不需要重新部署网站**。
本地原始备份在 `_archive/study-data-originals/`（`data.js` / `drill.js` 外面包了 `window.X = {...}`，上传前要剥成纯 JSON）。

## 评论

文章页和留言板（`/talk/`）都有评论区，数据在 Supabase 的 `comments` 表（脚本见 `_sql/comments.sql`）。

- **谁都能看**，匿名也能读；
- **登录后才能发**，只能删自己的；
- 评论会显示对方昵称和头像（读 `profiles` 表，没上传头像就用昵称生成的渐变字母头像）；
- 换页是 PJAX，评论块在 `theme.comments` 里配置，`pages` 列表决定哪些独立页面也开评论。

开关在 `themes/aurora/_config.yml`：

```yaml
comments:
  enable: true
  posts: true     # 所有文章页
  pages:          # 额外开启的独立页面（对应 page.path，不含 index.html）
    - talk
```

**管理评论**：直接去 Supabase → Table Editor → `comments` 删行。要在站内做管理员删除，得再加一条
「管理员可删任意评论」的策略（`using (public.is_admin())`）。
### 管理员角标

管理员账号登录后，导航栏、评论、个人主页上的名字后面都会带一个「管理员」角标。

- 前端判定用 `LeoAuth.isAdmin()`（内部调 `rpc('is_admin')`，按用户 id 缓存）
- 评论列表要知道**别人的**评论作者是不是管理员，用到公开函数 `admin_ids()`（只返回 uuid 列表，
  见 `_sql/admin-badge.sql`）；函数不存在时会退化为「只有自己看到自己的角标」
- `admin_ids()` 失败/未建不影响评论本身，只是少个角标
## 许可

文章与图片版权归作者所有；主题和页面代码可自行取用。
