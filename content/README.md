# 博客稿件

本批内容最初来自用户提供的 `博客原稿-20261211-1420.zip`，后从 `博客原稿-含图片-20261211-1600.zip` 补齐原图。未导入 Excel 数据表。
`posts/` 保存经过结构检查的正文；标题、摘要、标签和分类映射保存在 `import-20261211.json`。
正文不带重复的一级标题，由博客文章页显示标题。代码片段按原稿保留，不执行其中的命令。

当前本地和服务器均只保留本清单中的 7 篇原稿。3 篇旧示例文章已备份后删除，本地历史测试文章也已清理；数据库 `articles` 表与前台列表均为 7 篇。

## 去重与缺图

- 原稿共 8 份，去重后为 7 篇。`08-uni-app-AI修图.md` 与 `03-uni-app接AI修图-豆包Seedream4.0.md` 的正文一致，03 多一节上线前检查表，因此保留 03，避免重复发布。
- 后续含图片原稿提供了归档会话文章的 5 张真实截图，已按正文说明替换全部“截图待补”。
- 开机动画文章的 4 张 CSDN 原图已转存，9 张正文图片共 3,859,173 字节，全部使用同源 `/uploads/images/<SHA256>.png` 地址。
- `media/` 保留正文原图，`media-manifest-20261211.json` 记录来源、尺寸、字节数、校验值和两篇文章修改前后的正文校验值。
- 两端数据库的 `media_assets` 登记文件归属，`media_asset_backups` 存储实际原图 BLOB 与 SHA-256，不只是保存网址。图片从磁盘提供，BLOB 不随文章查询返回。
- 新压缩包另有 5 张未被正文引用的原始截图，仅保留在本地和服务器的私有压缩包备份中，不发布到博客，也不上传到公共 Git 媒体目录。
- 原稿无 frontmatter 和发布日期。分类对应现有“技术手记”（`engineering`，ID 1），标签按主题整理。发布时间由 API 首次创建已发布文章时记录。
- 未发现真实 API Key、Token、密码或私钥。示例中的 `ark-xxxxxxxx` 和变量模板按原稿保留。

## 导入

需要 Node.js 20 或更新版本，无需新增依赖。在前端仓库目录运行：

```powershell
node tools/import-markdown.cjs
```

默认仅在本地验证正文、路径、校验值和元数据，输出计划；不登录、不请求 API、不写入文章。
只有显式使用 `--apply` 才会连接服务器。正式导入前应备份数据库。

凭据通过当前进程环境变量提供，脚本不硬编码或输出密码及令牌：

```powershell
$env:DEVLOG_URL = 'http://47.107.239.223/devlog'
$env:DEVLOG_ADMIN_EMAIL = '<管理员邮箱>'
$env:DEVLOG_ADMIN_PASSWORD = '<管理员密码>'
node tools/import-markdown.cjs --apply --report .artifacts/markdown-import-report.json
```

也可以仅提供 `DEVLOG_TOKEN`，或用 `--base` 覆盖 `DEVLOG_URL`：

```powershell
node tools/import-markdown.cjs --apply --base 'http://47.107.239.223/devlog'
```

导入先认证并以每页 50 篇读完当前作者的文章，按分类 slug 优先、名称兜底校验现有分类。
全部稿件预检完成后才开始新建：同 slug、正文一致时跳过；正文不同则在写入前报冲突，不更新既有文章。
新建后核对响应和重新读取的正文、标题、slug、分类及发布状态。遇到失败立即停止，报告保留已创建及待处理记录。
POST 不自动重试，避免连接失败时重复提交；再次运行会重新读取作者文章并跳过已经成功创建的内容。
应由一个发布进程执行本批导入，避免现有 API 自动改写冲突 slug 时出现并发竞争。

JSON 报告仅包含 slug、标题、正文校验值、分类、文章 ID 和操作状态，不包含正文或认证信息。
修改稿件后需同步更新 manifest 中的 SHA256 校验值，再执行导入计划。

## 图片备份与恢复

先备份数据库及 uploads，并执行后端 `database/08_media_backups.sql`。对已有旧正文，使用本次专用修复计划：

```powershell
node tools/archive-article-media.cjs
node tools/archive-article-media.cjs --prepare --uploads 'E:/demo/test1/blog-backend/uploads' --sql 'E:/demo/test1/.artifacts/article-media-repair.sql'
```

默认只校验；`--prepare` 复制原图并生成 SQL，不连接数据库。SQL 在事务中校验原文、文件归属和已有 BLOB，仅修改两篇匹配的已发布文章；旧/新校验值均可重复运行，遇到其他编辑会拒绝覆盖。使用 MySQL 客户端在目标库中执行生成的 SQL。

磁盘副本丢失时可再次执行 `--prepare` 从 `media/` 恢复，已有相同文件跳过，不同文件拒绝覆盖。验证文件可运行 `--verify-files --uploads <绝对目录>`。数据库备份使用 `mysqldump --no-tablespaces --single-transaction --hex-blob`，同时保留 uploads 副本及原始 ZIP。

浏览器检查 `tools/article-media-check.cjs` 通过 `DEVLOG_URL` 指定本地或服务器，逐张校验图片响应 SHA-256、真实尺寸、手机显示和预览操作；不写数据库。
