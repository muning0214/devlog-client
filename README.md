# blog-frontend

最新更新：[更新日志](CHANGELOG.md)。线上入口：[DevLog](http://47.107.239.223/devlog/)。

首页布局参考和版本差异见[首页参考对照](docs/首页参考对照.md)。右下角“首页设置”可切换花瓣、
背景风格与遮罩，设置仅保存在访客浏览器；后台配置的自定义首屏图片优先显示。

子路径构建（PowerShell）：`$env:VITE_PUBLIC_BASE='/devlog/'; npm run build`。
浏览器验收：设置 `DEVLOG_URL` 后运行 `npm run test:smoke`；可通过
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` 指定已有浏览器，通过 `DEVLOG_ADMIN_EMAIL`、
`DEVLOG_ADMIN_PASSWORD` 启用后台只读检查。密码只放环境变量。

Vue 3 + Vite 5 + Ant Design Vue 4。参考 [POETIZE](https://poetize.cn/) 的插画、侧栏和卡片设计，实现核心博客与创作后台。山水图片为原创生成素材。

更新日期：2026-10-19。包括核心博客重构与搜索结果页同步。文档：[搜索结果页](docs/搜索结果页.md)、[重构设计](docs/核心博客重构说明.md)、[验收记录](docs/验收记录.md)、[仓库与验证](docs/仓库与验证.md)。

## 本地运行

先启动 MySQL 与 Spring Boot 后端，然后：

```powershell
npm ci
npm run dev
```

默认端口 5174，`/api` 与 `/uploads` 代理到 8080。复制 `.env.example` 为 `.env.local` 可通过 `DEV_API_TARGET` 修改开发代理。生产构建运行 `npm run build`，通过 Nginx 同源代理后端；[后端仓库的部署配置](https://github.com/muning0214/devlog-server/tree/main/deploy) 提供示例。Vercel 配置只提供 SPA 路由，单独上传前端不会自动部署 Java 后端。

## 页面

| 地址 | 功能与权限 |
| --- | --- |
| /、/nav | 全屏导航首页：时钟、日期、站内搜索和快捷入口 |
| /blog | 阅读首页：公告、置顶推荐、作者侧栏、分类与文章卡片 |
| /articles | 关键词、分类、标签筛选与分页，条件存放在 URL |
| /articles?q=关键词 | 搜索结果：侧栏搜索、发现列表、左右交错图文卡片；手机端上图下文 |
| /article/:slug | Markdown、目录、邻近文章、评论与回复 |
| /archives、/categories、/tags | 归档、分类、标签漫游 |
| /moments、/links、/about | 动态、友链、关于 |
| /login | 邮箱登录/注册，已配置时展示 GitHub 登录 |
| /admin/dashboard | 作者/管理员自己的文章统计和列表 |
| /admin/article/edit/:id? | 作者/管理员编辑器，草稿/发布/封面/附件/分类 |
| /admin/manage/:section | 管理员维护 categories/tags/comments/links/moments |
| /admin/settings | 管理员配置站点、首屏、作者信息 |
| /admin/account | 已登录用户的账号及绑定设置 |

公开注册角色为 READER，可参与评论和维护账号。作者/管理员权限以服务端角色为准；前端路由守卫只负责页面体验。

## 代码结构

- `components/BlogLayout.vue`、`AdminLayout.vue`：公开阅读与后台布局。
- `SiteSidebar.vue`、`ArticleCard.vue`、`CommentSection.vue`：侧栏、文章卡片、评论。
- `views/blog/Explore.vue`：复用归档、分类、标签、友链和动态的数据展示框架。
- `views/admin/Manage.vue`：内容资源维护与评论审核；`SiteSettings.vue`：站点设置。
- `api/request.js`：Axios、令牌、响应拆包；`community.js`：新增社区接口。
- `composables/useSiteSettings.js`：站点配置共享缓存；`useTheme.js`：深浅主题。
- `assets/main.css`：原有 Markdown/表单基础样式；`journal.css`：新视觉与响应式布局。
- `utils/markdown.js`：marked 解析、DOMPurify 消毒、代码高亮。

接口 JSON 使用 snake_case；列表分页在 `api/article.js` 转换为前端 rows / totalPages。新增社区接口保持后端 list / total_pages 结构。空列表、失败、加载状态使用 PageState。

## 验证与格式

```powershell
npm run build
npm run format:check
npm run format
```

真实浏览器回归由本仓库 `tools/browser-check.cjs` 和 `tools/search-check.cjs` 执行，包含桌面/手机页面、登录、分类维护、草稿/发布、离开提醒以及搜索结果交互。脚本从共同工作区父目录运行，依赖隔离后端与前端代理，详见 [仓库与验证](docs/仓库与验证.md)。父目录 `.artifacts` 保存截图与结果，不进入产品资源目录。
